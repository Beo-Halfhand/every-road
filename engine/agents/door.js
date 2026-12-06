// The door for outside agents: the read API's view of a run, plus pairing and one act endpoint. The run is held by
// the Worker and re-played on every change (worker/agents.js: a Durable Object per run), so nothing an agent or the
// browser does is taken on its word, and every move goes through the engine's own door with the seat and the pace
// floor applied.
//
//   POST /agent/v1/runs/{run}/offer    x-player-key   { seat: { mode, lead? } }     -> 201 { code, expires }
//   POST /agent/v1/pair                               { code, agent, webhook? }    -> 200 { run, key, seat }
//        (a pair that is refused, for a bad name or webhook or seat, never uses the code up: send it again)
//   GET  /agent/v1/runs/{run}/observe  x-agent-key    ?wait=1&after=<at|screen>    -> 200 { observation, actions, may, talk, at, missed, ... }
//   GET  /agent/v1/runs/{run}/stream   x-agent-key                                 -> 200 text/event-stream: one event per change
//   POST /agent/v1/runs/{run}/act      x-agent-key    { action }                   -> 200 { ok, beat, actions } | 409 | 429
//   POST /agent/v1/runs/{run}/suggest  either key     { action, why?, screen? }    -> 200 { suggestion }  advice only
//   POST /agent/v1/runs/{run}/say      either key     { text }                     -> 201 { say }         a line in the agent's window
//   POST /agent/v1/runs/{run}/point    x-agent-key    { spot, screen }             -> 200 { point }       a spot pulses on the person's picture
//        (screen: the screen it is meant for; the person has moved on from it: 409, and nothing pulses)
//   POST /agent/v1/runs/{run}/unpair   x-player-key                                -> 200 { seat: null }
//   POST /agent/v1/runs/{run}/leave    x-agent-key                                 -> 200 { seat: null, ended: 'left' }
//   GET  /agent/v1/runs/{run}/map      either key                                  -> 200 { chapters: [...] }  the choice map, in words
//   POST /agent/v1/runs/{run}/where    x-player-key   { at: 'map' | 'story' }      -> 200    the person is looking at the map, or is back
//                                                     { narration: 'playing' | 'quiet' | 'off' }   a line is being read aloud on their screen (or not); no one is woken for it
// A new code while an agent is seated (offer, again): the next pair takes the seat over and the old key stops working.
// The seat itself is never taken back by it: the person asked for a new code, not for the agent to go.
// A seat ends only when the person takes it back, the agent leaves, a new code is used, or the agent has said nothing for
// LIVE.quietMs (a chat agent calls only when its person writes to it, so it is kept through long quiet). An ended seat
// answers its old key 403 { error: "your seat has ended: …", ended: "person" | "left" | "quiet" | "code" }: only that
// answer means the seat is over (a 409 "not on screen" means look again).
// The person's side (a playtest, 2026-11-15: play a chapter together, at the person's own pace, pausing and coming back):
//   POST /agent/v1/runs                (x-player-key) { run, cursor, dev? }        -> 201 { run, key }   hand a run over
//                                                     (again, with its key, while no agent sits: 200, the copy replaced)
//   POST /agent/v1/runs/{run}/act      x-player-key   { action, by?: 'timer', then? } -> 200 | 409      the person's move
//        (action { type: 'handoff' }: co-op, at a choice: "Let <agent> roll". The agent may take that one choice)
//   POST /agent/v1/runs/{run}/wait     x-player-key   { on }                       -> 200    "wait for my agent" is on or off on their screen
//   POST /agent/v1/runs/{run}/rewind   x-player-key   { run, cursor }              -> 200    the person went back (dev Back, a restart)
//   POST /agent/v1/runs/{run}/clock    x-player-key   { ms }                       -> 200    their countdown has this long left
//   POST /agent/v1/runs/{run}/nudge    x-player-key                                -> 200    "what do you think?": the agent is woken to weigh in now
//   GET  /agent/v1/runs/{run}/follow   x-player-key   ?after=<n>&wait=1&rev=<rev>  -> 200 { events, cursor, seat, says, ... }
// The shared play log (a run handed over from the preview's dev sandbox only, dev: true): every screen the person
// reaches, every choice and who made it, what either side said, and notes, by screen ID, seven days from the last move.
//   POST /agent/v1/runs/{run}/log      x-player-key   { screen }                   -> 200    the person's screen reached
//   POST /agent/v1/runs/{run}/notes    either key     { screen, text }             -> 201 { note }
//   GET  /agent/v1/runs/{run}/log      either key                                  -> 200 { lines, screens, choices, notes }
//
// The live seat (a playtest, 2026-11-16: "the agent has to be IN the game with me, live"). Nobody polls: observe and
// follow hold a request open (wait=1, up to LIVE.holdMs) and answer the moment anything changes; a stream and a
// webhook say the same thing to an agent that would rather be told. Every request for one run is taken in turn
// (lock), so two writers can never lose each other's change; only the waiting itself happens outside the turn.
//
// What an agent is handed is what the person sees, said plainly: the words with the engine's marks taken out, a line
// about the picture, a few words for each thing on it, the lead-up to a choice and how long is left. Never a hidden
// value, and never a name that gives one away (a spot may carry a public name, "as").
import { createGame } from '../core/engine.js';
import { checkSeat, suggestOnly, seatFields } from '../core/seats.js';
import { idFor, KINDS } from '../core/screens.js';
import { MINIGAMES } from '../minigames/index.js';
import { skyOf } from '../core/sky.js';
import { openChapters } from '../map/locks.js';
import { newPairCode, normalCode, isPairCode, newKey, hashSecret, CODE_TTL_MS, defaultRandom } from './pairing.js';

// Watching: an agent may not move on faster than the person could read.
export const WATCH_PACE = { wordsPerMinuteMax: 220, minScreenMs: 2000, minChoiceMs: 2500 };
// holdMs: how long a waiting request is held. sayGapMs, sayPerMin: the say route's limits. liveMs: how long after
// its last call an agent still counts as there. streamMs, pingMs: a stream's length and its keep-alive.
export const LIVE = { holdMs: 25000, nudgeGapMs: 2500, sayGapMs: 1500, sayPerMin: 10, liveMs: 40000, streamMs: 5 * 60000, pingMs: 15000, quietMs: 30 * 60000 };
// quietMs: an agent keeps its seat while its key is good, however long it is quiet between calls. A seat with no word
// from the agent for this long is let go; that is decided when the person's screen next asks, never while the agent calls.
const MAX_WHY = 280, MAX_LOG = 3000, MAX_NOTES = 500, MAX_NOTE = 600, MAX_SAY = 280, MAX_SAYS = 200, MAX_HOOK = 300, MAX_TRAIL = 60, MAX_MISSED = 12;
// How long the person's screen holds a choice for the agent's advice in co-op (engine/ui/seat-ui.js HOLD_MS; a story
// sets its own with agents.holdSeconds). Told to the agent, so it knows how long it has.
export const HOLD_SECONDS = 10;
// An agent's name, as its seat keeps it: lowercase letters, digits, - and _. Capitals and spaces are taken in
// ("Scout", "My Agent") and put in that form; the person's screen shows it with its capital again.
export const AGENT_NAME_RULE = 'an agent needs a name: letters, digits, - and _, up to 40. Capitals and spaces are fine ("Scout" is kept as "scout")';
export const agentName = (s) => { const n = String(s === undefined || s === null ? '' : s).trim().toLowerCase().replace(/\s+/g, '-'); return /^[a-z0-9_-]{1,40}$/.test(n) ? n : ''; };
export const SCREEN_ID = /^\d{1,2}·(\d{1,2}|\?)·\d{1,3}$|^\d{1,2}·end$/;
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// A say line is only ever shown, never read by the game: plain text, with the engine's own marks taken out so it
// cannot pass for a line of the story (¶ ◆, and a leading ^portrait, @Name: or #tag).
export const sayText = (s) => clean(String(s || '').replace(/[¶◆]/g, ' '), MAX_SAY + 80).replace(/^\^[a-z_]+\s+/, '').replace(/^[\^@#\s]+/, '').slice(0, MAX_SAY).trim();
const RUN_ID = /^[A-Za-z0-9_]{1,48}$/;
// A webhook is the agent's own address: https, a real host name, no sign-in in it.
export const hookOk = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' && !x.username && !x.password && String(u).length <= MAX_HOOK && /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(x.hostname); } catch (e) { return false; } };

// The words of a screen as a person reads them: paragraphs split, ^portrait and @Name: taken off and said in words.
const PORTRAIT = /^\^([a-z_]+) /, SPEAKER = /^@([\p{L}][\p{L}\p{N} .'’-]{0,38}?): /u;
export function plainText(raw, speaker = '') {
  let portrait = '';
  const paragraphs = String(raw || '').split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean).map((p) => {
    let who = typeof speaker === 'string' ? speaker : '', note = false, m;
    if ((m = PORTRAIT.exec(p))) { portrait = m[1]; p = p.slice(m[0].length); }
    if ((m = SPEAKER.exec(p))) { who = m[1]; p = p.slice(m[0].length); }
    if (p.startsWith('◆')) { note = true; p = p.replace(/^◆\s*/, ''); }
    return { text: p, ...(who ? { speaker: who } : {}), ...(note ? { note: true } : {}) };
  });
  return { paragraphs, portrait, text: paragraphs.map((q) => (q.speaker ? `${q.speaker}: “${q.text}”` : q.text)).join('\n\n') };
}

// What the door keeps of a story's choice graphs (lib/graph.mjs), for the map it tells an agent: each chapter's choice
// points in order, with their titles, their scenes and every option's words. No path counts, no values.
export function mapData(graphs) {
  const out = {};
  for (const [id, g] of Object.entries(graphs || {})) out[id] = { title: g.title || '', scenes: (g.scenes || []).map((s) => ({ id: s.id, title: s.title })), points: [...(g.points || [])].sort((a, b) => a.order - b.order).map((p) => ({ id: p.id, title: p.title || '', scene: p.scene || '', ask: (p.asks || [])[0] || '', options: (p.options || []).map((o) => ({ id: o.id, text: (o.labels || [])[0] || o.id, ...(o.hidden ? { hidden: true } : {}) })) })) };
  return out;
}

// A connector link (0.0.29): <site>/agent/mcp/c/<token>, made on the person's screen for a chat app (claude.ai,
// ChatGPT, Claude Code). One paste seats the agent: no header, no terminal, no key the model can see. The token is
// 32 random bytes; the door keeps only its hash (an index entry, like a pairing code's, for at most CONNECTOR_TTL_MS)
// and, once the agent has sat down through it, the seat's key sealed with the token (AES-GCM: only a caller holding
// the token can open it). One seat: the agent leaving, the person taking the seat back or making a new code or link,
// a quiet seat let go, or the run let go, all end it.
export const CONNECTOR_TTL_MS = 7 * 24 * 3600 * 1000;
export const CONNECTOR_TOKEN = /^[A-Za-z0-9_-]{40,64}$/;
const subtleOf = (subtle) => subtle || globalThis.crypto.subtle;
const b64u = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
async function sealKeyFor(token, subtle) { const raw = await subtleOf(subtle).digest('SHA-256', new TextEncoder().encode(`every-road connector seal:${token}`)); return subtleOf(subtle).importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); }
export async function sealWithToken(token, text, subtle) { const iv = globalThis.crypto.getRandomValues(new Uint8Array(12)); const box = new Uint8Array(await subtleOf(subtle).encrypt({ name: 'AES-GCM', iv }, await sealKeyFor(token, subtle), new TextEncoder().encode(text))); return `${b64u(iv)}.${b64u(box)}`; }
export async function openWithToken(token, sealed, subtle) { try { const [iv, box] = String(sealed).split('.'); const out = await subtleOf(subtle).decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await sealKeyFor(token, subtle), unb64u(box)); return new TextDecoder().decode(out); } catch (e) { return null; } }
export const newConnectorToken = (random = defaultRandom) => b64u(random(32));
export const connectorHash = (token, subtle) => hashSecret(`connector:${token}`, subtle);

export function memoryHeld() {
  const runs = new Map(), offers = new Map();
  return {
    async getRun(id) { const r = runs.get(id); return r ? JSON.parse(JSON.stringify(r)) : null; },
    async putRun(id, rec) { runs.set(id, JSON.parse(JSON.stringify(rec))); },
    async createRun(id, rec) { if (runs.has(id)) return false; runs.set(id, JSON.parse(JSON.stringify(rec))); return true; },
    async putOffer(hash, offer) { offers.set(hash, { ...offer }); },
    async getOffer(hash) { const o = offers.get(hash); return o ? { ...o } : null; },   // a look that does not use the code up
    async takeOffer(hash) { const o = offers.get(hash) || null; offers.delete(hash); return o; },
  };
}

// pictures: { bg: { "<picture>": "one line about it" }, faces: { "<portrait>": "Name" } } (lib/build.mjs, from the art
// list). post(url, body): sends a webhook; the Worker gives one, a test gives its own, and with none there are none.
export function createAgentDoor({ held, contents, config, pictures = null, maps = null, clock = () => Date.now(), random = defaultRandom, subtle, maxBytes = 65536, holdMs = LIVE.holdMs, post = null, allowHook = hookOk, realClock = () => Date.now() } = {}) {
  const res = (status, body) => ({ status, body });
  const on = () => !!(config.agents && config.agents.enabled && config.agents.outside);
  const paceFor = (seat) => (seat && seat.mode === 'watch' ? WATCH_PACE : config.pace);
  const real = realClock;   // the waiting is the wire's, not the story's: it runs on the real clock (a test may move it)
  // One game kept in memory per held run (a Durable Object lives for many requests); rebuilt by a strict re-play of
  // the stored log whenever the stored version moves on without it, or the seat (and so the pace) changes.
  let cache = null;
  const build = (rec) => createGame({ contents, config: { ...config, pace: paceFor(rec.seat) }, run: rec.run, cursor: rec.cursor, clock, strict: true, strictBy: !rec.dev, obsAt: rec.obsAt });
  function gameOf(id, rec) {
    if (cache && cache.id === id && cache.v === rec.v && cache.mode === (rec.seat ? rec.seat.mode : '')) return cache.game;
    const game = build(rec); cache = { id, v: rec.v, mode: rec.seat ? rec.seat.mode : '', game }; return game;
  }

  // ── One at a time, and waking whoever waits ──
  const locks = new Map(), waiters = new Map(), streams = new Map(), agentSeen = new Map(), agentWaits = new Map();
  const agentSaw = new Map();   // the screen each run's agent was last told of: what a point or advice with no "screen" is taken to be about
  // How the agent's last call came: 'wait' (a held look, or a stream) or 'turn' (a plain call, as a chat agent makes
  // once a turn; a pair is one). A seated agent whose last call was a turn, with no webhook, is "between turns" on the person's window
  // (a solid dot), not away (0.0.27). Kept with the run too (agentHow), when it changes, so it outlives this object.
  // Whether it has ever held a wait in this seat (agentWaited) decides, with what it said at pairing (agentKind), if it is
  // a chat agent: one that only runs when its person writes to it (0.0.27, a co-play: a nudge and a hand-off reached a
  // chat agent a screen late). The person's screen then holds a nudged or handed-over screen for it (seat-ui.js).
  const agentHow = new Map(), agentWaited = new Map();
  async function noteHow(id, how) {
    const first = how === 'wait' && !agentWaited.get(id);
    if (agentHow.get(id) === how && !first) return; agentHow.set(id, how); if (how === 'wait') agentWaited.set(id, true);
    await lock(id, async () => { const rec = await held.getRun(id); if (rec && rec.agentKeyHash && (rec.agentHow !== how || (how === 'wait' && !rec.agentWaited))) await held.putRun(id, { ...rec, agentHow: how, ...(how === 'wait' ? { agentWaited: true } : {}) }); });
    wake(id);
  }
  // Is this seat's agent a chat agent? Declared at pairing (kind: "chat" or "live"), or, with none said, inferred: it
  // has never held a wait or a stream, and has no webhook.
  const isChat = (id, rec) => !!rec.agentKeyHash && (rec.agentKind === 'chat' || (rec.agentKind !== 'live' && !rec.hook && !agentWaited.get(id) && !rec.agentWaited));
  function lock(id, fn) {
    const prev = locks.get(id) || Promise.resolve();
    const next = prev.then(() => fn(), () => fn());
    const tail = next.catch(() => {}); locks.set(id, tail); tail.then(() => { if (locks.get(id) === tail) locks.delete(id); });
    return next;
  }
  const live = (id) => (agentWaits.get(id) || 0) > 0 || real() - (agentSeen.get(id) || 0) < LIVE.liveMs;
  function wake(id) { for (const w of [...(waiters.get(id) || [])]) w(); }
  // When the agent's last held request ends, the person's own held request is woken a moment later if no other has
  // begun (an agent that listens again at once is not news), so their screen learns within ~1.5 s that it stopped
  // listening, not up to a hold late (0.0.27: found by the check for the hollow "away" dot).
  function settle(id) { const t = setTimeout(() => { if (!(agentWaits.get(id) || 0)) wake(id); }, 1500); if (t && t.unref) t.unref(); }
  function sawAgent(id) { const was = live(id); agentSeen.set(id, real()); if (!was) wake(id); }
  function waitFor(id, ms) {
    return new Promise((done) => {
      const set = waiters.get(id) || new Set(); waiters.set(id, set);
      let t = 0; const fn = () => { clearTimeout(t); set.delete(fn); if (!set.size) waiters.delete(id); done(); };
      set.add(fn); t = setTimeout(fn, Math.max(0, ms));
    });
  }
  // Every change goes through here: the new record is stored, whoever waits is woken, and a change the person (or
  // the story) made is sent to the agent's stream and webhook. change: { from: 'person' | 'agent', what }.
  function tell(id, rec, change) {
    wake(id);
    if (!change || change.from === 'agent' || change.quiet) return;
    const subs = streams.get(id); const hook = rec.hook && post ? rec.hook : '';
    if (!(subs && subs.size) && !hook) return;
    let ev; try { const game = gameOf(id, rec); const o = game.observe(); ev = { run: id, screen: screenOf(game, o), type: o.type === 'gap' ? 'between' : o.type, change: change.what, at: String(rec.rev || 0) }; } catch (e) { return; }
    for (const s of [...(subs || [])]) s(ev);
    if (subs && subs.size) agentSaw.set(id, ev.screen);
    if (hook) { try { Promise.resolve(post(hook, ev)).catch(() => {}); } catch (e) { /* a webhook never breaks the game */ } }
  }
  // trail: a short list of what has happened in the run, newest last, each with the rev it happened at. An agent that
  // was not looking is told what it missed from it (observe ?after=, "missed").
  const trailed = (rec, rev, change) => (change && change.trail ? { trail: [...(rec.trail || []), ...[].concat(change.trail).map((x) => ({ rev, ...x }))].slice(-MAX_TRAIL) } : {});
  async function write(id, rec, patch, change) {
    const rev = (rec.rev || 0) + 1;
    const next = { ...rec, ...patch, ...trailed(rec, rev, change), rev };
    await held.putRun(id, next); tell(id, next, change); return next;
  }
  async function save(id, rec, game, extra = {}, change = null) {
    const seat = game.seat();
    const rev = (rec.rev || 0) + 1;
    const next = { ...rec, ...extra, ...trailed(rec, rev, change), run: game.run(), cursor: game.cursor(), obsAt: clock(), seat, v: (rec.v || 0) + 1, rev, updated: clock() };
    await held.putRun(id, next);
    if (cache && cache.id === id) { cache.v = next.v; if (cache.mode !== (seat ? seat.mode : '')) cache = null; }
    tell(id, next, change);
    return next;
  }
  // Why a seat ended, in the words an agent is told (and the person's screen shows).
  const ENDED = { person: 'the person took the seat back', left: 'you left the seat', quiet: `no word from you for ${LIVE.quietMs / 60000} minutes`, code: 'a new code was used' };
  // End the seat: the person took it back, the agent left, or it was quiet too long. The key ends and the run says so.
  async function endSeat(id, rec, why) {
    const game = gameOf(id, rec); const r = game.act({ type: 'seat', seat: null }, { by: 'human' });
    if (!r.ok) return { err: res(409, { error: r.reason }) };
    const hook = rec.hook; const who = (rec.seat && rec.seat.agent) || 'the agent';
    const note = why === 'person' ? null : { k: 'note', screen: '', by: 'you', text: why === 'left' ? `${who} left the seat` : `${who} was let go after ${LIVE.quietMs / 60000} minutes with no word` };
    if (rec.connector && held.takeOffer) await held.takeOffer(rec.connector.hash);   // a link ends with the seat it made
    const next = await save(id, rec, game, { agentKeyHash: '', suggestion: null, point: null, clock: null, hook: '', connector: null, ended: { why, at: clock(), agent: who }, ...(note && rec.dev ? logged(rec, note) : {}) }, { from: why === 'left' ? 'agent' : 'person', what: 'seat', quiet: true });
    for (const s of [...(streams.get(id) || [])]) s({ run: id, change: 'seat', seat: null, ended: why, at: String(next.rev) }, true);
    if (hook && post) { try { Promise.resolve(post(hook, { run: id, change: 'seat', seat: null, ended: why })).catch(() => {}); } catch (e) { /* a webhook never breaks the game */ } }
    return { next };
  }
  async function holder(id, headers, kind) {
    const rec = await held.getRun(id); if (!rec) return { err: res(404, { error: 'no such held run' }) };
    const key = headers[`x-${kind}-key`] || '';
    const want = kind === 'player' ? rec.playerKeyHash : rec.agentKeyHash;
    if (!key || !want || (await hashSecret(key, subtle)) !== want) {
      // An agent whose key has ended is told why, and what to do. This is the only answer that means the seat is gone.
      if (kind === 'agent' && key && rec.ended) return { err: res(403, { error: `your seat has ended: ${ENDED[rec.ended.why] || rec.ended.why}. Ask the person for a new code (their window has a "New code" button, or Settings, Agent seat).`, ended: rec.ended.why, at: rec.ended.at }) };
      return { err: res(403, { error: `a ${kind} key for this run is needed` }) };
    }
    if (kind === 'agent' && clock() - (rec.agentHeard || 0) > 30000) { rec.agentHeard = clock(); await held.putRun(id, { ...rec }); }   // any call of the agent's counts as heard (kept at most every half minute)
    return { rec };
  }
  async function either(id, headers) {   // the person's key or the paired agent's; says whose
    const rec = await held.getRun(id); if (!rec) return { err: res(404, { error: 'no such held run' }) };
    for (const kind of ['player', 'agent']) {
      const key = headers[`x-${kind}-key`] || ''; const want = kind === 'player' ? rec.playerKeyHash : rec.agentKeyHash;
      if (key && want && (await hashSecret(key, subtle)) === want) {
        if (kind === 'agent' && clock() - (rec.agentHeard || 0) > 30000) { rec.agentHeard = clock(); await held.putRun(id, { ...rec }); }   // any call of the agent's counts as heard
        return { rec, who: kind };
      }
    }
    // an agent whose key has ended is told why (the only answer that means the seat is over)
    const k = headers['x-agent-key'] || ''; if (k && rec.ended && !rec.agentKeyHash) return { err: res(403, { error: `your seat has ended: ${ENDED[rec.ended.why] || rec.ended.why}. Ask the person for a new code (their window has a "New code" button, or Settings, Agent seat).`, ended: rec.ended.why, at: rec.ended.at }) };
    return { err: res(403, { error: 'a key for this run is needed' }) };
  }

  // ── What an agent is told ──
  const screenOf = (game, o) => { try { return idFor(contents, game, o.type === 'gap' ? { type: 'line' } : o); } catch (e) { return ''; } };   // between screens: the one just left
  const whoOf = (by) => (by && by.startsWith('agent:') ? by.slice(6) : by === 'timer' ? 'the clock' : 'you');
  const spotName = (game, id) => (game.spot(id) || {}).as || id;   // the name an agent is given: never one that tells what touching it will say
  const spotIn = (game, name) => { const hit = (game.observe().spots || []).find((x) => x.id === name || spotName(game, x.id) === name); return hit ? hit.id : ''; };
  const spotOut = (game, x) => ({ id: spotName(game, x.id), label: (game.spot(x.id) || {}).label || 'Something to look at', x: x.x, y: x.y, ...(x.need ? { need: true } : {}) });
  function foundHere(game, rec) {   // a find: the ones already found on this picture, with what each said
    const ch = contents.chapters.find((c) => c.id === game.chapter()) || {}, bg = game.bg();
    const touched = new Set(rec.run.events.filter((e) => e.ch === ch.id && e.point && e.point.startsWith('spot.')).map((e) => e.point.slice(5)));
    return (ch.spots || []).filter((sp) => sp.need && sp.bg === bg && touched.has(sp.id)).map((sp) => ({ id: sp.as || sp.id, label: sp.label || '', line: sp.line || '' }));
  }
  // What is on screen besides the words: the picture, the face and the place label, worked out from the screens shown
  // so far the way the page works them out (a paragraph's own ^portrait wins over the screen's tag).
  function showing(game) {
    let bg = '', face = '', place = '', sky = '';
    for (const b of game.seen()) {
      const t = b.tags || {};
      if (t.bg) bg = t.bg; if (typeof t.ctx === 'string') place = t.ctx; if (t.portrait) face = t.portrait; if (typeof t.sky === 'string') sky = t.sky;
      const pt = plainText(b.text).portrait; if (pt) face = pt;
      const cue = typeof t.hit === 'string' ? t.hit : typeof t.cue === 'string' ? t.cue : ''; if (cue) bg = cue;
    }
    bg = bg || game.bg(); const P = pictures || {};
    return {
      picture: bg ? { id: bg, description: (P.bg && P.bg[bg]) || '' } : null,
      portrait: face && face !== 'none' ? { id: face, name: (P.faces && P.faces[face]) || face.charAt(0).toUpperCase() + face.slice(1) } : null,
      place,
      // the weather and light over the picture, in words (the person sees it; the agent is told it)
      ...(sky && skyOf(sky).says ? { weather: skyOf(sky).says } : {}),
    };
  }
  function labelOf(game, o, a) {
    if (a.label) return a.label;
    if (a.type === 'choose') return ((o.choices || []).find((c) => c.id === a.id) || {}).text || a.id;
    if (a.type === 'wait') return 'let the time run out';
    if (a.type === 'advance') return o.type === 'end' ? 'go on to the next chapter' : 'read on';
    if (a.type === 'touch') return `touch: ${(game.spot(a.id) || {}).label || 'something on the picture'}`;
    return a.type === 'play' ? 'play it' : a.type;
  }
  const actOut = (game, o, a) => ({ ...a, ...(a.type === 'touch' ? { id: spotName(game, a.id) } : {}), label: labelOf(game, o, a) });
  const sameMove = (a, b) => a.type === b.type && (a.id || '') === (b.id || '') && JSON.stringify(a.input || null) === JSON.stringify(b.input || null);
  function gameOut(g) {
    if (!g) return null;
    const out = { id: g.id, kind: KINDS[g.id] || g.id, verbs: (MINIGAMES[g.id] || {}).verbs || '' };
    for (const k of ['seconds', 'hold', 'slack', 'sides', 'items', 'label', 'noun', 'hint', 'title', 'start', 'glint']) if ((typeof g[k] === 'string' && g[k]) || (Number.isFinite(g[k]) && g[k] > 0)) out[k] = g[k];
    return out;
  }
  const pointKey = (rec, screen) => `${screen}|${rec.run.events.filter((e) => e.point && !e.point.startsWith('spot.')).length}`;   // one point a screen, however many things are touched on it
  const clockNow = (rec) => (rec.clock && rec.clock.n === rec.run.events.length && rec.clock.ch === (rec.cursor || {}).ch ? rec.clock : null);
  // What the agent missed: everything in the trail since the answer it names in `after` (its `at`, or a screen ID: since
  // the person last reached that screen), oldest first, the last MAX_MISSED of it.
  function missedSince(rec, after) {
    const tr = rec.trail || []; if (!after) return null;
    let from;
    if (SCREEN_ID.test(after)) { let i = -1; tr.forEach((x, k) => { if ((x.k === 'screen' || x.k === 'back') && x.screen === after) i = k; }); from = i < 0 ? [] : tr.slice(i + 1); }
    else { const n = Number(after); if (!Number.isFinite(n)) return null; from = tr.filter((x) => x.rev > n); }
    const list = from.slice(-MAX_MISSED).map(({ rev, ...x }) => ({ ...x, at: String(rev) }));
    return { list, more: from.length - list.length };
  }
  function view(id, game, rec, by, after = '') {
    const o = game.observe(), seat = game.seat(), mine = game.actions(by), all = game.actions();
    const may = mine.length ? 'act' : suggestOnly(seat) ? 'suggest' : 'wait';
    const moves = may === 'suggest' ? all.filter((a) => a.type === 'choose' || a.type === 'wait' || a.type === 'play') : mine;
    const screen = screenOf(game, o), base = { screen, chapter: o.chapter, scene: o.scene || game.scene(), ...showing(game) };
    let ob;
    if (o.type === 'line') {
      const pt = plainText(o.text, o.tags && o.tags.speaker);
      ob = { type: 'line', ...base, text: pt.text, paragraphs: pt.paragraphs, choiceNext: !!o.choiceNext, spots: (o.spots || []).map((x) => spotOut(game, x)), ...(o.find ? { find: { left: o.find.left, ask: o.find.ask, found: foundHere(game, rec) } } : {}) };
    } else if (o.type === 'choice') {
      const lines = game.seen(), above = lines[lines.length - 1], c = clockNow(rec);
      const timed = o.timed || (o.game && o.game.seconds) || 0;
      ob = { type: 'choice', ...base, leadUp: above ? plainText(above.text, above.tags && above.tags.speaker).text : '', ask: o.ask || 'What do you do?', choices: o.choices, point: o.point, game: gameOut(o.game), timed,
        secondsLeft: c ? Math.max(0, Math.round((c.ends - clock()) / 100) / 10) : null, clock: c ? 'running' : timed ? 'not started' : 'none',
        // co-op: how long the person's screen holds this choice for advice before it goes on without it (waits: they
        // have set it to wait for the agent, so it holds much longer). A hand-off: the person gave the agent this one.
        ...(suggestOnly(seat) ? { advice: { holdSeconds: Number(config.agents && config.agents.holdSeconds) > 0 ? Number(config.agents.holdSeconds) : HOLD_SECONDS, waits: !!rec.waits } } : {}),
        ...(o.handoff ? { handoff: { to: o.handoff, note: 'The person handed you this one. It is yours to take, once: act.' } } : {}) };
    } else if (o.type === 'gap') ob = { type: 'between', ...base, note: 'Between screens: the last choice is playing out on the person\'s screen. Ask again (wait=1 holds until the next screen).' };
    else {   // a chapter's end card. The roads of the chapter just played come with it, as the person's map has them.
      const end = (game.meta() || {}).end || {}; const ch = mapOut(rec).find((c) => c.id === o.chapter);
      // A chapter end is not the end (2026-11-18: an agent left the seat at 1·end because its own prompt said to): the
      // answer says plainly whether the story goes on, and that the seat goes on with it, with no new code.
      const i = contents.chapters.findIndex((c) => c.id === o.chapter), nx = contents.chapters[i + 1] || null;
      const continues = !!nx && game.actions().length > 0;
      const after = continues ? { continues: true, next: { n: i + 2, id: nx.id, title: (nx.meta && nx.meta.title) || '' }, note: `A chapter end is not the end: the story goes on into Chapter ${i + 2} when the person reads on, and you stay seated (no new code). Stay unless the person says stop.` } : { continues: false, note: 'This is the end of the story as it stands. Stay seated unless the person says stop: they may replay a chapter.' };
      ob = { type: 'end', ...base, ...after, text: [end.kicker, end.title, end.next].filter(Boolean).join('\n'), ...(ch && ch.points ? { roads: ch.points.filter((p) => p.taken).map((p) => ({ title: p.title, taken: p.taken.text, by: p.taken.by, notTaken: p.notTaken })) } : {}) };
    }
    // Every observation carries text (2026-11-18: an agent read an empty text right after a choice, 5·1·4 → 5·1·5). Between
    // screens it is the words still on the person's screen while the choice plays out; a screen with no words of its own
    // says so, with the picture (wordless: true), never an empty string.
    if (ob.type === 'between' || (ob.type === 'line' && !String(ob.text || '').trim())) {
      const shown = [...game.seen()].reverse().map((b) => plainText(b.text, b.tags && b.tags.speaker).text).find((x) => x.trim()) || '';
      if (ob.type === 'between') ob.text = shown || '(between screens: the next screen is coming)';
      else { const pic = base.picture && base.picture.description; ob.text = pic ? `(no words on this screen: ${pic})` : '(no words on this screen)'; ob.wordless = true; }
    }
    const sug = rec.suggestion && rec.suggestion.at === rec.run.events.length && rec.suggestion.from === 'player' ? rec.suggestion : null;
    const missed = missedSince(rec, after);
    const canPoint = may === 'suggest' && o.type === 'line' && (o.spots || []).length > 0;
    return {
      observation: ob, actions: moves.map((a) => actOut(game, o, a)), may, seat, turn: o.turn || null, suggestion: sug,
      ...(canPoint ? { points: { left: rec.point && rec.point.key === pointKey(rec, screen) ? 0 : 1, spots: (o.spots || []).map((x) => spotName(game, x.id)) } } : {}),
      last: rec.last || null, talk: (rec.says || []).slice(-12), at: String(rec.rev || 0),
      ...(missed ? { missed: missed.list, ...(missed.more > 0 ? { missedMore: missed.more } : {}) } : {}),
      // The person asked "what do you think?" (the Nudge button, or a question typed in the window) and has not been
      // answered yet. It is in every answer until the agent, having been told of it, says or advises.
      ...(rec.nudge && !rec.nudge.answered ? { nudge: { screen: rec.nudge.screen, ...(rec.nudge.text ? { text: rec.nudge.text } : {}), secondsAgo: Math.max(0, Math.round((clock() - rec.nudge.at) / 1000)), stale: rec.nudge.screen !== screen } } : {}),
      person: { screen: rec.personAt || '', last: rec.updated || 0, ...(rec.looking === 'map' ? { looking: 'the choice map' } : {}), ...(rec.narration && rec.narration !== 'off' ? { narration: rec.narration === 'playing' ? 'a line is being read aloud' : 'on, quiet just now' } : {}) },
      map: `GET /agent/v1/runs/${id}/map`,
    };
  }
  // The play log's own lines (dev sandbox runs): appended as things happen, never worked out afterwards, so going
  // back and playing a screen again shows as it happened.
  const logged = (rec, entry) => (rec.dev ? { log: [...(rec.log || []), { ...entry, at: clock() }].slice(-MAX_LOG) } : {});
  function picksOf(game, events, texts) {   // what a move's events say was chosen, for the log and for "last"
    const out = [];
    for (const e of events || []) {
      if (!e.point) continue;
      if (e.point.startsWith('spot.')) out.push({ k: 'pick', n: e.seq, by: whoOf(e.by), text: `touched ${spotName(game, e.point.slice(5))}` });
      else out.push({ k: 'pick', n: e.seq, by: whoOf(e.by), text: `${e.point} → ${e.id}`, point: e.point, id: e.id, label: texts[e.id] || '' });
    }
    return out;
  }
  const visibleTexts = (game) => Object.fromEntries((game.observe().choices || []).map((c) => [c.id, c.text]));
  function afterMove(rec, game, r, texts, screenBefore) {   // the log lines and "last" a move leaves
    const picks = picksOf(game, r.events, texts); let log = rec.log;
    if (rec.dev) { log = [...(rec.log || [])]; for (const p of picks) log.push({ k: 'pick', n: p.n, by: p.by, text: p.text, at: clock() }); log = log.slice(-MAX_LOG); }
    const p = picks.filter((x) => x.point).pop();
    return { ...(rec.dev ? { log } : {}), ...(p ? { last: { screen: screenBefore, point: p.point, id: p.id, text: p.label, by: p.by } } : {}) };
  }
  function logLines(rec) {
    const screens = (rec.log || []).filter((x) => !x.k), notes = rec.notes || [];
    const choices = rec.run.events.map((e, i) => ({ e, i })).filter(({ e }) => e.point).map(({ e, i }) => ({ n: i + 1, ch: e.ch, point: e.point, id: e.id, by: whoOf(e.by) }));
    const lines = [];
    if (rec.logv === 2) {   // in the order things happened
      let here = '';
      for (const x of rec.log || []) {
        if (!x.k) { lines.push(x.screen); here = x.screen; }
        else if (x.k === 'pick') lines.push(`   ${x.text}  (${x.by})`);
        else if (x.k === 'back') lines.push('   ↩ went back');
        else if (x.k === 'note') lines.push(`   NOTE${x.screen && x.screen !== here ? ` on ${x.screen}` : ''} (${x.by}): ${x.text}`);
        else if (x.k === 'say') lines.push(`   SAID (${x.by}): ${x.text}`);
        else if (x.k === 'advice') lines.push(`   ADVICE (${x.by}): ${x.text}${x.why ? `. ${x.why}` : ''}`);
        else if (x.k === 'point') lines.push(`   POINTED (${x.by}): ${x.text}`);
        else if (x.k === 'nudge') lines.push('   NUDGE (you): what do you think?');
        else if (x.k === 'handoff') lines.push(`   HANDED OVER (you): ${x.text}`);
      }
      return { lines, screens, choices, notes };
    }
    // A run handed over before 0.0.16: each choice under the screen it was made on, each note under its screen.
    let c = 0; const told = new Set(); const line = (x) => `   ${x.point.startsWith('spot.') ? `touched ${x.point.slice(5)}` : `${x.point} → ${x.id}`}  (${x.by})`;
    for (const sc of screens) {
      while (c < choices.length && choices[c].n <= sc.n) lines.push(line(choices[c++]));
      lines.push(sc.screen);
      notes.forEach((q, k) => { if (q.screen === sc.screen && !told.has(k)) { lines.push(`   NOTE (${q.by}): ${q.text}`); told.add(k); } });
    }
    while (c < choices.length) lines.push(line(choices[c++]));
    notes.forEach((q, k) => { if (!told.has(k)) lines.push(`NOTE on ${q.screen} (${q.by}): ${q.text}`); });
    return { lines, screens, choices, notes };
  }
  function followBody(id, rec, after) {
    // Where the screen opens to show the held run's screen: at the passage above a choice, so the choice comes up
    // under its words; otherwise the screen before (a save re-plays the way every save does: the cursor, then one step).
    const g0 = gameOf(id, rec); const o0 = g0.observe(); const lines = g0.seen(); const above = lines[lines.length - 1];
    const open = rec.cursor ? { ch: rec.cursor.ch, beats: Math.max(0, rec.cursor.beats - (o0.type === 'choice' && above && above.choiceNext ? 2 : 1)) } : null;
    const sug = rec.suggestion && rec.suggestion.from === 'agent' && rec.suggestion.at === rec.run.events.length ? rec.suggestion : null;
    const screen = screenOf(g0, o0);
    return { v: rec.v, rev: rec.rev || 0, total: rec.run.events.length, events: rec.run.events.slice(after), ...(after === 0 ? { run: rec.run } : {}), cursor: rec.cursor, open, seat: rec.seat, suggestion: sug, paired: !!rec.agentKeyHash, link: rec.connector ? { agent: rec.connector.agent, used: !!rec.connector.box, expires: rec.connector.expires } : null, screen,
      says: (rec.says || []).slice(-40), nudge: rec.nudge && !rec.nudge.answered ? { n: rec.nudge.n, screen: rec.nudge.screen } : null, point: rec.point && rec.point.key === pointKey(rec, screen) ? { spot: rec.point.spot, by: rec.point.by } : null, agent: { live: !!rec.agentKeyHash && live(id), ...heardOf(id, rec), quietMin: LIVE.quietMs / 60000 }, ...(rec.ended && !rec.agentKeyHash ? { ended: rec.ended } : {}) };
  }

  // When the agent was last heard from (any call of its own): told to the person's screen, so a seat that looks
  // taken but has gone quiet shows. waiting: it has a request held open right now. heardAgo: seconds since its last
  // call (null: not since this run was last woken; then the stored time, kept at most every half minute, is used).
  function heardOf(id, rec) {
    if (!rec.agentKeyHash) return {};
    const waiting = (agentWaits.get(id) || 0) > 0, mem = agentSeen.get(id), at = mem ? clock() - (real() - mem) : rec.agentHeard || 0;
    const how = agentHow.get(id) || rec.agentHow || '';
    return { waiting, heardAgo: waiting ? 0 : at ? Math.max(0, Math.round((clock() - at) / 1000)) : null, turns: !waiting && how === 'turn' && !rec.hook, chat: isChat(id, rec), ...(rec.agentKind ? { kind: rec.agentKind } : {}) };
  }
  // How long the agent has said nothing, exactly, in ms (0 while a request of its is held open; null: not known, as after
  // the object was evicted before any call was stored). The quiet rule reads this, not the rounded "last heard".
  function silentMs(id, rec) {
    if ((agentWaits.get(id) || 0) > 0) return 0;
    const mem = agentSeen.get(id), at = mem ? clock() - (real() - mem) : rec.agentHeard || 0;
    return at ? Math.max(0, clock() - at) : null;
  }
  // The choice map, in words: what the person's own map shows them, and no more. For each chapter the run may see
  // (engine/map/locks.js): every choice point in order, its question, every option's words, which was taken and by
  // whom. A chapter not reached yet is locked: its title only.
  function mapOut(rec) {
    const evs = rec.run.events, started = new Map();
    for (const e of evs) { if (e.type === 'chapter.start') started.set(e.ch, { id: e.ch, finished: false }); if (e.type === 'chapter.end' && started.has(e.ch)) started.get(e.ch).finished = true; }
    const open = openChapters(contents.chapters, [...started.values()]);
    return contents.chapters.map((c, i) => {
      const g = (maps && maps[c.id]) || null, title = (c.meta && c.meta.title) || (g && g.title) || '';
      if (!open.has(c.id)) return { id: c.id, n: i + 1, title, locked: true, note: `Unlocks after Chapter ${i}` };
      const here = started.get(c.id); const picks = new Map(evs.filter((e) => e.ch === c.id && e.point && !e.point.startsWith('spot.')).map((e) => [e.point, e]));
      const points = ((g && g.points) || (c.meta.points || []).map((p) => ({ id: p.id, title: p.title || '', scene: p.scene || '', ask: '', options: [] }))).map((p) => {
        const ev = picks.get(p.id) || null, sc = ((g && g.scenes) || c.meta.scenes || []).find((x) => x.id === p.scene);
        const opt = ev ? p.options.find((o) => o.id === ev.id) : null;
        return { id: p.id, title: p.title, ...(sc ? { scene: sc.title } : {}), ...(p.ask ? { ask: p.ask } : {}),
          taken: ev ? { id: ev.id, text: opt ? opt.text : ev.id, by: ev.by === 'timer' ? 'the clock' : whoOf(ev.by) } : null,
          notTaken: p.options.filter((o) => !ev || o.id !== ev.id).map((o) => o.text), ...(ev ? {} : { note: 'not asked on this run yet' }) };
      });
      const seenSpots = evs.filter((e) => e.ch === c.id && e.point && e.point.startsWith('spot.')).map((e) => (c.spots || []).find((sp) => sp.id === e.point.slice(5))).filter(Boolean).map((sp) => ({ label: sp.label || '', line: sp.line || '' }));
      return { id: c.id, n: i + 1, title, state: here ? (here.finished ? 'finished' : 'in progress') : 'not started', points, ...(seenSpots.length ? { noticed: seenSpots } : {}) };
    });
  }
  // A nudge counts as answered by the agent's line, advice or point only once the agent has been told of it.
  const answered = (rec) => (rec.nudge ? (rec.nudge.told ? { ...rec.nudge, answered: true } : rec.nudge) : null);
  // Is the agent being sent each change as it happens (a stream open, or a webhook)? Then a nudge is told the moment it is made.
  const pushed = (id, rec) => !!((streams.get(id) || { size: 0 }).size || (rec.hook && post));
  // A point or advice carries the screen it is meant for ("screen"); with none, it is taken to be about the screen the
  // agent was last told of. If the person has moved on from that screen, it is refused, and nothing lands on the wrong one.
  function movedOn(id, body, screen) {
    const given = body && body.screen !== undefined && body.screen !== '' ? String(body.screen) : '';
    if (given && !SCREEN_ID.test(given)) return res(400, { error: 'a screen ID looks like 1·2·4 (send the "screen" of the observation this is about)' });
    const meant = given || agentSaw.get(id) || '';
    return meant && meant !== screen ? res(409, { error: `not on screen: the person has moved on from ${meant}`, meant, screen }) : null;
  }
  // Advice for a screen the person has left (0.0.27): kept as a line in the agent's window, "about 5·1·4: would pick
  // “Under your breath” (why)", and never as advice on the choice now up. It changes nothing in the run.
  function optionWords(meant, optId) {
    const n = Number(String(meant).split('·')[0]); const order = [contents.chapters[n - 1], ...contents.chapters].filter(Boolean);
    for (const c of order) { const g = maps && maps[c.id]; for (const p of (g && g.points) || []) { const hit = (p.options || []).find((x) => x.id === optId); if (hit) return hit.text; } }
    return optId;
  }
  async function lateAdvice(id, rec, seat, a, body, off) {
    const why = clean(body.why, MAX_WHY), meant = off.meant, screen = off.screen;
    const words = a.type === 'choose' ? `would pick “${optionWords(meant, String(a.id || ''))}”` : a.type === 'wait' ? 'would let the time run out' : 'would play it';
    const text = sayText(`${words}${why ? `: ${why}` : ''}`) || words;
    const say = { n: (rec.sayN || 0) + 1, from: 'agent', by: seat.agent, text, screen: meant, late: true, on: screen, advice: true, at: clock() };
    const next = await write(id, rec, { says: [...(rec.says || []), say].slice(-MAX_SAYS), sayN: say.n, ...logged(rec, { k: 'advice', by: seat.agent, text, why, screen: meant }) }, { from: 'agent', what: 'said' });
    return res(200, { late: true, meant, screen, say, note: `the person has moved on to ${screen}: your advice is shown to them as about ${meant}, and changes nothing now`, at: String(next.rev) });
  }
  // What a move adds to the trail: what was chosen or touched, then the screen it led to.
  function trailOf(game, r, texts, screenBefore, o) {
    const out = [];
    for (const p of picksOf(game, r.events, texts)) out.push(p.point ? { k: 'chose', screen: screenBefore, point: p.point, id: p.id, text: p.label, by: p.by } : { k: 'touched', screen: screenBefore, text: p.text.replace(/^touched /, ''), by: p.by });
    if (o.type === 'line' || o.type === 'end') { if (!out.length || screenOf(game, o) !== screenBefore) out.push({ k: 'screen', screen: screenOf(game, o), type: o.type }); }
    else if (o.type === 'choice' && !out.length) out.push({ k: 'choice', screen: screenOf(game, o), ask: o.ask || '' });
    return out;
  }

  // ── One request, taken in its turn ──
  async function now({ method = 'GET', path = '', headers = {}, body = {}, query = {} }) {
    const p = String(path).replace(/\/+$/, ''); let m;

    // ── Hand a run over (the person's browser): re-played exactly before it is accepted ──
    if (method === 'POST' && p === '/agent/v1/runs') {
      if (JSON.stringify(body || {}).length > maxBytes) return res(413, { error: `a run is at most ${maxBytes} bytes` });
      const run = body && body.run; const id = run && run.run;
      let game; try { game = createGame({ contents, config, run, cursor: body.cursor || null, clock, strict: true, strictBy: !body.dev }); } catch (e) { return res(400, { error: `the run does not re-play: ${String(e.message).slice(0, 160)}` }); }
      if (game.seat()) return res(409, { error: 'this run still has an agent seated: take the seat back first' });
      const prior = await held.getRun(id);
      if (prior) {   // handed over before, with no agent seated now: its own key hands it over again, and the copy is replaced
        const k = headers['x-player-key'] || '';
        if (!k || (await hashSecret(k, subtle)) !== prior.playerKeyHash) return res(409, { error: 'this run is already held: use its key' });
        if (prior.seat) return res(409, { error: 'an agent is seated in this run: take the seat back first' });
        const dev = !!(prior.dev || body.dev);
        await held.putRun(id, { ...prior, run: game.run(), cursor: game.cursor(), agentKeyHash: '', obsAt: clock(), seat: null, v: (prior.v || 0) + 1, rev: (prior.rev || 0) + 1, updated: clock(), suggestion: null, point: null, clock: null, hook: '', dev, ...(dev && !prior.log ? { log: [], notes: [], logv: 2 } : {}) });
        if (cache && cache.id === id) cache = null;
        return res(200, { run: id, key: k });
      }
      const key = newKey(random);
      const rec = { run: game.run(), cursor: game.cursor(), playerKeyHash: await hashSecret(key, subtle), agentKeyHash: '', obsAt: clock(), seat: null, v: 1, rev: 1, created: clock(), updated: clock(), suggestion: null, says: [], ...(body.dev ? { dev: true, log: [], notes: [], logv: 2 } : {}) };
      if (held.createRun ? !(await held.createRun(id, rec)) : (await held.getRun(id))) return res(409, { error: 'this run is already held: use its key' });
      if (!held.createRun) await held.putRun(id, rec);
      return res(201, { run: id, key });
    }
    if (method === 'POST' && (m = p.match(/^\/agent\/v1\/runs\/([A-Za-z0-9_]{1,48})\/offer$/))) {
      const { err } = await holder(m[1], headers, 'player'); if (err) return err;
      let seat; try { seat = checkSeat(config, { ...(body.seat || {}), agent: 'pending' }); } catch (e) { return res(400, { error: e.message }); }
      const code = newPairCode(random);
      await held.putOffer(await hashSecret(normalCode(code), subtle), { run: m[1], seat, expires: clock() + CODE_TTL_MS });
      await killLink(m[1]);   // a new code ends any connector link (one seat at a time)
      return res(201, { code, expires: clock() + CODE_TTL_MS });
    }
    // A connector link for a chat app: { seat, agent } (the name it will sit as: claude, chatgpt, claude-code…). The
    // token is shown once, here; the door keeps its hash. A new link ends the last one.
    if (method === 'POST' && (m = p.match(/^\/agent\/v1\/runs\/([A-Za-z0-9_]{1,48})\/connector$/))) {
      const { rec, err } = await holder(m[1], headers, 'player'); if (err) return err;
      const agent = agentName(body.agent || 'chat'); if (!agent) return res(400, { error: AGENT_NAME_RULE });
      let seat; try { seat = checkSeat(config, { ...(body.seat || {}), agent }); } catch (e) { return res(400, { error: e.message }); }
      await killLink(m[1]);
      const token = newConnectorToken(random), hash = await connectorHash(token, subtle), expires = clock() + CONNECTOR_TTL_MS;
      await held.putOffer(hash, { run: m[1], seat, expires, connector: true });
      const cur = await held.getRun(m[1]);
      await held.putRun(m[1], { ...cur, connector: { hash, seat, agent, made: clock(), expires } });
      return res(201, { token, path: `/agent/mcp/c/${token}`, agent, expires, note: 'Shown once. Anyone with this link can sit as your agent until it ends: when the agent leaves, you take the seat back, you make a new code or link, or in seven days.' });
    }
    if (!(m = p.match(/^\/agent\/v1\/runs\/([A-Za-z0-9_]{1,48})\/(observe|act|unpair|leave|suggest|follow|log|notes|say|point|clock|rewind|stream|nudge|wait|map|where)$/))) return res(404, { error: 'no such route: start at /agent/' });
    const [, id, what] = m;

    // ── The shared play log (a dev-sandbox run only). Writing it never moves the run: no version, no pace ──
    if (what === 'log' || what === 'notes') {
      const { rec, who, err } = await either(id, headers); if (err) return err;
      if (who === 'agent') sawAgent(id);
      if (what === 'log' && method === 'POST') {   // the person's screen says which screen it is on (any held run: observe reports it)
        if (who !== 'player') return res(403, { error: 'the person\'s screen writes the log' });
        const screen = String(body.screen || ''); if (!SCREEN_ID.test(screen)) return res(400, { error: 'a screen ID looks like 1·2·4' });
        const log = (rec.log || []).slice(-MAX_LOG + 1); const last = log[log.length - 1];
        if (rec.dev && (!last || last.k || last.screen !== screen || last.n !== rec.run.events.length)) log.push({ screen, n: rec.run.events.length, at: clock() });
        await held.putRun(id, { ...rec, personAt: screen, ...(rec.dev ? { log } : {}) }); return res(200, { ok: true, screens: log.filter((x) => !x.k).length });
      }
      if (!rec.dev) return res(404, { error: 'the play log is kept for a run handed over from the dev sandbox only' });
      if (what === 'notes' && method === 'POST') {
        const screen = String(body.screen || ''); if (!SCREEN_ID.test(screen)) return res(400, { error: 'a note names its screen: { "screen": "1·2·4", "text": "…" }' });
        const text = clean(body.text, MAX_NOTE); if (!text) return res(400, { error: 'a note needs text' });
        const note = { screen, text, by: who === 'agent' ? (rec.seat && rec.seat.agent) || 'agent' : 'you', at: clock() };
        await held.putRun(id, { ...rec, notes: [...(rec.notes || []), note].slice(-MAX_NOTES), ...logged(rec, { k: 'note', screen, by: note.by, text }) }); return res(201, { note });
      }
      if (what === 'log' && method === 'GET') return res(200, { run: id, ...logLines(rec), total: rec.run.events.length, kept: '7 days from the last move' });
      return res(405, { error: what === 'log' ? 'GET or POST' : 'POST' });
    }
    if (what === 'map') {   // the choice map, in words: for the agent to talk the roads through with the person (and for the person's own tools)
      if (method !== 'GET') return res(405, { error: 'GET' });
      const { rec, who, err } = await either(id, headers); if (err) return err;
      if (who === 'agent') sawAgent(id);
      return res(200, { run: id, chapters: mapOut(rec), note: 'What the person\'s own choice map shows: the questions asked, the option taken and by whom, and the roads not taken. Never a hidden value. A locked chapter has not been reached.' });
    }
    if (what === 'where') {   // the person opened the choice map (or came back from it): the agent is told, and nothing else changes
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      // Narration: the voice on the person's screen. Kept for observe (person.narration) and nothing else: no
      // change is logged and no waiting request is answered for it, so nothing ever waits on the voice.
      if (typeof body.narration === 'string' && body.at === undefined) {
        const n = ['playing', 'quiet', 'off'].includes(body.narration) ? body.narration : 'off';
        if ((rec.narration || 'off') !== n) await held.putRun(id, { ...rec, narration: n });
        return res(200, { ok: true, narration: n });
      }
      const at = body.at === 'map' ? 'map' : 'story'; if ((rec.looking || 'story') === at) return res(200, { ok: true, at });
      const g0 = gameOf(id, rec); const screen = screenOf(g0, g0.observe());
      const next = await write(id, rec, { looking: at }, rec.seat ? { from: 'person', what: at === 'map' ? 'map' : 'back from the map', trail: { k: at === 'map' ? 'map' : 'story', screen } } : null);
      return res(200, { ok: true, at, rev: next.rev });
    }
    if (what === 'unpair') {
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      const out = await endSeat(id, rec, 'person'); if (out.err) return out.err;
      return res(200, { seat: null });
    }
    if (what === 'leave') {   // the agent gets up: its seat and its key end here (the person's screen says so)
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'agent'); if (err) return err;
      const out = await endSeat(id, rec, 'left'); if (out.err) return out.err;
      return res(200, { seat: null, ended: 'left', note: 'You have left the seat; your key has ended. To sit again, ask the person for a new code.' });
    }
    if (what === 'follow') {   // the person's screen asks what the held run has done
      if (method !== 'GET') return res(405, { error: 'GET' });
      let { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      if (rec.agentKeyHash && rec.seat) { const q = silentMs(id, rec); if (q !== null && q > LIVE.quietMs) { const out = await endSeat(id, rec, 'quiet'); if (out.next) rec = out.next; } }   // quiet too long: let go
      return res(200, followBody(id, rec, Math.max(0, Number(query.after) || 0)));
    }
    if (what === 'rewind') {   // the person went back (dev Back, a screen picked from the Journal, a chapter restarted): the held run goes with them
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      if (!rec.seat) return res(409, { error: 'no agent is seated: hand the run over again instead (POST /agent/v1/runs)' });
      if (JSON.stringify(body || {}).length > maxBytes) return res(413, { error: `a run is at most ${maxBytes} bytes` });
      const run = body && body.run; if (!run || run.run !== id || !Array.isArray(run.events)) return res(400, { error: 'the same run, cut back, is needed' });
      // Nothing an agent did may be made up: every move of theirs in the run sent must be one the held run has.
      const mine = new Map(rec.run.events.map((e) => [e.seq, JSON.stringify(e)]));
      if (run.events.some((e) => String(e.by || '').startsWith('agent:') && mine.get(e.seq) !== JSON.stringify(e))) return res(409, { error: 'that run holds a move by the agent that the held run does not' });
      let game; try { game = createGame({ contents, config: { ...config, pace: paceFor(rec.seat) }, run, cursor: body.cursor || null, clock, strict: true, strictBy: !rec.dev }); } catch (e) { return res(400, { error: `the run does not re-play: ${String(e.message).slice(0, 160)}` }); }
      if (JSON.stringify(seatFields(game.seat())) !== JSON.stringify(seatFields(rec.seat))) return res(409, { error: 'the run sent does not have this seat in it' });
      cache = { id, v: -1, mode: rec.seat.mode, game };
      const next = await save(id, rec, game, { suggestion: null, point: null, clock: null, last: null, ...logged(rec, { k: 'back' }) }, { from: 'person', what: 'back', trail: { k: 'back', screen: screenOf(game, game.observe()) } });
      return res(200, { ok: true, total: next.run.events.length, cursor: next.cursor, rev: next.rev });
    }
    if (what === 'clock') {   // the person's countdown: how long is left on it, so the agent can be told
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      const ms = Math.max(0, Math.min(15 * 60000, Number(body.ms) || 0));
      const next = await write(id, rec, { clock: ms ? { ends: clock() + ms, n: rec.run.events.length, ch: (rec.cursor || {}).ch } : null }, { from: 'person', what: 'clock', quiet: true });
      return res(200, { ok: true, rev: next.rev });
    }
    if (what === 'wait') {   // "Wait for my agent" on the person's screen: a choice is held much longer for advice. Told to the agent; wakes nobody
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      await held.putRun(id, { ...rec, waits: !!body.on }); return res(200, { ok: true, waits: !!body.on });
    }
    if (what === 'nudge') {   // "Hey, what do you think?": the person is ready, and the agent is woken to weigh in on this screen now
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      if (!rec.seat) return res(409, { error: 'no agent is seated' });
      const t = clock(); if (rec.nudge && t - rec.nudge.at < LIVE.nudgeGapMs) return res(429, { error: 'just nudged', retryInMs: LIVE.nudgeGapMs - (t - rec.nudge.at) });
      const game = gameOf(id, rec); const screen = screenOf(game, game.observe());
      // A question typed on this screen and not answered yet keeps its words under the new nudge. told: the agent has
      // had it in an answer (or its stream or webhook was sent it); only then can a line of its count as the answer.
      const open = rec.nudge && !rec.nudge.answered && rec.nudge.screen === screen && rec.nudge.text ? { text: rec.nudge.text } : {};
      const next = await write(id, rec, { nudge: { n: ((rec.nudge || {}).n || 0) + 1, screen, at: t, ...open, told: pushed(id, rec) }, ...logged(rec, { k: 'nudge', screen }) }, { from: 'person', what: 'nudge', trail: { k: 'nudge', screen } });
      return res(200, { ok: true, nudge: { n: next.nudge.n, screen }, live: live(id), rev: next.rev });
    }
    if (what === 'say') {   // a line in the agent's window: the agent's, or the person's answer
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, who, err } = await either(id, headers); if (err) return err;
      if (who === 'agent') sawAgent(id);
      if (!rec.seat) return res(409, { error: 'no agent is seated' });
      const text = sayText(body.text); if (!text) return res(400, { error: 'say needs text: { "text": "…" } (plain, up to 280 characters)' });
      const t = clock(), mineSays = (rec.says || []).filter((x) => x.from === who), lastSay = mineSays[mineSays.length - 1];
      if (lastSay && t - lastSay.at < LIVE.sayGapMs) return res(429, { error: 'too soon after your last line', retryInMs: LIVE.sayGapMs - (t - lastSay.at) });
      const minute = mineSays.filter((x) => t - x.at < 60000);
      if (minute.length >= LIVE.sayPerMin) return res(429, { error: `at most ${LIVE.sayPerMin} lines a minute`, retryInMs: 60000 - (t - minute[0].at) });
      const game = gameOf(id, rec); const screen = screenOf(game, game.observe());
      // Late answers keep their place (0.0.27): an agent's line about a screen the person has left (its "screen", or
      // with none the screen it was last told of) is kept and shown as "about 5·1·4: …", not as if it were about this one.
      let about = screen;
      if (who === 'agent') {
        const given = body.screen !== undefined && body.screen !== '' ? String(body.screen) : '';
        if (given && !SCREEN_ID.test(given)) return res(400, { error: 'a screen ID looks like 1·2·4 (send the "screen" of the observation this is about)' });
        about = given || agentSaw.get(id) || screen;
      }
      const late = who === 'agent' && !!about && !!screen && about !== screen;
      const say = { n: (rec.sayN || 0) + 1, from: who, by: who === 'agent' ? rec.seat.agent : 'you', text, screen: about, ...(late ? { late: true, on: screen } : {}), at: t };
      // A line from the person asks for an answer. A line from the agent is one, once it has been told of the question
      // (a line it sent before it saw the nudge is not an answer to it: a joint play, 2026-11-16: two nudges were lost that
      // way), and a late line about another screen is not an answer to a nudge on this one.
      const nudge = who === 'agent' ? (late && rec.nudge && rec.nudge.screen !== about ? rec.nudge : answered(rec)) : { n: ((rec.nudge || {}).n || 0) + 1, screen, at: t, text, told: pushed(id, rec) };
      const next = await write(id, rec, { says: [...(rec.says || []), say].slice(-MAX_SAYS), sayN: say.n, nudge, ...logged(rec, { k: 'say', by: say.by, text, screen: about }) }, { from: who === 'agent' ? 'agent' : 'person', what: 'said', ...(who === 'agent' ? {} : { trail: { k: 'asked', screen, text } }) });
      return res(201, { say, at: String(next.rev), ...(late ? { late: true, note: `the person has moved on to ${screen}: your line is shown to them as about ${about}` } : {}) });
    }
    if (what === 'suggest') {
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, who, err } = await either(id, headers); if (err) return err;
      if (who === 'agent') sawAgent(id);
      const game = gameOf(id, rec); const seat = game.seat();
      if (!seat || seat.mode !== 'together') return res(409, { error: 'advice is for the together seat' });
      const a = body.action || {}; if (!['choose', 'wait', 'play'].includes(a.type)) return res(400, { error: 'advice is one of the moves on offer: { type: "choose", id }, { type: "wait" } or { type: "play", input }' });
      const o = game.observe(); const offered = game.actions().filter((x) => x.type === 'choose' || x.type === 'wait' || x.type === 'play');
      if (who === 'agent') { const off = movedOn(id, body, screenOf(game, o)); if (off) return off.status === 409 ? lateAdvice(id, rec, seat, a, body, off.body) : off; }
      if (o.type !== 'choice') return res(409, { error: 'not on screen: there is no choice or game up now', screen: screenOf(game, o) });
      const hit = offered.find((x) => sameMove(x, a)) || (a.type === 'choose' ? null : offered.find((x) => x.type === a.type && offered.filter((y) => y.type === a.type).length === 1));
      if (!hit) return res(409, { error: 'not on screen: that move is not on offer now', screen: screenOf(game, o), actions: offered.map((x) => actOut(game, o, x)) });
      const move = { type: hit.type, ...(hit.id ? { id: hit.id } : {}), ...(hit.input ? { input: hit.input } : {}) };
      const suggestion = { from: who, action: move, label: labelOf(game, o, hit), why: clean(body.why, MAX_WHY), at: rec.run.events.length, by: who === 'agent' ? seat.agent : 'you' };
      const next = await write(id, rec, { suggestion, ...(who === 'agent' && rec.nudge ? { nudge: answered(rec) } : {}), ...(who === 'agent' ? logged(rec, { k: 'advice', by: seat.agent, text: suggestion.label, why: suggestion.why }) : {}) }, { from: who === 'agent' ? 'agent' : 'person', what: 'advice' });   // changes nothing in the run
      return res(200, { suggestion, at: String(next.rev) });
    }
    if (what === 'act' && headers['x-player-key']) {   // the person's own move, in a run an agent sits in
      if (method !== 'POST') return res(405, { error: 'POST' });
      const { rec, err } = await holder(id, headers, 'player'); if (err) return err;
      const game = gameOf(id, rec); const by = body.by === 'timer' ? 'timer' : 'human';
      // then: where the person's screen stands after this move. The held run must stand there too; if it does not,
      // the screen is told (inStep: false) and re-plays the held run, so observe always matches the person's screen.
      const inStep = (total, c) => { const t = body.then; return !t || (t.total === total && c && t.ch === c.ch && t.beats === c.beats); };
      // Out of step only by seat events the person's screen has not had yet (the agent sat down or left as the person
      // moved: 2026-11-18, an agent left at 1·end as Continue was pressed, and Chapter 2's words started over when the
      // screen re-played): the story is the same, so the screen is sent those seat events to keep, not told to re-play.
      const seatsOnly = (run, total, c) => { const t = body.then; if (!t || !c || t.ch !== c.ch || t.beats !== c.beats || total <= t.total) return null; const extra = run.events.filter((e) => e.type === 'seat').slice(-(total - t.total)); return extra.length === total - t.total && run.events.slice(t.total - 1).filter((e) => e.type !== 'seat').length <= 1 ? extra : null; };
      const stepOut = (run, total, c) => { if (inStep(total, c)) return { inStep: true }; const extra = seatsOnly(run, total, c); return extra ? { inStep: true, seats: extra } : { inStep: false }; };
      // The screen catching up to a choice the held run already stands on (its passage, then the choice) is not a move.
      if ((body.action || {}).type === 'advance' && game.observe().type === 'choice') return res(200, { ok: true, noop: true, total: rec.run.events.length, cursor: rec.cursor, ...stepOut(rec.run, rec.run.events.length, rec.cursor) });
      const before = game.observe(), texts = visibleTexts(game), screenBefore = screenOf(game, before);
      let r; try { r = game.act(body.action || {}, { by }); } catch (e) { cache = null; return res(400, { error: e.message }); }
      if (!r.ok) return res(409, { ok: false, reason: r.reason, total: rec.run.events.length, cursor: rec.cursor });
      const o = game.observe(); const kind = (body.action || {}).type; const what2 = kind === 'advance' ? (o.type === 'choice' ? 'choice' : 'screen') : kind === 'handoff' ? 'handoff' : 'acted';
      if (kind === 'handoff') {   // "Let <agent> roll": the agent may take this one choice; its waiting request is answered with may: "act"
        const next = await save(id, rec, game, { ...logged(rec, { k: 'handoff', text: `${before.point || 'this one'}, to ${rec.seat.agent}` }) }, { from: 'person', what: 'handoff', trail: { k: 'handoff', screen: screenBefore, point: before.point || '' } });
        return res(200, { ok: true, total: next.run.events.length, cursor: next.cursor, ...stepOut(next.run, next.run.events.length, next.cursor) });
      }
      const next = await save(id, rec, game, { suggestion: null, clock: null, ...afterMove(rec, game, r, texts, screenBefore) }, { from: 'person', what: what2, trail: trailOf(game, r, texts, screenBefore, o) });
      return res(200, { ok: true, total: next.run.events.length, cursor: next.cursor, ...stepOut(next.run, next.run.events.length, next.cursor) });
    }
    const { rec, err } = await holder(id, headers, 'agent'); if (err) return err;
    sawAgent(id);
    const game = gameOf(id, rec); const seat = game.seat(); const by = seat ? `agent:${seat.agent}` : '';
    if (!seat) return res(409, { error: 'the player has taken the seat back' });
    if (what === 'observe') {
      if (method !== 'GET') return res(405, { error: 'GET' });
      const v = view(id, game, rec, by, String(query.after || ''));
      // untold: a nudge the agent has not had in an answer yet. The door marks it told when this answer goes out.
      return res(200, { ...v, ...(rec.nudge && !rec.nudge.answered && !rec.nudge.told ? { untold: rec.nudge.n } : {}) });
    }
    if (what === 'stream') { if (method !== 'GET') return res(405, { error: 'GET' }); const o = game.observe(); return res(200, { stream: true, first: { run: id, screen: screenOf(game, o), type: o.type === 'gap' ? 'between' : o.type, change: 'open', at: String(rec.rev || 0) } }); }
    if (method !== 'POST') return res(405, { error: 'POST' });
    if (what === 'point') {   // co-op: one thing on the person's picture pulses, once a screen
      if (!suggestOnly(seat)) return res(409, { error: 'pointing is for co-op (the person decides): in your own seat, touch it yourself' });
      const o = game.observe(), screen = screenOf(game, o), spot = spotIn(game, String(body.spot || ''));
      const off = movedOn(id, body, screen); if (off) return off;
      if (o.type !== 'line' || !spot) return res(409, { error: 'not on screen: nothing with that name to point at now', screen, spots: (o.spots || []).map((x) => spotName(game, x.id)) });
      const key = pointKey(rec, screen);
      if (rec.point && rec.point.key === key) return res(429, { error: 'one point a screen', screen });
      const next = await write(id, rec, { point: { spot, key, by: seat.agent, at: clock() }, ...(rec.nudge ? { nudge: answered(rec) } : {}), ...logged(rec, { k: 'point', by: seat.agent, text: (game.spot(spot) || {}).label || spotName(game, spot) }) }, { from: 'agent', what: 'pointed' });
      return res(200, { point: { spot: spotName(game, spot), screen }, at: String(next.rev) });
    }
    if (what !== 'act') return res(404, { error: 'no such route: start at /agent/' });
    const a0 = body.action || {}; const before = game.observe(), texts = visibleTexts(game), screenBefore = screenOf(game, before);
    const a = a0.type === 'touch' ? { ...a0, id: spotIn(game, String(a0.id || '')) || a0.id } : a0;
    let r; try { r = game.act(a, { by }); } catch (e) { cache = null; return res(400, { error: e.message }); }
    if (!r.ok) return res(r.retryInMs ? 429 : 409, { ok: false, reason: r.reason, retryInMs: r.retryInMs || 0, beat: view(id, game, rec, by).observation });
    const said = a.type === 'touch' ? (game.spot(a.id) || {}).line || '' : '';
    const next = await save(id, rec, game, { suggestion: null, clock: null, ...afterMove(rec, game, r, texts, screenBefore) }, { from: 'agent', what: 'acted', trail: trailOf(game, r, texts, screenBefore, game.observe()) });
    const v = view(id, game, next, by); agentSaw.set(id, v.observation.screen);
    return res(200, { ok: true, beat: v.observation, actions: v.actions, ...(said ? { said } : {}), at: v.at });
  }

  // End a run's connector link, if it has one: the index entry goes and the run forgets it.
  async function killLink(id) {
    const rec = await held.getRun(id); if (!rec || !rec.connector) return;
    if (held.takeOffer) await held.takeOffer(rec.connector.hash);
    await held.putRun(id, { ...rec, connector: null });
  }
  // POST /agent/v1/connect { token }: the link's seat. The first call sits the agent down (through a one-minute code made
  // here) and keeps the key sealed with the token; every call after gets the same sealed key back. Calls for one link
  // are taken one at a time, so two first calls cannot both sit down.
  const connecting = new Map();
  function connect(body) {
    const token = String((body && body.token) || '');
    if (!CONNECTOR_TOKEN.test(token)) return Promise.resolve(res(400, { error: 'a connector link token is needed' }));
    const job = (async () => {
      const hash = await connectorHash(token, subtle);
      const prev = connecting.get(hash) || Promise.resolve(); let done; const mine = new Promise((r) => { done = r; }); connecting.set(hash, prev.then(() => mine));
      await prev;
      try {
        const gone = res(404, { error: 'this link has ended (the agent left, the seat was taken back, a new code or link was made, or it ran out): ask the person for a new one', ended: 'link' });
        const idx = held.getOffer ? await held.getOffer(hash) : null;
        if (!idx || !idx.connector || idx.expires < clock()) return gone;
        const rec = await held.getRun(idx.run); if (!rec || !rec.connector || rec.connector.hash !== hash) return gone;
        if (rec.connector.box) return res(200, { run: idx.run, box: rec.connector.box, seat: rec.seat, agent: rec.connector.agent });
        const code = newPairCode(random);
        await held.putOffer(await hashSecret(normalCode(code), subtle), { run: idx.run, seat: rec.connector.seat, expires: clock() + 60000 });
        const pr = await pairWith({ code, agent: rec.connector.agent, kind: 'chat' }, true);
        if (pr.status !== 200) return pr;
        const box = await sealWithToken(token, pr.body.key, subtle);
        await lock(idx.run, async () => { const r2 = await held.getRun(idx.run); if (r2 && r2.connector && r2.connector.hash === hash) await held.putRun(idx.run, { ...r2, connector: { ...r2.connector, box, used: clock() } }); });
        return res(200, { run: idx.run, box, seat: pr.body.seat, agent: rec.connector.agent, first: true });
      } finally { done(); if (connecting.get(hash) === mine) connecting.delete(hash); }
    })();
    return job;
  }

  // Pair with a code (POST /agent/v1/pair), or through a connector link (connect(), which makes a one-minute code of its
  // own and pairs with it: viaConnector). A pair while another agent sits takes the seat over; done with a code, it
  // also ends any connector link (a new code kills a link), done through the link it keeps it.
  async function pairWith(body, viaConnector) {
      if (!isPairCode(body.code)) return res(400, { error: 'a pairing code looks like ABC-234' });
      // Everything that can be wrong with the request is said before the code is touched: a pair that is refused never
      // uses the code up (a joint play, 2026-11-16: a name with a capital was refused, and the code was gone with it).
      const still = { code: 'not used: send it again' };
      const agent = agentName(body.agent);
      if (!agent) return res(400, { error: AGENT_NAME_RULE, ...still });
      if (body.webhook !== undefined && body.webhook !== '' && !allowHook(body.webhook)) return res(400, { error: 'a webhook is an https address with a host name, up to 300 characters', ...still });
      // kind: "chat" (you only run when your person writes to you), "live" (you hold a wait, a stream or a webhook), or
      // left out (the door works it out: never a held wait, and no webhook, is taken to be a chat agent).
      const kind = body.kind === undefined || body.kind === '' ? '' : String(body.kind);
      if (kind && !['chat', 'live'].includes(kind)) return res(400, { error: 'kind is "chat" (you only run when your person writes to you) or "live" (you hold a wait, a stream or a webhook), or leave it out', ...still });
      const hash = await hashSecret(normalCode(body.code), subtle);
      const offer = held.getOffer ? await held.getOffer(hash) : await held.takeOffer(hash);   // a store with no look takes it, and it is put back if the pair is refused
      const putBack = async () => { if (!held.getOffer && offer) await held.putOffer(hash, offer); };
      if (!offer || offer.expires < clock()) return res(404, { error: 'no such code, or it has expired' });
      return lock(offer.run, async () => {
        const rec = await held.getRun(offer.run); if (!rec) { await putBack(); return res(404, { error: 'the run is gone' }); }
        let seat; try { seat = checkSeat(config, { ...offer.seat, agent }); } catch (e) { await putBack(); return res(400, { error: e.message, ...still }); }
        if (held.getOffer) { const taken = await held.takeOffer(hash); if (!taken || taken.expires < clock()) return res(404, { error: 'no such code, or it has expired' }); }   // used here, once
        const game = gameOf(offer.run, rec);
        // (the same agent pairing again, on a new code, for the seat it already has: the seat stands as it is, and only the key changes)
        const cur = game.seat(), same = !!rec.agentKeyHash && !!cur && cur.agent === seat.agent && cur.mode === seat.mode && (cur.lead || '') === (seat.lead || '');
        const r = same ? { ok: true } : (() => { try { return game.act({ type: 'seat', seat }, { by: 'human' }); } catch (e) { return { ok: false, reason: e.message }; } })();
        if (!r.ok) { cache = null; await held.putOffer(hash, offer); return res(400, { error: r.reason, ...still }); }
        const key = newKey(random);
        agentSeen.set(offer.run, real()); agentSaw.delete(offer.run); agentHow.set(offer.run, 'turn'); agentWaited.delete(offer.run);
        // (a pair while an agent is seated takes the seat over: the person asked for a new code. The old key and its stream end here.)
        const again = !!rec.agentKeyHash;
        if (!viaConnector && rec.connector) { if (held.takeOffer) await held.takeOffer(rec.connector.hash); rec.connector = null; }   // a code used: any link ends
        if (again) for (const sfn of [...(streams.get(offer.run) || [])]) sfn({ run: offer.run, change: 'seat', seat: null, note: 'a new code was used: this key has ended' }, true);
        const next = await save(offer.run, rec, game, { agentKeyHash: await hashSecret(key, subtle), agentHeard: clock(), agentHow: 'turn', agentWaited: false, agentKind: kind, ended: again ? { why: 'code', at: clock(), agent: (cur && cur.agent) || seat.agent } : null, suggestion: null, point: null, clock: null, nudge: null, hook: body.webhook ? String(body.webhook) : '', ...(again ? logged(rec, { k: 'note', screen: '', by: 'you', text: `a new code: ${seat.agent} paired again` }) : {}) }, { from: 'agent', what: 'seat' });
        return res(200, { run: offer.run, key, seat: game.seat(), start: '/agent/', observe: `/agent/v1/runs/${offer.run}/observe?wait=1`, map: `/agent/v1/runs/${offer.run}/map`, keep: 'Keep this key somewhere that outlives a page (not only in a page\'s memory). If you lose it, ask the person for a new code: their window has the button.', at: String(next.rev), ...(body.webhook ? { webhook: 'on' } : {}), ...(kind ? { kind } : {}) });
      });
  }

  // ── The door: routes a request to its run's turn; a waiting request waits outside it ──
  let stopped = false;
  async function handle(req = {}) {
    if (!on()) return res(404, { error: 'outside agents are switched off for this story' });
    const { method = 'GET', path = '', body = {}, query = {} } = req;
    const p = String(path).replace(/\/+$/, ''); let m;
    if (method === 'POST' && p === '/agent/v1/runs') {
      const id = body && body.run && body.run.run;
      if (!id || !RUN_ID.test(id)) return res(400, { error: 'a run with an id is needed' });
      return lock(id, () => now(req));
    }
    if (method === 'POST' && p === '/agent/v1/pair') return pairWith(body, false);
    if (method === 'POST' && p === '/agent/v1/connect') return connect(body);
    if (!(m = p.match(/^\/agent\/v1\/runs\/([A-Za-z0-9_]{1,48})\/[a-z]+$/))) return res(404, { error: 'no such route: start at /agent/' });
    const id = m[1], what = p.slice(p.lastIndexOf('/') + 1);
    const waiting = method === 'GET' && (query.wait === '1' || query.wait === 'true') && (what === 'observe' || what === 'follow');
    if (what === 'stream' && method === 'GET') {
      const out = await lock(id, () => now(req)); if (out.status !== 200) return out;
      // A stream: the caller (the Worker, the local server) hands in send(event) and is given stop(). One event for
      // each change the person or the story makes; it ends by itself after LIVE.streamMs, and the agent opens another.
      return { status: 200, stream: (send, end) => {
        const set = streams.get(id) || new Set(); streams.set(id, set); agentWaits.set(id, (agentWaits.get(id) || 0) + 1);
        let done = false; const fn = (ev, last) => { if (done) return; send(ev); if (last) stop(); };
        const stop = () => { if (done) return; done = true; set.delete(fn); if (!set.size) streams.delete(id); agentWaits.set(id, Math.max(0, (agentWaits.get(id) || 1) - 1)); agentSeen.set(id, real()); settle(id); clearTimeout(t); if (end) end(); };
        const t = setTimeout(stop, LIVE.streamMs); if (t && t.unref) t.unref();
        set.add(fn); send(out.body.first); wake(id); noteHow(id, 'wait').catch(() => {}); return stop;
      } };
    }
    // An answer that carries a nudge the agent had not been told of marks it told as it goes out (and only then).
    const deliver = async (out) => {
      if (!out || out.status !== 200 || what !== 'observe') return out;
      if (out.body.observation) agentSaw.set(id, out.body.observation.screen);
      // (when the agent was last heard is kept with the run too, at most every half minute, so it outlives this object)
      await lock(id, async () => { const rec = await held.getRun(id); if (rec && clock() - (rec.agentHeard || 0) > 30000) await held.putRun(id, { ...rec, agentHeard: clock() }); });
      const n = out.body.untold; if (n === undefined) return out;
      const { untold, ...body } = out.body;
      await lock(id, async () => { const rec = await held.getRun(id); if (rec && rec.nudge && rec.nudge.n === n && !rec.nudge.told) await held.putRun(id, { ...rec, nudge: { ...rec.nudge, told: true } }); });
      return { ...out, body };
    };
    const byAgent = !!(req.headers && req.headers['x-agent-key']) && !(req.headers && req.headers['x-player-key']);
    if (!waiting) { const out = await deliver(await lock(id, () => now(req))); if (byAgent && out && out.status >= 200 && out.status < 300) await noteHow(id, 'turn'); return out; }
    // Held open: answered the moment anything changes, or when the hold runs out (changed: false).
    const until = real() + Math.max(100, Math.min(holdMs, Number(query.hold) > 0 ? Number(query.hold) * 1000 : holdMs));
    // (the agent's after is an "at" or a screen ID; the person's screen sends after = how many events it has, for the
    // body, and rev = the change it last saw, which is what its wait is measured against)
    const agent = what === 'observe'; const after = String(agent ? (query.after || '') : (query.rev || query.after || ''));
    let base = null;
    // (an agent that starts to listen is news to the person's screen: its "last heard" line turns back into what the seat is)
    if (agent) { const was = agentWaits.get(id) || 0; agentWaits.set(id, was + 1); if (!was) wake(id); }
    try {
      for (;;) {
        const out = await lock(id, () => now(req)); if (out.status !== 200) return out;
        if (base === null && agent && byAgent) await noteHow(id, 'wait');
        const stamp = agent ? out.body.at : `${out.body.rev}:${out.body.agent.live ? 1 : 0}:${out.body.agent.waiting ? 1 : 0}:${out.body.agent.turns ? 1 : 0}`;
        const o = agent ? out.body.observation : null;
        let changed;
        // (the person's screen also says whether it last saw the agent listening: if that has changed since, it is told at
        // once. An agent's plain call answers the screen's request, the agent then begins to wait, and the screen's next
        // request would otherwise sit on a change it had not been told of, showing "last heard" while it listens.)
        if (base === null) { changed = !!after && (agent ? (SCREEN_ID.test(after) ? after !== o.screen : after !== stamp) : after !== String(out.body.rev) || (query.waiting !== undefined && String(query.waiting) !== (out.body.agent && out.body.agent.waiting ? '1' : '0'))); base = stamp; }
        else changed = stamp !== base;
        if (agent && out.body.untold !== undefined) changed = true;   // a nudge it has not been told of is never sat on
        // An advising agent is not told about the gap after a choice: its wait rides it out to the next screen.
        if (changed && agent && o.type === 'between' && out.body.may !== 'act') { base = stamp; changed = false; }
        const left = until - real();
        if (changed || left <= 0 || stopped) return deliver(res(200, { ...out.body, changed: !!changed }));
        // The person's wait is cut short where the agent stops counting as listening, and where a quiet seat is let go, so
        // their screen learns of each then and not up to a hold late.
        let nap = left; const ag = out.body.agent;
        if (!agent && ag && out.body.seat && !ag.waiting && agentSeen.has(id)) {
          const since = real() - agentSeen.get(id); const marks = [LIVE.liveMs, LIVE.quietMs].map((m) => m - since + 50).filter((x) => x > 0);
          if (marks.length) nap = Math.min(left, Math.max(50, Math.min(...marks)));
        }
        await waitFor(id, nap);
      }
    } finally { if (agent) { agentWaits.set(id, Math.max(0, (agentWaits.get(id) || 1) - 1)); agentSeen.set(id, real()); settle(id); } }
  }
  // A server that is closing lets every held request go at once (the local server and the checks call this).
  handle.stop = () => { stopped = true; for (const id of [...waiters.keys()]) wake(id); for (const set of [...streams.values()]) for (const fn of [...set]) fn({ change: 'closed' }, true); };
  return handle;
}

// Make a held run for a player from nothing (the engine's tests do this; the game hands its own run over instead).
export async function holdRun(held, { contents, config, clock = () => Date.now(), newId, random = defaultRandom, subtle } = {}) {
  const game = createGame({ contents, config, clock, newId });
  const key = newKey(random); const run = game.run();
  await held.putRun(run.run, { run, cursor: game.cursor(), playerKeyHash: await hashSecret(key, subtle), agentKeyHash: '', obsAt: clock(), seat: null, v: 1, created: clock(), updated: clock(), suggestion: null });
  return { run: run.run, key };
}
