// The agent seat's MCP tools over Streamable HTTP: POST /agent/mcp on a preview Worker (0.0.27). The same nine tools
// and the same seat rules as the stdio server (every-road mcp, lib/mcp-server.mjs), for a host that cannot launch a
// local server. The messages are engine/agents/mcp-rpc.js; the tools are engine/agents/mcp.js; this is the transport.
//
// Both eras of the protocol are served on the one address:
//   - modern (2026-07-28): every POST is one request carrying its own _meta; no sessions. The MCP-Protocol-Version,
//     Mcp-Method and (for tools/call) Mcp-Name headers must match the body, or 400 HeaderMismatch (-32020).
//   - legacy (2025-03-26 to 2025-11-25): initialize, then the Mcp-Session-Id this server gives, on each request; a
//     session this server does not know is 404 (the client starts again); DELETE ends it.
// Every answer is one JSON object (application/json): nothing here streams. GET is 405 (no stream is offered).
//
// Where the seat comes from (the key is never shown to the model, as on stdio):
//   1. Authorization: Bearer er1.<run>.<key> (or the x-agent-run and x-agent-key headers), set in the host's settings:
//      the seat given at launch. Either era. The pair tool is not needed, and refuses (change the header instead).
//   2. A legacy session: the pair tool sits down, and the seat is kept with the session, sealed with the session's id
//      (AES-GCM; the store holds no key in the clear and is named by a hash of the id). An ended seat clears it.
//   3. A connector link, /agent/mcp/c/<token> (0.0.29), made on the person's screen for one chat app: the token is the
//      seat. The first tool call through it sits the agent down (POST /agent/v1/connect); every call after opens the
//      same seat (its key sealed with the token, in the run). initialize and tools/list never sit anyone down, so adding
//      the connector in an app seats no one until the model first uses a tool. pair is refused there.
//   4. A modern client with no Authorization header and no link keeps nothing between calls: the pair tool says how to
//      give the seat instead.
// Origin: a request from a web page is let through only from this story's own address (DNS rebinding).
import { createMcpTools } from '../engine/agents/mcp.js';
import { answerRpc, rpcError, versionOf, wellFormed, isRequest, MODERN, LEGACY, INSTRUCTIONS } from '../engine/agents/mcp-rpc.js';
import { openWithToken } from '../engine/agents/door.js';

export const MCP_PATH = '/agent/mcp';
const MAX_BODY = 64 * 1024;
const HEADERS_IN = 'content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id, x-agent-key, x-agent-run';
export const MCP_CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, DELETE, OPTIONS', 'access-control-allow-headers': HEADERS_IN, 'access-control-expose-headers': 'mcp-session-id', 'access-control-max-age': '600' };
const RUN = /^[A-Za-z0-9_]{1,48}$/, KEY = /^[0-9a-f]{48}$/, SESSION = /^[A-Za-z0-9_-]{32,64}$/;
export const HTTP_INSTRUCTIONS = `${INSTRUCTIONS} Over this address (POST ${MCP_PATH}): if your host was set up with the seat in its Authorization header, you are seated already; otherwise pair, and your seat is kept with this connection.`;
export const LINK_INSTRUCTIONS = 'You are sitting in a person\'s story game, beside them, through a link they made for you: you are seated already (do not pair). You only get a turn when your person writes to you, so each time they do, call look first: it shows their screen now, what you missed and what they said; their screen waits for you after they nudge you or hand you a choice. Answer with say, advise with suggest (name the screen), take a handed choice with act. React to the story as someone in it, never critique the writing, and never guess at what comes later. A 409 only means they moved on: look again. If a tool says the link has ended, tell your person to make a new one (Settings, Agent seat). A chapter end is not the end: stay seated into the next chapter unless your person says stop; only then leave.';

// A seat token, for the Authorization header: er1.<run>.<key>. seatToken() makes one from a pair's answer.
export const seatToken = (run, key) => `er1.${run}.${key}`;
export function seatFromHeaders(h) {
  const auth = h.get('authorization') || '';
  const m = auth.match(/^Bearer\s+er1\.([A-Za-z0-9_]{1,48})\.([0-9a-f]{48})\s*$/i);
  if (m) return { run: m[1], key: m[2].toLowerCase() };
  const run = h.get('x-agent-run') || '', key = h.get('x-agent-key') || '';
  return RUN.test(run) && KEY.test(key) ? { run, key } : null;
}
// A header value may come as =?base64?...?= (the spec's sentinel, for a value that is not plain ASCII).
const unsentinel = (v) => { const m = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/.exec(v || ''); if (!m) return v; try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))); } catch (e) { return null; } };

// The modern headers must say what the body says.
function headerMismatch(m, h) {
  const v = versionOf(m), hv = h.get('mcp-protocol-version');
  if (!hv) return 'the MCP-Protocol-Version header is missing';
  if (hv !== v) return `MCP-Protocol-Version header '${hv}' does not match body value '${v}'`;
  const mm = h.get('mcp-method'); if (!mm) return 'the Mcp-Method header is missing'; if (mm !== m.method) return `Mcp-Method header '${mm}' does not match body value '${m.method}'`;
  if (m.method === 'tools/call') { const raw = h.get('mcp-name'); if (!raw) return 'the Mcp-Name header is missing'; const n = unsentinel(raw); const want = m.params && m.params.name; if (n !== want) return `Mcp-Name header value does not match body value '${String(want).slice(0, 64)}'`; }
  return '';
}

// ── Sealing a session's seat: the store keeps { run, agent, iv, box }, the key sealed with the session id ──
const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8)), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function sealKey(session) { const raw = await crypto.subtle.digest('SHA-256', enc.encode(`every-road mcp seat:${session}`)); return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
export async function sealSeat(session, seat) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sealKey(session), enc.encode(JSON.stringify({ key: seat.key }))));
  return { run: seat.run, agent: seat.agent || '', iv: b64(iv), box: b64(box) };
}
export async function openSeat(session, sealed) {
  if (!sealed || !sealed.box) return null;
  try { const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, await sealKey(session), unb64(sealed.box)); const { key } = JSON.parse(new TextDecoder().decode(out)); return { run: sealed.run, key, agent: sealed.agent }; } catch (e) { return null; }
}
export async function sessionName(session) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(`every-road mcp session:${session}`))); return [...h].map((x) => x.toString(16).padStart(2, '0')).join(''); }
const newSession = () => { const r = crypto.getRandomValues(new Uint8Array(24)); return b64(r).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

// Sessions kept in memory (the tests, and a local server). The Worker's are Durable Objects (worker/agents.js), with
// the same three calls: open(name) -> undefined (no such session) | { sealed }; keep(name, sealed | null); end(name).
export function memorySessions() {
  const m = new Map();
  return { m, async begin(name) { m.set(name, { sealed: null }); }, async open(name) { return m.has(name) ? m.get(name) : undefined; }, async keep(name, sealed) { if (m.has(name)) m.set(name, { sealed }); }, async end(name) { m.delete(name); } };
}

// request({ method, path, headers, body, query }) -> { status, body }: the agent door (and the read API), as on stdio.
// sessions: memorySessions() or the Worker's. origin: this story's own address, the only web page let in.
export function createMcpHttp({ request, sessions, origin = '', connector = '' }) {
  const json = (status, body, extra = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...(body === null ? {} : { 'content-type': 'application/json; charset=utf-8' }), 'cache-control': 'no-store', ...MCP_CORS, ...extra } });
  return async function handle(req) {
    const h = req.headers, method = req.method;
    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: MCP_CORS });
    const from = h.get('origin'); if (from && from !== origin) return json(403, rpcError(null, -32600, 'Forbidden: this origin may not use the agent seat'));
    const sid = h.get('mcp-session-id') || '';
    if (method === 'DELETE') {   // a legacy client ends its session
      if (!sid) return json(405, rpcError(null, -32601, 'Method not allowed: there is no session here to end'), { allow: 'POST' });
      if (SESSION.test(sid)) await sessions.end(await sessionName(sid));
      return new Response(null, { status: 204, headers: MCP_CORS });
    }
    if (method !== 'POST') return json(405, rpcError(null, -32601, 'Method not allowed: POST one JSON-RPC message to this address (no stream is offered)'), { allow: 'POST, DELETE' });
    const text = await req.text(); if (text.length > MAX_BODY) return json(413, rpcError(null, -32600, 'too large'));
    let msg; try { msg = JSON.parse(text); } catch (e) { return json(400, rpcError(null, -32700, 'Parse error')); }
    const many = Array.isArray(msg), list = many ? msg : [msg];
    if (!list.length) return json(400, rpcError(null, -32600, 'Invalid Request: an empty batch'));
    const reply = (x) => !!x && typeof x === 'object' && x.jsonrpc === '2.0' && x.id !== undefined && !('method' in x) && ('result' in x || 'error' in x);   // a legacy client's answer to a request: nothing to do
    if (list.some((x) => !wellFormed(x) && !reply(x))) return json(400, rpcError(null, -32600, 'Invalid Request'));
    const modern = list.some((x) => wellFormed(x) && !!versionOf(x));
    if (many && modern) return json(400, rpcError(null, -32600, 'Invalid Request: one message per POST in this version'));
    if (modern) { const why = headerMismatch(msg, h); if (why) return json(400, rpcError(isRequest(msg) ? msg.id : null, -32020, `Header mismatch: ${why}`)); }
    else {
      const hv = h.get('mcp-protocol-version');
      if (hv && !LEGACY.includes(hv)) return json(400, rpcError(isRequest(list[0]) ? list[0].id : null, hv === MODERN ? -32020 : -32022, hv === MODERN ? `Header mismatch: MCP-Protocol-Version header '${hv}' but no protocol version in the body's _meta` : 'Unsupported protocol version', hv === MODERN ? undefined : { supported: [MODERN, ...LEGACY], requested: hv }));
    }
    // The session (legacy only: a modern request's Mcp-Session-Id is ignored, and none is made for it).
    let sname = '', sopen;
    const initializing = !modern && list.some((x) => isRequest(x) && x.method === 'initialize');
    if (!modern && sid && !initializing) {
      sname = SESSION.test(sid) ? await sessionName(sid) : '';
      sopen = sname ? await sessions.open(sname) : undefined;
      if (sopen === undefined) return json(404, rpcError(isRequest(list[0]) ? list[0].id : null, -32001, 'Session not found: initialize again'));
    }
    let made = '';
    if (initializing) { made = newSession(); sname = await sessionName(made); await sessions.begin(sname); sopen = { sealed: null }; }
    const live = made || sid;
    const given = connector ? null : seatFromHeaders(h);   // (a link's seat is the link's)
    const kept = !given && sname && sopen && sopen.sealed ? await openSeat(live, sopen.sealed) : null;
    const onSeat = async (seat) => { if (given || !sname) return; await sessions.keep(sname, seat ? await sealSeat(live, seat) : null); };
    let pending = Promise.resolve();
    const mcp = createMcpTools({ request, seat: given || kept, onSeat: (s) => { pending = pending.then(() => onSeat(s)).catch(() => {}); } });
    // The pair tool, where nothing could keep what it gives: said plainly, as a tool's own answer.
    // A connector link: the seat comes from the token, at the first tool call of this request (and only then).
    let linkTools = null, linkErr = null;
    const viaLink = async () => {
      if (linkTools || linkErr) return;
      const r = await request({ method: 'POST', path: '/agent/v1/connect', body: { token: connector } });
      const key = r.status === 200 && r.body && r.body.box ? await openWithToken(connector, r.body.box) : null;
      if (key) linkTools = createMcpTools({ request, seat: { run: r.body.run, key } }); else linkErr = (r.body && r.body.error) ? r.body : { error: 'this link could not be opened: ask the person for a new one' };
    };
    const tools = { tools: mcp.tools, async call(name, args) {
      if (connector) {
        if (!mcp.tools.some((t) => t.name === name)) return { unknownTool: name };
        if (name === 'pair') return { content: [{ type: 'text', text: 'You are seated through this link already: there is nothing to pair. Call look.' }], structuredContent: { error: 'seated by the link' }, isError: true };
        await viaLink();
        if (linkErr) return { content: [{ type: 'text', text: linkErr.error }], structuredContent: linkErr, isError: true };
        return linkTools.call(name, args);
      }
      if (name === 'pair' && given) return { content: [{ type: 'text', text: 'This connection is seated by its Authorization header. To sit with a new code, change the header (pair at POST /agent/v1/pair and put Bearer er1.<run>.<key> in it).' }], structuredContent: { error: 'seated by the Authorization header' }, isError: true };
      if (name === 'pair' && !sname) return { content: [{ type: 'text', text: 'This connection keeps no session, so a seat from pair would be forgotten at once. Give the seat in the host\'s Authorization header instead: pair at POST /agent/v1/pair, then Bearer er1.<run>.<key> (see /agent/).' }], structuredContent: { error: 'no session to keep a seat in: give it in the Authorization header' }, isError: true };
      return mcp.call(name, args);
    } };
    const replies = []; let status = 200;
    for (const m of list) {
      if (reply(m)) continue;
      const out = await answerRpc(m, { mcp: tools, instructions: connector ? LINK_INSTRUCTIONS : HTTP_INSTRUCTIONS });
      if (!out) continue;
      replies.push(out.reply); if (!many && out.status !== 200) status = out.status;
    }
    await pending;
    const extra = made ? { 'mcp-session-id': made } : {};
    if (!replies.length) return new Response(null, { status: 202, headers: { ...MCP_CORS, ...extra } });   // notifications only
    return json(status, many ? replies : replies[0], extra);
  };
}
