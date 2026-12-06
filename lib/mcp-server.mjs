// The MCP route for tool agents: a stdio MCP server over a story's agent door (every-road mcp). No dependencies.
// Made the way an agent's own tools are made: identity bound at launch, the key kept by the server and never shown to the
// model, closed schemas, answers as structuredContent, an unknown tool a protocol error.
//
//   claude mcp add story -- npx every-road mcp --base https://your-story.example
//   claude mcp add story -- npx every-road mcp --base https://your-story.example --code ABC-234 --as scout
//
//   --base URL or EVERY_ROAD_BASE   the story's address (default: the preview address in story.config.json, when this
//                                   is run in a story's folder)
//   --seat FILE or EVERY_ROAD_SEAT  where the seat is kept between runs of this server (default
//                                   ~/.config/every-road/seat.json, mode 600): a host that restarts its servers does
//                                   not lose the seat. The key is written there and nowhere else; no answer and no log
//                                   line ever shows it.
//   --code CODE --as NAME           pair on the first tool call, with the code on the person's screen
//   --kind chat or live             what kind of agent you are (chat: you only run when your person writes to you)
//
// The tools are engine/agents/mcp.js: pair, look, say, suggest, act, point, map, leave, read.
//
// The messages themselves (dual-era, both transports) are engine/agents/mcp-rpc.js; this file is the stdio transport:
// newline-delimited JSON-RPC 2.0 on stdin/stdout (a batch, an array, is answered as one); anything for a person goes
// to stderr. The same tools over Streamable HTTP are worker/mcp-http.js (POST /agent/mcp on a preview Worker).
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { createMcpTools } from '../engine/agents/mcp.js';
import { answerRpc, rpcError, INSTRUCTIONS } from '../engine/agents/mcp-rpc.js';

export { INSTRUCTIONS };

export const defaultSeatFile = () => process.env.EVERY_ROAD_SEAT || join(homedir(), '.config', 'every-road', 'seat.json');

// The seats kept between runs: { seats: { "<base>": { run, key, agent, at } } }. One for each story address.
export function seatStore(file, base, errput = process.stderr) {
  const all = () => { try { const o = JSON.parse(readFileSync(file, 'utf8')); return o && o.seats && typeof o.seats === 'object' ? o : { seats: {} }; } catch (e) { return { seats: {} }; } };
  return {
    read() { const s = all().seats[base]; return s && s.run && s.key ? s : null; },
    keep(seat) {
      try {
        const o = all();
        if (seat) o.seats[base] = { ...seat, at: new Date().toISOString() }; else delete o.seats[base];
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, JSON.stringify(o), { mode: 0o600 }); chmodSync(file, 0o600);   // (mode 600 even if the file was there already)
      } catch (e) { errput.write(`every-road mcp: could not keep the seat in ${file} (${e.code || 'error'}); it lasts while this server runs\n`); }
    },
  };
}

// A dropped connection (a server closing a kept-alive socket) is retried twice; anything else is the answer.
const retryFetch = async (f, url, init, tries = 3) => { for (let i = 1; ; i++) { try { return await f(url, init); } catch (e) { if (i >= tries) throw e; await new Promise((r) => setTimeout(r, 300 * i)); } } };

// Serve one MCP session. input, output and errput are streams (the tests give their own); resolves when input ends.
export function serveMcp({ base, seatFile = defaultSeatFile(), launch = {}, input = process.stdin, output = process.stdout, errput = process.stderr, fetchImpl = fetch } = {}) {
  base = String(base || '').replace(/\/$/, '');
  const store = seatStore(seatFile, base, errput);
  async function request({ method = 'GET', path, headers = {}, body, query }) {
    const url = new URL(base + path); for (const [k, v] of Object.entries(query || {})) url.searchParams.set(k, v);
    const r = await retryFetch(fetchImpl, url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ }
    return { status: r.status, body: j };
  }
  const mcp = createMcpTools({ request, seat: store.read(), onSeat: store.keep });
  let launched = !(launch.code && launch.agent);   // --code and --as: pair once, on the first tool call (the way a card is loaded on first use)
  const send = (msg) => output.write(JSON.stringify(msg) + '\n');
  const err = (id, code, message) => send(rpcError(id, code, message));
  const beforeCall = async () => { if (launched) return; launched = true; if (!mcp.seated()) { const pr = await mcp.pair(launch.code, launch.agent, launch.kind); if (pr.err) errput.write(`every-road mcp: the code given at launch did not pair (${pr.err.error || 'refused'}); use the pair tool\n`); } };
  async function handle(m) { const out = await answerRpc(m, { mcp, beforeCall }); if (out) send(out.reply); }

  const rl = createInterface({ input });
  let queue = Promise.resolve();   // one at a time, in order: the door takes one move at a time anyway
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let m; try { m = JSON.parse(line); } catch (e) { return err(null, -32700, 'Parse error'); }
    if (Array.isArray(m)) { for (const one of m) queue = queue.then(() => handle(one)).catch((e) => errput.write(`every-road mcp: ${e.message}\n`)); return; }   // a batch
    queue = queue.then(() => handle(m)).catch((e) => errput.write(`every-road mcp: ${e.message}\n`));
  });
  errput.write(`every-road mcp: serving the agent seat of ${base}${mcp.seated() ? ' (seated: the seat kept from before)' : ''}\n`);
  return new Promise((done) => rl.on('close', () => { queue.then(done); }));
}
