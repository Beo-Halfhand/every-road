// An MCP wrapper over the agent door: what a tool agent can do, as tools. Made the way an agent's own tools are
// made (2026-11-17: "look, say, suggest, act"):
//   - the tool names carry no prefix: an MCP host already puts the server's name in front of them;
//   - look is the screen: what is on the person's screen now (with wait, held until something changes), or, with page,
//     one of the other things the person can open: "map" (their choice map, in words) or "log" (the shared play log of
//     a run handed over from the dev sandbox);
//   - say, suggest and act; point, map, leave and read beside them; pair, unless the seat was given at launch;
//   - each tool has a title, hints (read only, or not; destructive only for leave), a closed schema with lengths, and
//     its answer as structuredContent beside a short text;
//   - an unknown tool is a protocol error (-32602): call() returns { unknownTool } and the transport says so.
// The transport is not here: lib/mcp-server.mjs serves these over stdio (every-road mcp). request({ method, path,
// headers, body, query }) -> { status, body } reaches the door (over HTTPS, or in-process in the tests). The agent's
// key stays in this wrapper and in the seat file the transport keeps; the model never sees it.
const str = (max, description) => ({ type: 'string', maxLength: max, ...(description ? { description } : {}) });
const SCREEN = str(16, 'the "screen" of the look this is about, e.g. 1·2·4: if the person has moved on, a line or advice is shown to them as about that screen, and a point is refused; nothing lands on the wrong screen');
const ACTION = { type: 'object', description: 'one move from the actions list look gave: { type: "advance" }, { type: "choose", id }, { type: "wait" }, { type: "play", input } or { type: "touch", id }', properties: { type: { type: 'string', enum: ['advance', 'choose', 'wait', 'play', 'touch'] }, id: str(64), input: { type: 'object' } }, required: ['type'], additionalProperties: false };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const WRITE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
export const TOOLS = [
  { name: 'pair', title: 'Sit down in a run', description: 'Pair with a person\'s run using the short code on their screen (Settings, Agent seat, Show a code), and a name for yourself (letters, digits, - and _; capitals are folded for you). Returns the run and your seat: together (co-op: the person decides; you advise and talk in your own window on their screen) or watch (you play, they watch). The key is kept by this server, never shown to you. Not needed if the server was started with the code already given. A pair that is refused does not use the code up. kind: "chat" if you only get a turn when your person writes to you (their screen then waits for you when they nudge you or hand you a choice, and tells them to tell you in their chat), "live" if you hold look with wait: true.', inputSchema: { type: 'object', properties: { code: str(16, 'the code on the person\'s screen, e.g. ABC-234'), agent: str(40, 'your name, e.g. scout'), kind: { type: 'string', enum: ['chat', 'live'], description: 'chat: you only run when your person writes to you; live: you hold look with wait: true. Leave it out and the door works it out' } }, required: ['code', 'agent'], additionalProperties: false }, annotations: WRITE },
  { name: 'look', title: 'Look at the screen', description: 'What is on the person\'s screen now, in plain words: the words, a line about the picture, the things on it, and at a choice the question, the options and how long is left; what you may do (actions, and may: "act" or "suggest"); anything you missed since your last look (missed), what the person said to you (talk) and whether they nudged you. The same as the person sees; never a hidden value. wait: true holds the answer until something changes (up to 25 s; a chat host with a short tool time-out can leave it off and look whenever it gets a turn: your seat is kept while you are quiet). after: the "at" of your last answer. page: "map" or "log" reads one of the person\'s other screens instead.', inputSchema: { type: 'object', properties: { wait: { type: 'boolean' }, after: str(64), page: { type: 'string', enum: ['map', 'log'] } }, additionalProperties: false }, annotations: RO },
  { name: 'say', title: 'Say a line', description: 'Say a short line in your window on the person\'s screen: a reaction, an answer to what they asked (talk, nudge), why you chose. Plain text, up to 280 characters, at most one every 1.5 s. Name the screen it is about: if the person has moved on, it is shown to them as "about 1·2·4: …", not as if it were about the screen now up.', inputSchema: { type: 'object', properties: { text: str(280), screen: SCREEN }, required: ['text'], additionalProperties: false }, annotations: WRITE },
  { name: 'suggest', title: 'Advise a move', description: 'Co-op (may: "suggest"): advise one of the moves in the actions list. It changes nothing in the run; it shows in your window with the options. Name the screen: if the person has moved on, your advice is kept as a line "about 1·2·4: would pick …" (late: true) and changes nothing now; look again (it is not the end of your seat).', inputSchema: { type: 'object', properties: { action: ACTION, why: str(280, 'a short reason'), screen: SCREEN }, required: ['action'], additionalProperties: false }, annotations: WRITE },
  { name: 'act', title: 'Make a move', description: 'Your seat drives (may: "act"), or the person handed you this choice: take one move from the actions list. Too soon after the last one is refused with the time to wait.', inputSchema: { type: 'object', properties: { action: ACTION }, required: ['action'], additionalProperties: false }, annotations: WRITE },
  { name: 'point', title: 'Point at something', description: 'Co-op: make one thing on the person\'s picture pulse, as a hint (a spot id from look\'s spots). Once a screen. Name the screen it is for.', inputSchema: { type: 'object', properties: { spot: str(64), screen: SCREEN }, required: ['spot'], additionalProperties: false }, annotations: WRITE },
  { name: 'map', title: 'The choice map', description: 'The person\'s choice map, in words: each chapter this run may see, each question in order, the option taken and by whom (you, the person, or the clock), and the roads not taken. A chapter not reached yet is locked.', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: RO },
  { name: 'leave', title: 'Leave the seat', description: 'Get up: your seat and your key end, and the person\'s window says you left. To sit again you need a new code from the person. Only when you mean to stop playing: going quiet does not lose the seat (it is kept while your key is good; after 30 minutes with no word from you it is let go).', inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true } },
  { name: 'read', title: 'Read the story\'s open API', description: 'Read the story\'s open read API (GET), for example /api/v1/content or /api/v1/runs/{run}/events.', inputSchema: { type: 'object', properties: { path: str(200) }, required: ['path'], additionalProperties: false }, annotations: RO },
];

// seat: { run, key } given at launch (the transport's seat file), or null. onSeat({ run, key, agent }) is told when a
// pair gives a new key (the transport keeps it in its seat file), and onSeat(null) when the seat ends.
export function createMcpTools({ request, seat = null, onSeat = () => {} }) {
  let run = (seat && seat.run) || '', key = (seat && seat.key) || '';
  const short = (o) => { const s = JSON.stringify(o); return s.length > 4000 ? `${s.slice(0, 4000)}…` : s; };
  const text = (o) => ({ content: [{ type: 'text', text: short(o) }], structuredContent: o, isError: false });
  const fail = (o) => ({ content: [{ type: 'text', text: short(o) }], structuredContent: o, isError: true });
  async function pair(code, agent, kind) {
    const r = await request({ method: 'POST', path: '/agent/v1/pair', body: { code, agent, ...(kind ? { kind } : {}) } });
    if (r.status !== 200) return { err: r.body };
    run = r.body.run; key = r.body.key; try { onSeat({ run, key, agent: r.body.seat && r.body.seat.agent }); } catch (e) { /* the seat file is the transport's */ }
    return { out: { run, seat: r.body.seat, note: 'Seated. Call look (wait: true if your host allows a 25 s call) and stay in the game.' } };
  }
  async function call(name, args = {}) {
    if (!TOOLS.some((t) => t.name === name)) return { unknownTool: name };
    if (args === null || typeof args !== 'object' || Array.isArray(args)) return { badArgs: 'arguments must be an object' };
    if (name === 'pair') { const p = await pair(args.code, args.agent, args.kind); return p.err ? fail(p.err) : text(p.out); }
    if (name === 'read') {
      if (!/^\/api\/v1(\/|$)/.test(String(args.path || ''))) return fail({ error: 'only /api/v1 paths' });
      const [path, qs] = String(args.path).split('?');
      const r = await request({ method: 'GET', path, query: Object.fromEntries(new URLSearchParams(qs || '')) }); return r.status === 200 ? text(r.body) : fail(r.body);
    }
    if (!run) return fail({ error: 'pair first (the pair tool, with the code on the person\'s screen)' });
    const headers = { 'x-agent-key': key };
    const go = async (q, okStatus = 200) => {
      const r = await request({ ...q, headers });
      if (r.status === 403 && r.body && r.body.ended) { run = ''; key = ''; try { onSeat(null); } catch (e) { /* the seat file is the transport's */ } }   // the seat has ended (the door says why): forget the key
      return r.status === okStatus ? text(r.body) : fail({ status: r.status, ...r.body, ...(r.status === 409 ? { hint: 'not the end of your seat: look again and act on the screen as it is now' } : {}) });
    };
    if (name === 'look') {
      const page = String(args.page || '');
      if (page === 'map') return go({ method: 'GET', path: `/agent/v1/runs/${run}/map` });
      if (page === 'log') return go({ method: 'GET', path: `/agent/v1/runs/${run}/log` });
      return go({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, query: { ...(args.wait ? { wait: '1' } : {}), ...(args.after ? { after: String(args.after) } : {}) } });
    }
    if (name === 'say') return go({ method: 'POST', path: `/agent/v1/runs/${run}/say`, body: { text: args.text, ...(args.screen ? { screen: String(args.screen) } : {}) } }, 201);
    if (name === 'point') return go({ method: 'POST', path: `/agent/v1/runs/${run}/point`, body: { spot: args.spot, ...(args.screen ? { screen: String(args.screen) } : {}) } });
    if (name === 'act') return go({ method: 'POST', path: `/agent/v1/runs/${run}/act`, body: { action: args.action } });
    if (name === 'suggest') return go({ method: 'POST', path: `/agent/v1/runs/${run}/suggest`, body: { action: args.action, why: args.why, ...(args.screen ? { screen: String(args.screen) } : {}) } });
    if (name === 'map') return go({ method: 'GET', path: `/agent/v1/runs/${run}/map` });
    if (name === 'leave') { const r = await go({ method: 'POST', path: `/agent/v1/runs/${run}/leave` }); if (!r.isError) { run = ''; key = ''; try { onSeat(null); } catch (e) { /* the transport's */ } } return r; }
    return { unknownTool: name };
  }
  return { tools: TOOLS, call, pair, seated: () => !!run };
}
