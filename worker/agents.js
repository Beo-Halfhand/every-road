// The together seat on the Worker (preview builds only): a held run is one Durable Object, named by the run's id. It
// keeps the run's log, its seat, the hashes of the two keys and (dev sandbox runs) the shared play log in its own
// storage, and re-plays the log strictly before it answers (engine/agents/door.js). A pairing code is an object of
// its own too, named by the code's hash, so no database has to be set up: the code finds its run, and is gone once
// used or after ten minutes. A run nobody has moved for seven days is let go; the person's browser keeps its own
// full copy, so letting go loses nothing they played.
//
// The live seat (0.0.16): a waiting observe or follow is held open in the object (up to 25 s) and answered the moment
// the run changes; /stream is the same as server-sent events. The object stays awake while anyone waits.
// A pairing code is looked at first and used up only when the pair goes through (0.0.17): a refused pair keeps it.
// The MCP tools over HTTP (0.0.27): POST /agent/mcp (worker/mcp-http.js). A legacy client's MCP session is an object of
// its own too, named by a hash of the session id; it keeps the seat sealed with that id, and is let go after seven days.
import { DurableObject } from 'cloudflare:workers';
import { createAgentDoor, LIVE, mapData } from '../engine/agents/door.js';
import { hashSecret, normalCode, isPairCode } from '../engine/agents/pairing.js';
import { connectorHash, CONNECTOR_TOKEN } from '../engine/agents/door.js';
import { createMcpHttp, MCP_CORS } from './mcp-http.js';
import { createGate, gateWho, gateDay } from './gate.js';

const KEEP_MS = 7 * 24 * 3600 * 1000;
const MAX_BODY = 256 * 1024;
export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-agent-key, x-player-key', 'access-control-max-age': '600' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS } });

export function heldRunClass(data) {
  const contents = { chapters: data.chapters }, config = data.config;
  return class HeldRun extends DurableObject {
    constructor(ctx, env) {
      super(ctx, env);
      const store = ctx.storage;
      const offerAt = (hash) => env.HELD.get(env.HELD.idFromName(`offer:${hash}`));
      const keep = () => store.setAlarm(Date.now() + KEEP_MS);
      this.held = {
        async getRun() { return (await store.get('rec')) || null; },
        async putRun(id, rec) { await store.put('rec', rec); await keep(); },
        async createRun(id, rec) { if (await store.get('rec')) return false; await store.put('rec', rec); await keep(); return true; },
        async putOffer(hash, offer) { await offerAt(hash).fetch('https://held/offer', { method: 'PUT', body: JSON.stringify(offer) }); },
        async getOffer(hash) { const r = await offerAt(hash).fetch('https://held/offer', { method: 'GET' }); return r.status === 200 ? r.json() : null; },   // a look: the code is not used up
        async takeOffer(hash) { const r = await offerAt(hash).fetch('https://held/offer', { method: 'DELETE' }); return r.status === 200 ? r.json() : null; },
      };
      // A webhook: the agent's own address, told of each change. Sent after the answer, cut off after three seconds.
      const post = (url, body) => ctx.waitUntil(fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': 'every-road-seat' }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000), redirect: 'manual' }).then((r) => r.body && r.body.cancel()).catch(() => {}));
      this.makeDoor = () => createAgentDoor({ held: this.held, contents, config, pictures: data.pictures || null, maps: data.maps || (data.graphs ? mapData(data.graphs) : null), clock: () => Date.now(), maxBytes: MAX_BODY - 4096, post });
      this.door = this.makeDoor();
    }
    async fetch(request) {
      const url = new URL(request.url), store = this.ctx.storage;
      if (url.pathname === '/mcp-session') {   // this object is a legacy client's MCP session
        if (request.method === 'PUT') { const { sealed = null, begin = false } = await request.json(); if (!begin && !(await store.get('session'))) return new Response(null, { status: 404 }); await store.put('session', { sealed, at: Date.now() }); if (begin) await store.setAlarm(Date.now() + KEEP_MS); return new Response(null, { status: 204 }); }
        if (request.method === 'DELETE') { await store.deleteAll(); return new Response(null, { status: 204 }); }
        const s = (await store.get('session')) || null; return s ? Response.json(s) : new Response(null, { status: 404 });
      }
      if (url.pathname === '/gate' && request.method === 'POST') {   // this object is a day's gate (worker/gate.js)
        const { kind, who } = await request.json(); const r = await createGate(store).take(String(kind), String(who));
        return Response.json(r, { status: r.ok ? 200 : 429 });
      }
      if (url.pathname === '/offer') {   // this object is a pairing code
        if (request.method === 'PUT') { const offer = await request.json(); await store.put('offer', offer); await store.setAlarm(offer.expires + 60000); return new Response(null, { status: 204 }); }
        const offer = (await store.get('offer')) || null;
        if (request.method === 'DELETE' && offer) await store.delete('offer');
        return offer ? Response.json(offer) : new Response(null, { status: 404 });
      }
      let body = {};
      if (request.method === 'POST') { const text = await request.text(); if (text.length > MAX_BODY) return json(413, { error: 'too large' }); try { body = text ? JSON.parse(text) : {}; } catch (e) { return json(400, { error: 'not JSON' }); } }
      const headers = { 'x-player-key': request.headers.get('x-player-key') || '', 'x-agent-key': request.headers.get('x-agent-key') || '' };
      let out;
      try { out = await this.door({ method: request.method, path: url.pathname, headers, body, query: Object.fromEntries(url.searchParams) }); }
      catch (e) { this.door = this.makeDoor(); out = { status: 500, body: { error: 'the held run could not be served', detail: String((e && e.message) || e).slice(0, 200) } }; }
      if (out.stream) {   // one event for each change, as text/event-stream; the door ends it after five minutes
        const enc = new TextEncoder(); let stop = null, ping = 0;
        const body = new ReadableStream({
          start(c) {
            const put = (text) => { try { c.enqueue(enc.encode(text)); } catch (e) { /* the reader has gone */ } };
            stop = out.stream((ev) => put(`data: ${JSON.stringify(ev)}\n\n`), () => { clearInterval(ping); try { c.close(); } catch (e) { /* closed already */ } });
            ping = setInterval(() => put(': keep-alive\n\n'), LIVE.pingMs);
          },
          cancel() { clearInterval(ping); if (stop) stop(); },
        });
        return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', ...CORS } });
      }
      return json(out.status, out.body);
    }
    async alarm() { await this.ctx.storage.deleteAll(); }
  };
}

// The gate (worker/gate.js): may this address store one more `kind` today? '' = yes, else the reason.
async function gateRefusal(env, request, kind) {
  const who = await gateWho(request.headers.get('cf-connecting-ip'));
  const r = await env.HELD.get(env.HELD.idFromName(`gate:${gateDay()}`)).fetch('https://held/gate', { method: 'POST', body: JSON.stringify({ kind, who }) });
  if (r.status === 200) return '';
  let j = null; try { j = await r.json(); } catch (e) { /* not JSON */ }
  return (j && j.why) || 'too many new agent sessions today';
}
class GateRefused extends Error {}

const seatOpen = (data) => { const cfg = data.config || {}; return !!(data.build && data.build.preview && cfg.agents && cfg.agents.enabled && cfg.agents.outside); };

// /agent/mcp: the same door as MCP tools, over Streamable HTTP. Its tools reach the door below in this same Worker.
export async function mcpRoute(request, env, url, data, connector = '') {
  const shut = (status, error) => new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32000, message: error } }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...MCP_CORS } });
  if (!seatOpen(data)) return shut(404, 'the agent seat is not open on this build');
  if (!env.HELD) return shut(503, 'the agent seat is not set up on this Worker');
  const at = (name) => env.HELD.get(env.HELD.idFromName(`mcp:${name}`));
  const sessions = {
    async begin(name) { const no = await gateRefusal(env, request, 'mcp'); if (no) throw new GateRefused(no); await at(name).fetch('https://held/mcp-session', { method: 'PUT', body: JSON.stringify({ begin: true }) }); },
    async open(name) { const r = await at(name).fetch('https://held/mcp-session', { method: 'GET' }); return r.status === 200 ? r.json() : undefined; },
    async keep(name, sealed) { await at(name).fetch('https://held/mcp-session', { method: 'PUT', body: JSON.stringify({ sealed }) }); },
    async end(name) { await at(name).fetch('https://held/mcp-session', { method: 'DELETE' }); },
  };
  async function toDoor({ method = 'GET', path, headers = {}, body, query }) {   // (not "request": that is the person's request, above)
    const u = new URL(path, url.origin); for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, v);
    const init = { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined };
    const r = u.pathname.startsWith('/agent/v1') ? await agentRoute(new Request(u.toString(), init), env, u, data) : await env.ASSETS.fetch(new Request(u.toString(), { method: 'GET' }));
    let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ }
    return { status: r.status, body: j };
  }
  if (connector && !CONNECTOR_TOKEN.test(connector)) return shut(404, 'no such link');
  try { return await createMcpHttp({ request: toDoor, sessions, origin: url.origin, connector })(request); }
  catch (e) { if (e instanceof GateRefused) return shut(429, e.message); throw e; }
}

// /agent/v1/...: the door. Everything else is the static site (and /sound/, for byte ranges).
export async function agentRoute(request, env, url, data) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (!seatOpen(data)) return json(404, { error: 'the agent seat is not open on this build' });
  if (!env.HELD) return json(503, { error: 'the agent seat is not set up on this Worker' });
  const p = url.pathname.replace(/\/+$/, '');
  const text = request.method === 'POST' ? await request.text() : '';
  if (text.length > MAX_BODY) return json(413, { error: 'too large' });
  let body = {}; if (text) { try { body = JSON.parse(text); } catch (e) { return json(400, { error: 'not JSON' }); } }
  const to = (id) => env.HELD.get(env.HELD.idFromName(`run:${id}`)).fetch(new Request(`https://held${p}${url.search}`, { method: request.method, headers: request.headers, body: request.method === 'POST' ? text : undefined }));
  if (request.method === 'POST' && p === '/agent/v1/runs') { const id = body.run && body.run.run; if (!id || !/^[A-Za-z0-9_]{1,48}$/.test(id)) return json(400, { error: 'a run with an id is needed' }); const no = await gateRefusal(env, request, 'run'); if (no) return json(429, { error: no }); return to(id); }
  if (request.method === 'POST' && p === '/agent/v1/pair') {
    if (!isPairCode(body.code)) return json(400, { error: 'a pairing code looks like ABC-234' });
    const hash = await hashSecret(normalCode(body.code));
    const peek = await env.HELD.get(env.HELD.idFromName(`offer:${hash}`)).fetch('https://held/offer', { method: 'GET' });
    if (peek.status !== 200) return json(404, { error: 'no such code, or it has expired' });
    return to((await peek.json()).run);
  }
  if (request.method === 'POST' && p === '/agent/v1/connect') {   // a connector link: its token finds its run, as a code does
    if (!CONNECTOR_TOKEN.test(String(body.token || ''))) return json(400, { error: 'a connector link token is needed' });
    const peek = await env.HELD.get(env.HELD.idFromName(`offer:${await connectorHash(String(body.token))}`)).fetch('https://held/offer', { method: 'GET' });
    if (peek.status !== 200) return json(404, { error: 'this link has ended (the agent left, the seat was taken back, a new code or link was made, or it ran out): ask the person for a new one', ended: 'link' });
    return to((await peek.json()).run);
  }
  const m = p.match(/^\/agent\/v1\/runs\/([A-Za-z0-9_]{1,48})\/[a-z]+$/);
  if (m) return to(m[1]);
  return json(404, { error: 'no such route: start at /agent/' });
}
