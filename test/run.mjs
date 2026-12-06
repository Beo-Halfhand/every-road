// The engine's own tests. node test/run.mjs   (no browser; the browser smoke test is npm run smoke)
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, cpSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createGame } from '../engine/core/engine.js';
import { fold } from '../engine/core/fold.js';
import { checkRun } from '../engine/core/events.js';
import { replayRun } from '../engine/core/view.js';
import { checkSeat, authorize } from '../engine/core/seats.js';
import { digest, rolling } from '../engine/core/digest.js';
import { createChain } from '../engine/ports/chain.js';
import { createApi } from '../engine/api/handlers.js';
import { memoryRepo } from '../engine/api/repo-memory.js';
import { prepare } from '../engine/api/prepare.js';
import { createAgentDoor, memoryHeld, holdRun, plainText, sayText, hookOk, agentName, mapData } from '../engine/agents/door.js';
import { createMcpTools, TOOLS } from '../engine/agents/mcp.js';
import { newPairCode, isPairCode, CODE_ALPHABET } from '../engine/agents/pairing.js';
import { SKY, skyOf } from '../engine/core/sky.js';
import { parseStickers, cardsOf as stickerCards, cardFor } from '../engine/core/stickers.js';
import { SEAT_MARKS } from '../lib/checks/kids.mjs';
import { writeWranglerConfig } from '../lib/release.mjs';
import { MINIGAMES } from '../engine/minigames/index.js';
import { checkGames } from '../lib/checks/games.mjs';
import { createFilesWorker } from '../worker/files.js';
import { SFX } from '../engine/ui/audio.js';
import { createNarration, ratesFor, fitRate, webkitCapped, RATES } from '../engine/ui/narration.js';
import { readConfig, checkConfig, withDefaults } from '../lib/config.mjs';
import { buildSite } from '../lib/build.mjs';
import { runChecks } from '../lib/check.mjs';
import { recordTranscripts } from '../lib/transcripts.mjs';
import { tmpStory, fixtureStory, cleanup, write, read, editJson, editText, loaded, addChapterTwo, CH2_INK } from './helpers.mjs';

const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const tests = [];
const t = (name, fn) => tests.push({ name, fn });
const play = (g, picks, by = 'script') => { let k = 0; for (let i = 0; i < 500; i++) { const o = g.observe(); if (o.type === 'end') { if (!g.actions().length) break; g.act({ type: 'advance' }, { by }); continue; } if (o.type === 'choice') { g.act({ type: 'choose', id: picks[k++] }, { by }); continue; } g.act({ type: 'advance' }, { by }); } return g; };
const toChoice = (g, by) => { for (let i = 0; i < 50 && g.observe().type !== 'choice'; i++) g.act({ type: 'advance' }, { by }); };
const checksOf = async (dir) => Object.fromEntries((await runChecks(dir, { paths: 120 })).map((r) => [r.name, r]));

// ── The engine ──
const bare = tmpStory('bare');
const B = loaded(bare);
const two = tmpStory('two', (d) => addChapterTwo(d));
const T = loaded(two);

t('a run is a log: folding it gives the story\'s own values', () => {
  const g = play(createGame({ contents: T.contents, config: T.config, enforcePace: false }), ['wait', 'keep']);
  const st = g.getState(); assert.equal(fold(g.run().events).vars.answer, 'wait'); assert.equal(st.told, false);
  checkRun(g.run());
});
t('a re-played run comes out byte for byte the same, and a changed effect is caught', () => {
  const g = play(createGame({ contents: T.contents, config: T.config, enforcePace: false }), ['open', 'tell']);
  const run = g.run();
  assert.equal(replayRun(run, T.contents, { config: T.config }).ok, true);
  const bad = JSON.parse(JSON.stringify(run)); const ev = bad.events.find((e) => e.point === 'door'); ev.effects = [{ set: 'answer', to: 'wait' }];
  assert.throws(() => replayRun(bad, T.contents, { config: T.config }), /came out different/);
});
t('a carry: Chapter 2 is handed what Chapter 1 left, and says it', () => {
  for (const [pick, line] of [['open', 'standing open at midnight'], ['wait', 'stayed shut all night']]) {
    const g = createGame({ contents: T.contents, config: T.config, enforcePace: false });
    const seen = []; let k = 0;
    for (let i = 0; i < 200; i++) { const o = g.observe(); if (o.type === 'end' && !g.actions().length) break; if (o.type === 'choice') { g.act({ type: 'choose', id: [pick, 'tell'][k++] }); continue; } const b = g.act({ type: 'advance' }).beat; if (b.type === 'line') seen.push(b.text); }
    assert.ok(seen.some((x) => x.includes(line)), `${pick}: expected "${line}"`);
  }
});
t('a saved run resumes on the screen it was on', () => {
  const g = createGame({ contents: B.contents, config: B.config });
  g.act({ type: 'advance' }); const cur = g.cursor();
  const again = createGame({ contents: B.contents, config: B.config, run: g.run(), cursor: cur });
  assert.deepEqual(again.observe().text, g.observe().text);
});
t('the read API shows the player\'s view only, and a chapter\'s hidden values only after it ends', async () => {
  const whole = play(createGame({ contents: T.contents, config: T.config, enforcePace: false }), ['open', 'tell']);
  // the same run, cut just before Chapter 2 ends: Chapter 1 finished, Chapter 2 in progress
  const run = whole.run(); run.events = run.events.slice(0, run.events.findIndex((e) => e.type === 'chapter.end' && e.ch === 'ch2'));
  const repo = memoryRepo(); await repo.put({ id: run.run, record: prepare(run, null, { contents: T.contents, config: T.config, recaps: T.data.recaps }), name: '' });
  const api = createApi({ repo, data: T.data, graphs: T.data.graphs });
  const ev = await api({ path: `/api/v1/runs/${run.run}/events` });
  assert.equal(ev.status, 200); assert.ok(!/"answer"\s*:|"effects"\s*:/.test(JSON.stringify(ev.body)), 'no hidden value in the player\'s view');
  assert.equal((await api({ path: `/api/v1/runs/${run.run}/chapters/ch1/recap` })).status, 200);
  const r2 = await api({ path: `/api/v1/runs/${run.run}/chapters/ch2/recap` }); assert.ok([404, 409].includes(r2.status));
});

t('Copy my map: two runs copied in words, no hidden value, and a script says where they parted', async () => {
  const { mapCopy } = await import('../engine/map/copy.js'); const { compareMaps, compareText } = await import('../lib/compare.mjs');
  const copyOf = async (picks) => {
    const run = play(createGame({ contents: T.contents, config: T.config, enforcePace: false }), picks).run();
    const repo = memoryRepo(); await repo.put({ id: run.run, record: prepare(run, null, { contents: T.contents, config: T.config, recaps: T.data.recaps }), name: '' });
    const api = createApi({ repo, data: T.data, graphs: T.data.graphs });
    const ev = (await api({ path: `/api/v1/runs/${run.run}/events` })).body.events;
    const reached = (await api({ path: `/api/v1/runs/${run.run}` })).body.run.chapters;
    const graphs = {}; for (const c of T.contents.chapters) graphs[c.id] = (await api({ path: `/api/v1/content/${c.id}/graph` })).body.graph;
    return mapCopy({ game: T.config.game, title: T.config.title, chapters: T.contents.chapters.map((c) => ({ id: c.id, title: c.meta.title })), events: ev, graphs, reached });
  };
  const a = await copyOf(['open', 'tell']), b = await copyOf(['wait', 'tell']);
  assert.ok(!/"answer"\s*:|"told"\s*:|"effects"\s*:/.test(JSON.stringify(a)), 'no hidden value in a copied map');
  assert.deepEqual(a.chapters.map((c) => [c.id, c.finished, c.choices.map((x) => x.picked)]), [['ch1', true, ['Open it']], ['ch2', true, ['Tell']]]);
  const r = compareMaps(a, b, { names: ['Ana', 'Ben'] });
  assert.equal(r.chapters[0].parted.question, 'Do you open it?'); assert.equal(r.chapters[0].parted.a, 'Open it'); assert.equal(r.chapters[0].parted.b, 'Wait');
  assert.equal(r.chapters[1].parted, null); assert.equal(r.chapters[1].same, 1);
  const text = compareText(r);
  assert.match(text, /Parted at "Do you open it\?" \(Scene 1 · The door\): Ana picked "Open it", Ben picked "Wait"\./);
  assert.match(text, /Chapter 2: The Morning\n  The same road: all 1 answers alike\./);
  assert.match(text, /Ana never took: "Keep it"/);
});

// ── Seats ──
const agentsOn = (cfg, a = {}) => ({ ...cfg, agents: { enabled: true, seats: ['watch', 'together', 'crew'], crew: [{ id: 'neighbour', name: 'Neighbour' }], outside: true, ...a } });
t('a seat the story does not offer is refused; tools may sit anywhere', () => {
  assert.throws(() => checkSeat(B.config, { mode: 'watch', agent: 'x' }), /switched off/);
  assert.throws(() => checkSeat(agentsOn(B.config, { seats: ['watch'] }), { mode: 'together', agent: 'x' }), /does not offer/);
  assert.throws(() => checkSeat(agentsOn(B.config), { mode: 'crew', agent: 'x', slot: 'nobody' }), /not declared/);
  assert.throws(() => checkSeat(B.config, { mode: 'dance', agent: 'x' }, { tools: true }), /not one of/);
  assert.deepEqual(checkSeat(B.config, { mode: 'watch', agent: 'walk' }, { tools: true }), { mode: 'watch', agent: 'walk' });
});
t('watch: the agent plays and the person cannot; an agent with no seat cannot act', () => {
  const g = createGame({ contents: B.contents, config: B.config, seat: { mode: 'watch', agent: 'a1' }, tools: true, enforcePace: false });
  assert.equal(g.act({ type: 'advance' }, { by: 'human' }).ok, false);
  assert.equal(g.act({ type: 'advance' }, { by: 'agent:a2' }).ok, false);
  assert.equal(g.act({ type: 'advance' }, { by: 'agent:a1' }).ok, true);
  const plainGame = createGame({ contents: B.contents, config: B.config, enforcePace: false });
  assert.match(plainGame.act({ type: 'advance' }, { by: 'agent:a1' }).reason, /no seat/);
});
t('together: lead "human" leaves the agent only suggesting; lead "agent" leaves the person reading', () => {
  const h = createGame({ contents: B.contents, config: B.config, seat: { mode: 'together', agent: 'a1', lead: 'human' }, tools: true, enforcePace: false });
  toChoice(h, 'human');
  assert.equal(h.observe().type, 'choice'); assert.equal(h.observe().turn, 'human');
  assert.equal(h.act({ type: 'choose', id: 'open' }, { by: 'agent:a1' }).ok, false);
  assert.deepEqual(h.actions('agent:a1'), []);
  const a = createGame({ contents: B.contents, config: B.config, seat: { mode: 'together', agent: 'a1', lead: 'agent' }, tools: true, enforcePace: false });
  assert.equal(a.act({ type: 'advance' }, { by: 'human' }).ok, true, 'the person may read on');
  toChoice(a, 'human');
  assert.equal(a.observe().turn, 'agent');
  assert.equal(a.act({ type: 'choose', id: 'open' }, { by: 'human' }).ok, false);
  assert.equal(a.act({ type: 'choose', id: 'open' }, { by: 'agent:a1' }).ok, true);
});
t('crew: the agent decides only its character\'s choices', () => {
  const dir = tmpStory('crew', (d) => { addChapterTwo(d, { crew: 'neighbour' }); editJson(d, 'story.config.json', (c) => { c.agents.crew = [{ id: 'neighbour', name: 'Neighbour' }]; }); });
  const C = loaded(dir);
  const g = createGame({ contents: C.contents, config: C.config, seat: { mode: 'crew', agent: 'n1', slot: 'neighbour' }, tools: true, enforcePace: false });
  toChoice(g, 'human');
  assert.equal(g.act({ type: 'choose', id: 'open' }, { by: 'agent:n1' }).ok, false, 'Chapter 1\'s door is not the neighbour\'s');
  assert.equal(g.act({ type: 'choose', id: 'open' }, { by: 'human' }).ok, true);
  for (let i = 0; i < 20 && g.observe().type !== 'choice'; i++) g.act({ type: 'advance' }, { by: 'human' });
  assert.equal(g.observe().point, 'tell');
  assert.equal(g.act({ type: 'choose', id: 'tell' }, { by: 'human' }).ok, false, 'the neighbour\'s choice is the agent\'s');
  assert.equal(g.act({ type: 'choose', id: 'tell' }, { by: 'agent:n1' }).ok, true);
  // a forged run: the agent's event moved onto the person's choice is refused on re-play
  const run = g.run(); const door = run.events.find((e) => e.point === 'door'); door.by = 'agent:n1';
  assert.throws(() => createGame({ contents: C.contents, config: C.config, run, strict: true, tools: true }), /not neighbour's/);
});
t('the seat is an event in the log, so the fingerprint covers it', async () => {
  const g = createGame({ contents: B.contents, config: B.config, seat: { mode: 'watch', agent: 'a1' }, tools: true });
  const s = g.run().events.find((e) => e.type === 'seat'); assert.equal(s.mode, 'watch'); assert.equal(s.agent, 'a1');
  const d1 = await digest(g.run()); const r = g.run(); r.events.find((e) => e.type === 'seat').agent = 'a2';
  assert.notEqual(await digest(r), d1);
});
t('the pace floor refuses an agent that is too quick, and says how long to wait', () => {
  let now = 0; const g = createGame({ contents: B.contents, config: B.config, clock: () => now, seat: { mode: 'watch', agent: 'a1' }, tools: true });
  g.act({ type: 'advance' }, { by: 'agent:a1' });
  const r = g.act({ type: 'advance' }, { by: 'agent:a1' });
  assert.equal(r.ok, false); assert.ok(r.retryInMs > 0);
  now += r.retryInMs; assert.equal(g.act({ type: 'advance' }, { by: 'agent:a1' }).ok, true);
  assert.equal(authorize(null, { type: 'advance' }, 'human'), '');
});

// ── The config check ──
t('the config check refuses bad combinations of agents, chain and held runs', () => {
  const base = readConfig(bare);
  const why = (change) => checkConfig(withDefaults({ ...base, ...change }), bare).join(' | ');
  assert.equal(checkConfig(base, bare).length, 0);
  assert.match(why({ agents: { enabled: true, seats: ['watch'], crew: [], outside: false } }), /held by the Worker/);
  assert.match(why({ agents: { enabled: false, seats: ['watch'], crew: [], outside: false } }), /agents.enabled is false/);
  assert.match(why({ agents: { enabled: false, seats: ['juggle'], crew: [], outside: false } }), /not one of/);
  assert.match(why({ agents: { enabled: true, seats: ['crew'], crew: [], outside: false } }), /declares no character slot/);
  assert.match(why({ agents: { enabled: false, seats: [], crew: [], outside: true } }), /outside needs agents.enabled/);
  assert.match(why({ agents: { enabled: false, seats: [], crew: [{ id: 'ghost', name: 'Ghost' }], outside: false } }), /no choice point names it/);
  assert.match(why({ chain: { enabled: true, network: 'mainnet', perChoice: true, anchor: false } }), /mainnet is refused/);
  assert.match(why({ chain: { enabled: true, network: 'preprod', perChoice: true, anchor: false } }), /held by the Worker/);
  assert.match(why({ chain: { enabled: false, network: 'none', perChoice: true, anchor: false } }), /need chain.enabled/);
  assert.match(why({ chain: { enabled: true, network: 'preprod', perChoice: false, anchor: false } }), /nothing to write/);
  assert.equal(why({ runs: { authority: 'worker' } }), '', 'runs held by the Worker are built (the together seat, 2026-11-15)');
  assert.match(why({ game: 'Bad Id!' }), /game: an id/);
});
t('a choice point that names an undeclared crew slot is refused', () => {
  const dir = tmpStory('ghostcrew', (d) => addChapterTwo(d, { crew: 'ghost' }));
  assert.match(checkConfig(readConfig(dir), dir).join(' '), /crew slot "ghost", which agents.crew does not declare/);
});

// ── The chain seam ──
t('chain: real fingerprints, calls off, verify catches a forged run', async () => {
  const g = play(createGame({ contents: T.contents, config: T.config, enforcePace: false }), ['open', 'tell']);
  const run = g.run(); const chain = createChain(T.config);
  assert.equal(chain.enabled, false);
  const c = await chain.commitChoice(run, run.events.find((e) => e.point === 'door').seq);
  assert.equal(c.status, 'off'); assert.match(c.commitment, /^[0-9a-f]{64}$/);
  assert.equal(c.commitment, (await rolling(run))[run.events.findIndex((e) => e.point === 'door')]);
  const a = await chain.anchorChapter(run, 'ch1'); assert.equal(a.status, 'off'); assert.match(a.digest, /^sha256-c1:/);
  assert.equal((await chain.verify(a, run, T.contents)).ok, true);
  assert.equal((await chain.verify(c, run, T.contents)).ok, true);
  const forged = JSON.parse(JSON.stringify(run)); forged.events.find((e) => e.point === 'door').id = 'wait';
  const v = await chain.verify(a, forged, T.contents); assert.equal(v.ok, false);
  assert.equal((await chain.reveal(run, 2)).status, 'off');
});

// ── The door for outside agents, and its MCP wrapper ──
t('pairing codes are short, readable and well formed', () => {
  for (let i = 0; i < 50; i++) { const c = newPairCode(); assert.match(c, /^[A-Z2-9]{3}-[A-Z2-9]{3}$/); assert.ok(isPairCode(c)); for (const ch of c.replace('-', '')) assert.ok(CODE_ALPHABET.includes(ch)); }
  assert.equal(isPairCode('ABC-10O'), false);
});
t('the agent door: offer, pair, observe, act with the pace floor, keys, unpair', async () => {
  const cfg = agentsOn(T.config, { seats: ['watch'] });
  let now = 1000; const held = memoryHeld();
  const door = createAgentDoor({ held, contents: T.contents, config: cfg, clock: () => now });
  const { run, key: playerKey } = await holdRun(held, { contents: T.contents, config: cfg, clock: () => now, newId: () => 'r_held1' });
  assert.equal((await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': 'wrong' }, body: { seat: { mode: 'watch' } } })).status, 403);
  assert.equal((await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': playerKey }, body: { seat: { mode: 'crew' } } })).status, 400);
  const off = await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': playerKey }, body: { seat: { mode: 'watch' } } });
  assert.equal(off.status, 201); assert.ok(isPairCode(off.body.code));
  const pr = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: off.body.code.toLowerCase(), agent: 'helper' } });
  assert.equal(pr.status, 200); assert.equal(pr.body.seat.mode, 'watch');
  assert.equal((await door({ method: 'POST', path: '/agent/v1/pair', body: { code: off.body.code, agent: 'thief' } })).status, 404, 'a code works once');
  const H = { 'x-agent-key': pr.body.key };
  const ob = await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: H });
  assert.equal(ob.status, 200); assert.ok(!/"answer"\s*:/.test(JSON.stringify(ob.body)));
  assert.equal((await door({ method: 'POST', path: `/agent/v1/runs/${run}/act`, headers: H, body: { action: { type: 'advance' } } })).status, 200);
  const quick = await door({ method: 'POST', path: `/agent/v1/runs/${run}/act`, headers: H, body: { action: { type: 'advance' } } });
  assert.equal(quick.status, 429); assert.ok(quick.body.retryInMs > 0);
  now += quick.body.retryInMs;
  assert.equal((await door({ method: 'POST', path: `/agent/v1/runs/${run}/act`, headers: H, body: { action: { type: 'advance' } } })).status, 200);
  assert.equal((await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: { 'x-agent-key': 'nope' } })).status, 403);
  // the held run re-plays cleanly, seat and all
  const rec = await held.getRun(run); assert.equal(replayRun(rec.run, T.contents, { config: cfg, strict: true, strictBy: true }).ok, true);
  assert.equal((await door({ method: 'POST', path: `/agent/v1/runs/${run}/unpair`, headers: { 'x-player-key': playerKey } })).status, 200);
  assert.equal((await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: H })).status, 403);
  const closed = createAgentDoor({ held, contents: T.contents, config: T.config, clock: () => now });
  assert.equal((await closed({ method: 'POST', path: '/agent/v1/pair', body: {} })).status, 404, 'outside agents off: the door is shut');
});
t('the MCP wrapper: pair, look and act through tools', async () => {
  const cfg = agentsOn(B.config, { seats: ['watch'] });
  let now = 0; const held = memoryHeld();
  const door = createAgentDoor({ held, contents: B.contents, config: cfg, clock: () => now });
  const api = createApi({ repo: memoryRepo(), data: { ...B.data, config: cfg }, graphs: B.data.graphs });
  const request = async (q) => (String(q.path).startsWith('/api/') ? api(q) : door(q));
  const { run, key } = await holdRun(held, { contents: B.contents, config: cfg, clock: () => now, newId: () => 'r_mcp1' });
  const { code } = (await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': key }, body: { seat: { mode: 'watch' } } })).body;
  const mcp = createMcpTools({ request });
  assert.deepEqual(mcp.tools.map((x) => x.name), TOOLS.map((x) => x.name));
  assert.equal((await mcp.call('look')).isError, true, 'observe before pairing is refused');
  assert.equal((await mcp.call('pair', { code, agent: 'mcp' })).isError, false);
  for (let i = 0; i < 10; i++) {
    const o = JSON.parse((await mcp.call('look')).content[0].text);
    if (!o.actions.length) break;
    const r = await mcp.call('act', { action: o.actions.find((a) => a.type === 'choose') || o.actions[0] });
    if (r.isError) { const b = JSON.parse(r.content[0].text); assert.ok(b.retryInMs > 0); now += b.retryInMs; }
  }
  assert.equal((await held.getRun(run)).run.events.some((e) => e.point === 'door' && e.by === 'agent:mcp'), true);
  assert.equal((await mcp.call('read', { path: '/api/v1/content' })).isError, false);
  assert.equal((await mcp.call('read', { path: '/agent/v1/pair' })).isError, true);
});


t('the MCP tool list: look, say, suggest, act and the rest, with titles, hints and closed schemas; an unknown tool and bad arguments are protocol errors', async () => {
  assert.deepEqual(TOOLS.map((x) => x.name), ['pair', 'look', 'say', 'suggest', 'act', 'point', 'map', 'leave', 'read']);
  for (const x of TOOLS) {
    assert.ok(x.title && x.description.length > 40, `${x.name} has a title and words`);
    assert.equal(x.inputSchema.type, 'object'); assert.equal(x.inputSchema.additionalProperties, false, `${x.name}: a closed schema`);
    for (const k of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint']) assert.equal(typeof x.annotations[k], 'boolean', `${x.name} ${k}`);
    for (const [k, v] of Object.entries(x.inputSchema.properties)) if (v.type === 'string' && !v.enum) assert.ok(v.maxLength > 0, `${x.name}.${k} has a length`);
  }
  assert.equal(TOOLS.find((x) => x.name === 'look').annotations.readOnlyHint, true);
  assert.equal(TOOLS.find((x) => x.name === 'leave').annotations.destructiveHint, true);
  assert.ok(TOOLS.every((x) => x.name === 'leave' || !x.annotations.destructiveHint), 'only leave is destructive');
  const mcp = createMcpTools({ request: async () => ({ status: 200, body: {} }) });
  assert.deepEqual(await mcp.call('observe'), { unknownTool: 'observe' }, 'an unknown tool is a protocol error, not a tool result');
  assert.deepEqual(await mcp.call('look', [1]), { badArgs: 'arguments must be an object' });
});
t('the live seat for a chat agent: quiet is kept for 30 minutes, a 409 is not the end, any call counts as heard, leave and a new code say why', async () => {
  const s = await liveSeat(fixtureStory('seatmap'));
  const follow = async () => (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body;
  const quiet = (min) => { s.t0.now += min * 60000; s.t0.skew += min * 60000; };
  assert.equal((await s.observe()).status, 200);
  quiet(20);
  let f = await follow();
  assert.equal(f.seat.mode, 'together', 'twenty quiet minutes: still seated'); assert.equal(f.agent.live, false, 'it looks away to the person'); assert.ok(f.agent.heardAgo >= 1199); assert.equal(f.agent.quietMin, 30); assert.equal(f.ended, undefined);
  // a chat agent is a screen behind: its advice for the old screen is kept as a late line (0.0.27; it was a 409), and that is not the end of its seat
  const stale = await s.door({ method: 'POST', path: `${s.R}/suggest`, headers: s.A, body: { action: { type: 'wait' }, screen: '9·9·9' } });
  assert.equal(stale.status, 200); assert.equal(stale.body.late, true); assert.equal(stale.body.say.text, 'would let the time run out');
  assert.equal((await s.observe()).status, 200, 'late advice, then a look: still seated');
  // any call counts as heard, not only a look: a line said 25 minutes on keeps the seat 25 more
  quiet(25); assert.equal((await s.door({ method: 'POST', path: `${s.R}/say`, headers: s.A, body: { text: 'Back again.' } })).status, 201);
  quiet(25); f = await follow(); assert.equal(f.seat.mode, 'together', 'heard 25 minutes ago, not 50');
  // 31 quiet minutes: let go, and told why; the key answers 403 with the reason, and only that answer means it is over
  quiet(31); f = await follow();
  assert.equal(f.seat, null); assert.equal(f.ended.why, 'quiet'); assert.equal(f.ended.agent, 'scout');
  const gone = await s.observe(); assert.equal(gone.status, 403); assert.equal(gone.body.ended, 'quiet'); assert.match(gone.body.error, /your seat has ended: no word from you for 30 minutes/);
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/say`, headers: s.A, body: { text: 'hello?' } })).body.ended, 'quiet', 'every route says it');
  const log = (await s.door({ method: 'GET', path: `${s.R}/log`, headers: s.P })).body.lines.join('\n'); assert.match(log, /Scout|scout was let go after 30 minutes with no word/);
  assert.equal(replayRun((await s.held.getRun(s.run)).run, s.L.contents, { config: s.cfg, strict: true }).ok, true, 'the held run re-plays with the seat gone');
  // leave: the agent gets up; the person's screen is told why, and so is a webhook
  const l = await liveSeat(fixtureStory('seatmap'), { agent: 'helper', webhook: 'https://hook.example/h' });
  const left = await l.door({ method: 'POST', path: `${l.R}/leave`, headers: l.A }); assert.equal(left.status, 200); assert.equal(left.body.ended, 'left'); assert.equal(left.body.seat, null);
  assert.deepEqual(l.hooks[l.hooks.length - 1].body, { run: l.run, change: 'seat', seat: null, ended: 'left' });
  const lf = (await l.door({ method: 'GET', path: `${l.R}/follow`, headers: l.P, query: { after: '0' } })).body; assert.equal(lf.seat, null); assert.equal(lf.ended.why, 'left'); assert.equal(lf.ended.agent, 'helper');
  assert.equal((await l.observe()).body.ended, 'left'); assert.equal((await l.door({ method: 'POST', path: `${l.R}/leave`, headers: l.A })).status, 403, 'a key that has left cannot leave again');
  assert.equal((await l.door({ method: 'POST', path: `${l.R}/leave`, headers: l.P })).status, 403, 'only the agent\'s key may leave');
  // a new code takes the seat over: the old key is told so; the new one works
  const n = await liveSeat(fixtureStory('seatmap'));
  const off = await n.door({ method: 'POST', path: `${n.R}/offer`, headers: n.P, body: { seat: { mode: 'together', lead: 'human' } } });
  const pr = await n.door({ method: 'POST', path: '/agent/v1/pair', body: { code: off.body.code, agent: 'scout' } }); assert.equal(pr.status, 200);
  const old = await n.observe(); assert.equal(old.status, 403); assert.equal(old.body.ended, 'code');
  assert.equal((await n.door({ method: 'GET', path: `${n.R}/observe`, headers: { 'x-agent-key': pr.body.key } })).status, 200);
  assert.equal((await n.door({ method: 'GET', path: `${n.R}/follow`, headers: n.P, query: { after: '0' } })).body.ended, undefined, 'a seat taken over is not an ended one');
});
t('the live seat: the person\'s waiting follow is held against the change it last saw, and told at once when the agent starts to listen', async () => {
  const s = await liveSeat(fixtureStory('seatmap'));
  const first = (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body;
  const q = (extra) => ({ after: String(first.total), wait: '1', rev: String(first.rev), hold: '0.5', ...extra });
  // the event count is not the change number: with nothing changed, this is held, not answered at once
  let t = Date.now(); let r = await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: q({ waiting: '0' }) });
  assert.ok(Date.now() - t >= 400, `held, not answered at once (${Date.now() - t} ms)`); assert.equal(r.body.agent.waiting, false);
  // the agent begins to wait; the screen last saw it not listening: it is told at once
  const waiting = s.observe({ wait: '1', after: (await s.observe()).body.at }); await new Promise((x) => setTimeout(x, 30));
  t = Date.now(); r = await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: q({ waiting: '0' }) });
  assert.ok(Date.now() - t < 400, `told at once (${Date.now() - t} ms)`); assert.equal(r.body.agent.waiting, true);
  // told it is listening, and nothing else changed: held as before
  t = Date.now(); r = await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: q({ waiting: '1' }) }); assert.ok(Date.now() - t >= 400, 'held');
  await waiting;
});
t('the MCP server over stdio: the tools, a seat file at mode 600, no key on stdout or stderr, a restarted server stays seated, an ended seat clears the file', async () => {
  const { serveMcp } = await import('../lib/mcp-server.mjs');
  const { PassThrough } = await import('node:stream');
  const { statSync, mkdtempSync: mk, readFileSync: rd, rmSync: rm, existsSync: ex } = await import('node:fs');
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); const t0 = { now: 100000 };
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => t0.now, holdMs: 400 });
  const { run, key: playerKey } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => t0.now, newId: () => 'r_mcpio1' });
  const offer = async () => (await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': playerKey }, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
  const fetchImpl = async (url, init) => { const u = new URL(url); const out = await door({ method: init.method || 'GET', path: u.pathname, headers: { 'x-agent-key': (init.headers || {})['x-agent-key'] || '' }, body: init.body ? JSON.parse(init.body) : {}, query: Object.fromEntries(u.searchParams) }); return { status: out.status, json: async () => out.body }; };
  const dir = mk(join(tmpdir(), 'er-mcp-')); const seatFile = join(dir, 'sub', 'seat.json');
  const session = (launch) => { const input = new PassThrough(), output = new PassThrough(), errput = new PassThrough(); let out = '', err = ''; output.on('data', (d) => { out += d; }); errput.on('data', (d) => { err += d; });
    const done = serveMcp({ base: 'http://door.test', seatFile, launch, input, output, errput, fetchImpl }); let n = 0;
    const rpc = async (method, params, id = ++n) => { const before = out.split('\n').length; input.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); for (let i = 0; i < 100 && !out.split('\n').slice(before - 1).some((l) => l.includes(`"id":${id},`) || l.includes(`"id":${id}}`)); i++) await new Promise((x) => setTimeout(x, 20)); return out.trim().split('\n').map((l) => JSON.parse(l)).find((m) => m.id === id); };
    return { rpc, input, done, text: () => out + err };
  };
  try {
    // launched with the code: the first tool call pairs; the key is in the seat file and nowhere else
    const code = await offer(); const a = session({ code, agent: 'Scout' });
    const init = await a.rpc('initialize', { protocolVersion: '2025-06-18' }); assert.equal(init.result.protocolVersion, '2025-06-18'); assert.match(init.result.instructions, /look/);
    const list = await a.rpc('tools/list'); assert.deepEqual(list.result.tools.map((x) => x.name), TOOLS.map((x) => x.name));
    const unknown = await a.rpc('tools/call', { name: 'observe', arguments: {} }); assert.equal(unknown.error.code, -32602);
    const bad = await a.rpc('tools/call', { name: 'look', arguments: 5 }); assert.equal(bad.error.code, -32602);
    const look = await a.rpc('tools/call', { name: 'look', arguments: {} }); assert.equal(look.result.isError, false); assert.ok(look.result.structuredContent.observation, 'the screen, as structuredContent'); assert.equal(look.result.structuredContent.seat.agent, 'scout');
    assert.equal((await door({ method: 'GET', path: `/agent/v1/runs/${run}/follow`, headers: { 'x-player-key': playerKey }, query: { after: '0' } })).body.agent.heardAgo !== undefined, true);
    assert.equal((statSync(seatFile).mode & 0o777), 0o600, 'the seat file is mode 600'); const kept = JSON.parse(rd(seatFile, 'utf8')); const theKey = kept.seats['http://door.test'].key; assert.ok(theKey && theKey.length > 20);
    assert.equal(a.text().includes(theKey), false, 'the key is never on stdout or stderr'); assert.equal(JSON.stringify([look, list]).includes(theKey), false);
    a.input.end(); await a.done;
    // the host restarts the server: no code, no pair: still seated
    const b = session({}); const again = await b.rpc('tools/call', { name: 'look', arguments: {} }); assert.equal(again.result.isError, false, 'a restarted server stays seated'); assert.match(b.text(), /seated: the seat kept from before/);
    const said = await b.rpc('tools/call', { name: 'say', arguments: { text: 'Back after a restart.' } }); assert.equal(said.result.isError, false);
    // leave: the person's screen is told, and the seat file is cleared
    const left = await b.rpc('tools/call', { name: 'leave', arguments: {} }); assert.equal(left.result.isError, false);
    assert.equal((await door({ method: 'GET', path: `/agent/v1/runs/${run}/follow`, headers: { 'x-player-key': playerKey }, query: { after: '0' } })).body.ended.why, 'left');
    assert.equal(JSON.parse(rd(seatFile, 'utf8')).seats['http://door.test'], undefined, 'the seat file is cleared when the seat ends');
    const after = await b.rpc('tools/call', { name: 'look', arguments: {} }); assert.equal(after.result.isError, true); assert.match(after.result.structuredContent.error, /pair first/);
    assert.equal(b.text().includes(theKey), false); b.input.end(); await b.done;
  } finally { rm(dir, { recursive: true, force: true }); }
  const cli = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'every-road.mjs'), 'mcp', '--dir', tmpdir(), '--seat', join(tmpdir(), 'er-none.json')], { encoding: 'utf8', input: '', env: { ...process.env, EVERY_ROAD_BASE: '' } });
  assert.equal(cli.status, 2); assert.match(cli.stderr, /address is needed/);
});

t('the MCP tools over HTTP (POST /agent/mcp): both eras, headers that must match the body, the seat from a header or a legacy session, never the key in an answer', async () => {
  const { createMcpHttp, memorySessions, seatToken, HTTP_INSTRUCTIONS } = await import('../worker/mcp-http.js');
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); let now = 100000;
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now, holdMs: 300 });
  const { run, key: playerKey } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_mcphttp1' });
  const offer = async () => (await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': playerKey }, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
  const sessions = memorySessions(); const seen = [];
  const http = createMcpHttp({ request: (q) => door({ ...q, headers: q.headers || {}, body: q.body || {}, query: q.query || {} }), sessions, origin: 'https://story.test' });
  const post = async (msg, headers = {}) => { const r = await http(new Request('https://story.test/agent/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(msg) })); const text = await r.text(); seen.push(text); return { status: r.status, sid: r.headers.get('mcp-session-id'), body: text ? JSON.parse(text) : null }; };
  const V = '2026-07-28'; let n = 0;
  const modern = (method, params = {}, extra = {}) => { const m = { jsonrpc: '2.0', id: ++n, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': V, 'io.modelcontextprotocol/clientInfo': { name: 'test', version: '1' }, 'io.modelcontextprotocol/clientCapabilities': {} } } }; return post(m, { 'mcp-protocol-version': V, 'mcp-method': method, ...(method === 'tools/call' ? { 'mcp-name': params.name } : {}), ...extra }); };
  // 1. A modern client, seated by its Authorization header (the seat given at launch).
  const pr = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: await offer(), agent: 'Remote' } }); assert.equal(pr.status, 200); const theKey = pr.body.key;
  const AUTH = { authorization: `Bearer ${seatToken(run, theKey)}` };
  const disc = await modern('server/discover'); assert.equal(disc.status, 200); assert.ok(disc.body.result.supportedVersions.includes(V)); assert.equal(disc.sid, null, 'a modern client is given no session');
  const list = await modern('tools/list', {}, AUTH); assert.deepEqual(list.body.result.tools.map((x) => x.name), TOOLS.map((x) => x.name));
  const look = await modern('tools/call', { name: 'look', arguments: {} }, AUTH); assert.equal(look.status, 200); assert.equal(look.body.result.isError, false); assert.equal(look.body.result.structuredContent.seat.agent, 'remote');
  const said = await modern('tools/call', { name: 'say', arguments: { text: 'Over HTTP.' } }, AUTH); assert.equal(said.body.result.isError, false);
  assert.ok((await held.getRun(run)).says.some((x) => x.text === 'Over HTTP.'));
  const repair = await modern('tools/call', { name: 'pair', arguments: { code: 'ABC-234', agent: 'x' } }, AUTH); assert.equal(repair.body.result.isError, true); assert.match(repair.body.result.content[0].text, /Authorization header/);
  // the headers must say what the body says
  const mism = await modern('tools/call', { name: 'look', arguments: {} }, { ...AUTH, 'mcp-name': 'say' }); assert.equal(mism.status, 400); assert.equal(mism.body.error.code, -32020);
  const b64 = await modern('tools/call', { name: 'look', arguments: {} }, { ...AUTH, 'mcp-name': `=?base64?${Buffer.from('look').toString('base64')}?=` }); assert.equal(b64.status, 200, 'a base64 sentinel name is decoded before it is compared');
  const noMethod = await post({ jsonrpc: '2.0', id: 90, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': V } } }, { 'mcp-protocol-version': V }); assert.equal(noMethod.status, 400); assert.equal(noMethod.body.error.code, -32020);
  const wrongV = await post({ jsonrpc: '2.0', id: 91, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2099-01-01' } } }, { 'mcp-protocol-version': '2099-01-01', 'mcp-method': 'tools/list' }); assert.equal(wrongV.status, 400); assert.equal(wrongV.body.error.code, -32022);
  const noSuch = await modern('resources/list'); assert.equal(noSuch.status, 404); assert.equal(noSuch.body.error.code, -32601);
  const unknownTool = await modern('tools/call', { name: 'observe', arguments: {} }, AUTH); assert.equal(unknownTool.body.error.code, -32602);
  const batch = await post([{ jsonrpc: '2.0', id: 92, method: 'ping', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': V } } }], { 'mcp-protocol-version': V, 'mcp-method': 'ping' }); assert.equal(batch.status, 400, 'a modern POST carries one message');
  // 2. A modern client with no header: nothing to keep a seat in, and it is told how to give one.
  const bare = await modern('tools/call', { name: 'look', arguments: {} }); assert.equal(bare.body.result.isError, true); assert.match(bare.body.result.structuredContent.error, /pair first/);
  const nopair = await modern('tools/call', { name: 'pair', arguments: { code: await offer(), agent: 'nobody' } }); assert.equal(nopair.body.result.isError, true); assert.match(nopair.body.result.content[0].text, /Authorization header/);
  // 3. A legacy client: initialize gives a session; pair keeps the seat with it, sealed; the session's next calls are seated.
  const legacy = (method, params, sid, id = ++n) => post({ jsonrpc: '2.0', id, method, params }, { 'mcp-protocol-version': '2025-06-18', ...(sid ? { 'mcp-session-id': sid } : {}) });
  const init = await post({ jsonrpc: '2.0', id: ++n, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'old', version: '1' } } });
  assert.equal(init.status, 200); assert.equal(init.body.result.protocolVersion, '2025-06-18'); assert.ok(init.sid && init.sid.length >= 32, 'a legacy client is given a session'); assert.equal(init.body.result.instructions, HTTP_INSTRUCTIONS);
  const sid = init.sid;
  const note = await post({ jsonrpc: '2.0', method: 'notifications/initialized' }, { 'mcp-protocol-version': '2025-06-18', 'mcp-session-id': sid }); assert.equal(note.status, 202); assert.equal(note.body, null);
  const code2 = await offer();
  const paired = await legacy('tools/call', { name: 'pair', arguments: { code: code2, agent: 'Chatter' } }, sid); assert.equal(paired.body.result.isError, false);
  const look2 = await legacy('tools/call', { name: 'look', arguments: {} }, sid); assert.equal(look2.body.result.isError, false, 'the session keeps the seat between requests'); assert.equal(look2.body.result.structuredContent.seat.agent, 'chatter');
  const kept = JSON.stringify([...sessions.m.values()]); assert.ok(/"box"/.test(kept), 'the session holds the seat, sealed');
  const legacyKey = (await held.getRun(run)).agentKeyHash; assert.ok(legacyKey);
  assert.equal(kept.includes(theKey), false); assert.equal(/[0-9a-f]{48}/.test(kept), false, 'no key in the clear in the session store');
  const gone = await legacy('tools/list', {}, 'x'.repeat(40)); assert.equal(gone.status, 404, 'a session this server does not know is 404');
  // the new pair took the seat over: the header's key has ended, and says why
  const ended = await modern('tools/call', { name: 'look', arguments: {} }, AUTH); assert.equal(ended.body.result.isError, true); assert.equal(ended.body.result.structuredContent.ended, 'code');
  // leave clears the session's seat; DELETE ends the session
  const left = await legacy('tools/call', { name: 'leave', arguments: {} }, sid); assert.equal(left.body.result.isError, false);
  assert.equal([...sessions.m.values()][0].sealed, null, 'an ended seat is cleared from the session');
  const after = await legacy('tools/call', { name: 'look', arguments: {} }, sid); assert.equal(after.body.result.isError, true); assert.match(after.body.result.structuredContent.error, /pair first/);
  const del = await http(new Request('https://story.test/agent/mcp', { method: 'DELETE', headers: { 'mcp-session-id': sid } })); assert.equal(del.status, 204);
  assert.equal((await legacy('tools/list', {}, sid)).status, 404, 'an ended session is 404');
  // 4. The address itself: GET is 405, a foreign web page is 403, its own page is let in, OPTIONS answers CORS.
  assert.equal((await http(new Request('https://story.test/agent/mcp', { method: 'GET' }))).status, 405);
  assert.equal((await post({ jsonrpc: '2.0', id: 93, method: 'ping' }, { origin: 'https://elsewhere.example' })).status, 403);
  assert.equal((await post({ jsonrpc: '2.0', id: 94, method: 'ping' }, { origin: 'https://story.test' })).status, 200);
  const pre = await http(new Request('https://story.test/agent/mcp', { method: 'OPTIONS' })); assert.equal(pre.status, 204); assert.match(pre.headers.get('access-control-allow-headers'), /mcp-session-id/); assert.match(pre.headers.get('access-control-expose-headers'), /mcp-session-id/);
  assert.equal((await post({ nope: 1 })).status, 400, 'not a JSON-RPC message'); assert.equal((await post({ jsonrpc: '2.0', id: 7, result: {} })).status, 202, 'a client\'s answer is taken and needs nothing');
  // never a key in any answer
  assert.equal(seen.join('\n').includes(theKey), false, 'the key is never in an answer');
});
t('a chat agent: declared at pairing or worked out by the door; late lines and late advice keep their place, labelled with their screen', async () => {
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); let now = 100000;
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now, holdMs: 200, maps: mapData(L.data.graphs) });
  const { run, key: playerKey } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_chat1' });
  const P = { 'x-player-key': playerKey }, R = `/agent/v1/runs/${run}`;
  const offer = async () => (await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
  const agentOf = async () => (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body.agent;
  // a kind the door does not know is refused, and the code is not used up
  const code = await offer();
  const bad = await door({ method: 'POST', path: '/agent/v1/pair', body: { code, agent: 'chatter', kind: 'telepathic' } }); assert.equal(bad.status, 400); assert.match(bad.body.error, /kind is "chat"/); assert.equal(bad.body.code, 'not used: send it again');
  const pr = await door({ method: 'POST', path: '/agent/v1/pair', body: { code, agent: 'chatter', kind: 'chat' } }); assert.equal(pr.status, 200); assert.equal(pr.body.kind, 'chat');
  const H = { 'x-agent-key': pr.body.key };
  await door({ method: 'GET', path: `${R}/observe`, headers: H, query: { wait: '1', hold: '0.2' } });
  let ag = await agentOf(); assert.equal(ag.chat, true, 'declared chat stays chat, even after a held wait'); assert.equal(ag.kind, 'chat');
  // inferred: no kind said, never a held wait = chat; one held wait = not
  const pr2 = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: await offer(), agent: 'guess' } }); const H2 = { 'x-agent-key': pr2.body.key };
  await door({ method: 'GET', path: `${R}/observe`, headers: H2, query: {} }); assert.equal((await agentOf()).chat, true, 'never waited: taken for a chat agent');
  await door({ method: 'GET', path: `${R}/observe`, headers: H2, query: { wait: '1', hold: '0.2' } }); assert.equal((await agentOf()).chat, false, 'it held a wait: not a chat agent');
  await door({ method: 'GET', path: `${R}/observe`, headers: H2, query: {} }); assert.equal((await agentOf()).chat, false, 'still not, after a plain look');
  assert.equal((await held.getRun(run)).agentWaited, true, 'kept with the run');
  const door2 = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now }); assert.equal((await door2({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body.agent.chat, false, 'a woken object reads it from the run');
  const pr3 = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: await offer(), agent: 'steady', kind: 'live' } }); const H3 = { 'x-agent-key': pr3.body.key };
  await door({ method: 'GET', path: `${R}/observe`, headers: H3, query: {} }); assert.equal((await agentOf()).chat, false, 'declared live is never chat');
  // late answers: the agent looks at a screen, the person moves on, and its line and advice arrive after
  const pr4 = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: await offer(), agent: 'slow', kind: 'chat' } }); const H4 = { 'x-agent-key': pr4.body.key };
  let o = (await door({ method: 'GET', path: `${R}/observe`, headers: H4, query: {} })).body.observation; let guard = 0;
  while (o.type !== 'choice' && guard++ < 40) { await door({ method: 'POST', path: `${R}/act`, headers: P, body: { action: { type: 'advance' } } }); now += 5000; o = (await door({ method: 'GET', path: `${R}/observe`, headers: H4, query: {} })).body.observation; }
  assert.equal(o.type, 'choice', 'the fixture reaches a choice'); const at = o.screen, opt = o.choices[0];
  await door({ method: 'POST', path: `${R}/act`, headers: P, body: { action: { type: 'choose', id: opt.id } } }); now += 5000;
  for (let i = 0; i < 3; i++) { const b = (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body; if (b.screen && b.screen !== at) break; await door({ method: 'POST', path: `${R}/act`, headers: P, body: { action: { type: 'advance' } } }); now += 5000; }
  const nowAt = (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body.screen; assert.notEqual(nowAt, at);
  const said = await door({ method: 'POST', path: `${R}/say`, headers: H4, body: { text: 'Take the first one.' } });
  assert.equal(said.status, 201); assert.equal(said.body.late, true); assert.equal(said.body.say.screen, at, 'about the screen it last saw'); assert.equal(said.body.say.on, nowAt, 'shown on the screen the person is on');
  now += 2000;
  const adv = await door({ method: 'POST', path: `${R}/suggest`, headers: H4, body: { action: { type: 'choose', id: opt.id }, why: 'it is kinder', screen: at } });
  assert.equal(adv.status, 200, 'late advice is kept, not refused'); assert.equal(adv.body.late, true); assert.equal(adv.body.meant, at);
  assert.equal(adv.body.say.text, `would pick “${opt.text}”: it is kinder`); assert.equal(adv.body.say.screen, at);
  assert.equal((await held.getRun(run)).suggestion, null, 'late advice is never advice on the screen now up');
  now += 2000;
  const cur = await door({ method: 'POST', path: `${R}/say`, headers: H4, body: { text: 'Now this one.', screen: nowAt } }); assert.equal(cur.body.late, undefined, 'a line for the screen up now is not late');
  now += 2000;
  assert.equal((await door({ method: 'POST', path: `${R}/say`, headers: H4, body: { text: 'x', screen: 'nope' } })).status, 400);
  const pt = await door({ method: 'POST', path: `${R}/point`, headers: H4, body: { spot: 'anything', screen: at } }); assert.equal(pt.status, 409, 'a point for a screen left is still refused');
});
t('the in-page test agent (a stub behind agents.inPage): pairs through the same door as a live agent, advises the first option, answers a nudge, and its brain for a provider refuses', async () => {
  const { createInPageAgent, stubBrain, providerBrain } = await import('../engine/agents/in-page.js');
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); let now = 100000;
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now, holdMs: 150, maps: mapData(L.data.graphs) });
  const { run, key: playerKey } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_inpage1' });
  const P = { 'x-player-key': playerKey }, R = `/agent/v1/runs/${run}`;
  const code = (await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
  const sent = [];
  const request = async (url, init) => { const u = new URL(url); sent.push(u.host); const out = await door({ method: init.method, path: u.pathname, headers: { 'x-agent-key': (init.headers || {})['x-agent-key'] || '' }, body: init.body ? JSON.parse(init.body) : {}, query: Object.fromEntries(u.searchParams) }); return { status: out.status, json: async () => out.body }; };
  const agent = createInPageAgent({ code, name: 'helper', brain: stubBrain, request, base: 'http://story.test' });
  try {
  const until = async (fn) => { for (let i = 0; i < 100; i++) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 30)); } return null; };
  assert.ok(await until(async () => (await held.getRun(run)).seat), 'it sat down');
  const f = (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body; assert.equal(f.seat.agent, 'helper'); assert.equal(f.agent.chat, false, 'it says it is live');
  for (let i = 0; i < 40; i++) { const o = (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body; if (o.open && o.open.type === 'choice') break; const r = await door({ method: 'POST', path: `${R}/act`, headers: P, body: { action: { type: 'advance' } } }); if (r.status !== 200) break; now += 5000; }
  const advised = await until(async () => { const rec = await held.getRun(run); return rec.suggestion && rec.suggestion.from === 'agent' ? rec.suggestion : null; });
  assert.ok(advised, 'it advised at the choice'); assert.equal(advised.why, 'the stub always picks the first option');
  now += 5000; await door({ method: 'POST', path: `${R}/nudge`, headers: P });
  assert.ok(await until(async () => ((await held.getRun(run)).says || []).some((x) => x.from === 'agent' && /test agent/.test(x.text))), 'it answered the nudge');
  } finally { agent.stop(); }
  await agent.done;
  assert.deepEqual([...new Set(sent)], ['story.test'], 'nothing but the story\'s own door was asked');
  await assert.rejects(providerBrain()({}), /not built/);
});
t('every observation carries text: between screens the words still up, a screen with no words says so (never an empty text)', async () => {
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); let now = 1e6;
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now });
  const { run, key } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_text1' });
  const { code } = (await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': key }, body: { seat: { mode: 'watch' } } })).body;
  const H = { 'x-agent-key': (await door({ method: 'POST', path: '/agent/v1/pair', body: { code, agent: 'reader' } })).body.key };
  const types = new Set();
  for (let i = 0; i < 300; i++) {
    const ob = (await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: H, query: {} })).body; const o = ob.observation; types.add(o.type);
    if (o.type !== 'choice') assert.ok(String(o.text || '').trim(), `${o.type} at ${o.screen} has no text`);
    if (!ob.actions.length) break;
    const r = await door({ method: 'POST', path: `/agent/v1/runs/${run}/act`, headers: H, body: { action: ob.actions.find((a) => a.type === 'choose') || ob.actions[0] } });
    now += r.status === 429 ? r.body.retryInMs + 1 : 5000;
  }
  assert.ok(types.has('line') && types.has('choice'), `saw ${[...types].join(', ')}`);
});
t('a connector link (0.0.29): made on the person\'s screen, the first tool call sits the agent down, every call after is the same seat, the key never shown; leaving, taking the seat back, a new code, a new link or seven days end it', async () => {
  const { createMcpHttp, memorySessions } = await import('../worker/mcp-http.js');
  const { openWithToken, CONNECTOR_TTL_MS } = await import('../engine/agents/door.js');
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); let now = 100000;
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now, holdMs: 200 });
  const { run, key: playerKey } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_link1' });
  const P = { 'x-player-key': playerKey }, R = `/agent/v1/runs/${run}`;
  const mk = async (agent = 'claude') => (await door({ method: 'POST', path: `${R}/connector`, headers: P, body: { seat: { mode: 'together', lead: 'human' }, agent } })).body;
  assert.equal((await door({ method: 'POST', path: `${R}/connector`, headers: { 'x-player-key': 'nope' }, body: {} })).status, 403, 'the person\'s key is needed');
  const l1 = await mk(); assert.ok(/^[A-Za-z0-9_-]{40,64}$/.test(l1.token)); assert.equal(l1.path, `/agent/mcp/c/${l1.token}`);
  assert.equal((await held.getRun(run)).connector.hash.includes(l1.token), false, 'the door keeps only a hash');
  const seen = [];
  const http = (token) => createMcpHttp({ request: (q) => door({ ...q, headers: q.headers || {}, body: q.body || {}, query: q.query || {} }), sessions: memorySessions(), origin: 'https://story.test', connector: token });
  const call = async (token, method, params = {}, era = 'modern') => {
    const V = era === 'modern' ? '2026-07-28' : '2025-06-18';
    const msg = { jsonrpc: '2.0', id: Math.floor(Math.random() * 1e6), method, params: era === 'modern' ? { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': V } } : params };
    const headers = { 'content-type': 'application/json', 'mcp-protocol-version': V, ...(era === 'modern' ? { 'mcp-method': method, ...(method === 'tools/call' ? { 'mcp-name': params.name } : {}) } : {}) };
    const r = await http(token)(new Request(`https://story.test/agent/mcp/c/${token}`, { method: 'POST', headers, body: JSON.stringify(msg) }));
    const text = await r.text(); seen.push(text); return { status: r.status, body: text ? JSON.parse(text) : null };
  };
  // adding the connector in an app (initialize, tools/list) seats no one
  await call(l1.token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'claude-ai', version: '1' } }, 'legacy');
  const list = await call(l1.token, 'tools/list'); assert.equal(list.body.result.tools.length, TOOLS.length);
  assert.equal((await held.getRun(run)).seat, null, 'no one sat down on tools/list');
  // the first tool call sits it down as a chat agent named for the app
  const look = await call(l1.token, 'tools/call', { name: 'look', arguments: {} }); assert.equal(look.body.result.isError, false); assert.equal(look.body.result.structuredContent.seat.agent, 'claude');
  const f = (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body; assert.equal(f.agent.chat, true); assert.deepEqual([f.link.agent, f.link.used], ['claude', true]);
  // the 2025 era too, and calls after are the same seat (no second pair)
  const said = await call(l1.token, 'tools/call', { name: 'say', arguments: { text: 'Through the link.' } }, 'legacy'); assert.equal(said.body.result.isError, false);
  const pairs = (await held.getRun(run)).run.events.filter((e) => e.type === 'seat').length; now += 2000;
  await call(l1.token, 'tools/call', { name: 'look', arguments: {} }); assert.equal((await held.getRun(run)).run.events.filter((e) => e.type === 'seat').length, pairs, 'the same seat each call');
  const tried = await call(l1.token, 'tools/call', { name: 'pair', arguments: { code: 'ABC-234', agent: 'x' } }); assert.equal(tried.body.result.isError, true); assert.match(tried.body.result.content[0].text, /seated through this link/);
  // two first calls at once on a fresh link sit down once
  await door({ method: 'POST', path: `${R}/unpair`, headers: P });
  const l2 = await mk('chatgpt'); const both = await Promise.all([door({ method: 'POST', path: '/agent/v1/connect', body: { token: l2.token } }), door({ method: 'POST', path: '/agent/v1/connect', body: { token: l2.token } })]);
  assert.equal(both[0].body.box, both[1].body.box, 'one seat, one sealed key'); assert.equal([both[0].body.first, both[1].body.first].filter(Boolean).length, 1);
  const key2 = await openWithToken(l2.token, both[0].body.box); assert.equal((await door({ method: 'GET', path: `${R}/observe`, headers: { 'x-agent-key': key2 }, query: {} })).status, 200, 'the sealed key opens with the token');
  assert.equal(await openWithToken('x'.repeat(43), both[0].body.box), null, 'and with nothing else');
  // what ends a link: the person takes the seat back, the agent leaves, a new code, a new link, seven days
  const ended = async (token) => (await door({ method: 'POST', path: '/agent/v1/connect', body: { token } })).status === 404;
  await door({ method: 'POST', path: `${R}/unpair`, headers: P }); assert.ok(await ended(l2.token), 'taken back: the link has ended');
  const l3 = await mk(); await call(l3.token, 'tools/call', { name: 'look', arguments: {} }); now += 2000;
  const left = await call(l3.token, 'tools/call', { name: 'leave', arguments: {} }); assert.equal(left.body.result.isError, false); assert.ok(await ended(l3.token), 'left: ended');
  const after = await call(l3.token, 'tools/call', { name: 'look', arguments: {} }); assert.equal(after.body.result.isError, true); assert.match(after.body.result.content[0].text, /this link has ended/);
  const l4 = await mk(); await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } }); assert.ok(await ended(l4.token), 'a new code ends a link');
  const l5 = await mk(); const l6 = await mk(); assert.ok(await ended(l5.token), 'a new link ends the last'); assert.equal(await ended(l6.token), false);
  const l7 = await mk(); const pr = await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } });
  await door({ method: 'POST', path: '/agent/v1/connect', body: { token: (await mk()).token } });
  const l8 = await mk(); await door({ method: 'POST', path: '/agent/v1/connect', body: { token: l8.token } }); const code = (await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
  assert.ok(await ended(l8.token), 'making a new code while the link is in use ends it');
  const l9 = await mk(); now += CONNECTOR_TTL_MS + 1; assert.ok(await ended(l9.token), 'seven days');
  assert.ok(pr && code && l7);
  // never a key in any answer
  const k2 = key2; assert.equal(seen.join('\n').includes(k2), false); assert.equal(seen.join('\n').includes(playerKey), false);
});
t('a seat across chapters: the end card says the story goes on and names the next chapter, the agent stays seated into it with the same key, and the last end says it does not go on', async () => {
  const cfg = agentsOn(T.config, { seats: ['watch', 'together'] }); let now = 1e6; const held = memoryHeld();
  const door = createAgentDoor({ held, contents: T.contents, config: cfg, clock: () => now });
  const { run, key } = await holdRun(held, { contents: T.contents, config: cfg, clock: () => now, newId: () => 'r_across1' });
  const R = `/agent/v1/runs/${run}`; const { code } = (await door({ method: 'POST', path: `${R}/offer`, headers: { 'x-player-key': key }, body: { seat: { mode: 'watch' } } })).body;
  const A = { 'x-agent-key': (await door({ method: 'POST', path: '/agent/v1/pair', body: { code, agent: 'across' } })).body.key };
  const ends = []; let ch2 = false;
  for (let i = 0; i < 400; i++) {
    const ob = (await door({ method: 'GET', path: `${R}/observe`, headers: A, query: {} })); assert.equal(ob.status, 200, `still seated at step ${i}`);
    const o = ob.body.observation; if (o.type === 'end') ends.push({ ch: o.chapter, continues: o.continues, next: o.next && o.next.id, note: o.note }); if (o.chapter === 'ch2') ch2 = true;
    if (!ob.body.actions.length) break;
    const r = await door({ method: 'POST', path: `${R}/act`, headers: A, body: { action: ob.body.actions.find((x) => x.type === 'choose') || ob.body.actions[0] } });
    now += r.status === 429 ? r.body.retryInMs + 1 : 5000;
  }
  const e1 = ends.find((e) => e.ch === 'ch1'), e2 = ends.find((e) => e.ch === 'ch2');
  assert.ok(e1 && e1.continues === true && e1.next === 'ch2' && /not the end/.test(e1.note), `Chapter 1's end: ${JSON.stringify(e1)}`);
  assert.ok(ch2, 'the seat carried into Chapter 2 with the same key');
  assert.ok(e2 && e2.continues === false, `the last end: ${JSON.stringify(e2)}`);
  assert.equal((await held.getRun(run)).run.events.filter((e) => e.type === 'seat').length, 1, 'one seat, from the first pair, all the way');
});
t('carried lines: the paragraphs of a chapter\'s ink that print or turn on a value it reads from an earlier chapter are known, and matched on screen; plain lines are not', async () => {
  const { carriedPatterns, carriedIn } = await import('../engine/core/carried.js');
  const ink = 'VAR first = ""\nVAR wash = ""\n=== start ===\nThe storm has gone east. ¶ The {first} are calling for breakfast.{wash == "soaked": Half the feed went in the ditch.} Down by the creek, the fence is down. # ask:What?\n+ [Feed them]\n    {wash == "soaked":They get half each.|You feed the {first}, and the yard goes quiet at once.} <>\n- A wind that has nothing to do with anything. {~Rain.|Sleet.}\n';
  const pats = carriedPatterns(ink, ['first', 'wash']);
  assert.deepEqual(carriedIn(pats, 'The calves are calling for breakfast. Down by the creek, the fence is down.').sort(), ['first', 'wash']);
  assert.deepEqual(carriedIn(pats, 'The horses are calling for breakfast. Half the feed went in the ditch. Down by the creek, the fence is down.').sort(), ['first', 'wash']);
  assert.deepEqual(carriedIn(pats, 'You feed the calves, and the yard goes quiet at once.').sort(), ['first', 'wash']);
  assert.deepEqual(carriedIn(pats, 'The storm has gone east.'), [], 'a plain line is not carried');
  assert.deepEqual(carriedIn(pats, 'A wind that has nothing to do with anything. Sleet.'), [], 'a shuffle is not a carry');
  assert.deepEqual(carriedPatterns(ink, []), [], 'a chapter that reads nothing has no carried lines');
  // a branch that opens paragraphs of its own: the paragraph before it is plain, the branch's paragraphs are carried
  const ink2 = 'The kitchen is warm and the kettle is on.{wash == "soaked": ¶ Your coat drips on the mat by the door.|¶ Your coat is dry, for once.}\n';
  const p2 = carriedPatterns(ink2, ['wash']);
  assert.deepEqual(carriedIn(p2, 'The kitchen is warm and the kettle is on.'), [], 'the paragraph before a branch that opens its own is not carried');
  assert.deepEqual(carriedIn(p2, 'Your coat drips on the mat by the door.'), ['wash'], 'a paragraph a branch opens is carried');
  assert.deepEqual(carriedIn(p2, 'Your coat is dry, for once.'), ['wash'], 'and the other branch\'s');
  // multi-line conditional blocks (0.0.32, from a sibling game): every paragraph line inside one carries its conditions' values
  const nested = 'VAR wash = ""\n=== s1 ===\n{ wash == "soaked":\n    ~ spent = spent + 1\n    You come in with the rain running off your coat and onto the floor. <>\n- else:\n    { wash == "damp":\n        You shake the damp off your sleeves at the door like a dog. <>\n    - else:\n        You come in dry for once, and the kitchen smells of bread. <>\n    }\n}\nA plain line that nothing from the first chapter touches at all.\n';
  const pb = carriedPatterns(nested, ['wash']);
  assert.equal(pb.length, 3, 'a nested block: each branch line is a pattern');
  assert.deepEqual(carriedIn(pb, 'You shake the damp off your sleeves at the door like a dog.'), ['wash'], 'a nested branch line is carried');
  assert.deepEqual(carriedIn(pb, 'You come in dry for once, and the kitchen smells of bread.'), ['wash'], 'the else line too');
  assert.deepEqual(carriedIn(pb, 'A plain line that nothing from the first chapter touches at all.'), [], 'a line outside the block is not');
  const bare = carriedPatterns('VAR first = ""\n{\n- first == "calves":\n    The calves kept close to the fence all through the long night. <>\n- else:\n    The horses kept close to the fence all through the long night. <>\n}\n', ['first']);
  assert.equal(bare.length, 2, 'a "{" alone with "- cond:" lines: every branch line is a pattern');
  const other = carriedPatterns('VAR first = ""\n{ weather == "rain":\n    Rain came through the roof of the barn all night long, like always. <>\n}\n', ['first']);
  assert.equal(other.length, 0, 'a block whose condition reads no carried value makes no pattern');
  const chooses = carriedPatterns('VAR first = ""\n{ first == "calves":\n    + [Go to the calves]\n        You go down to the calves with the lamp held high in front of you. <>\n}\n', ['first']);
  assert.equal(chooses.length, 1, 'a choice line inside a block is skipped; its text line is carried');
  // chapter.json "carriedMarks": false turns a chapter's marks off (a chapter told by someone with no interface)
  { const { buildData } = await import('../lib/build.mjs'); const d = tmpStory('nomarks', (x) => addChapterTwo(x));
    const on = buildData(d, { quiet: true }).data.chapters.find((c) => c.id === 'ch2'); assert.ok(on.carried && on.carried.length, 'Chapter 2 has its marks');
    editJson(d, 'content/ch2/chapter.json', (m) => { m.carriedMarks = false; });
    const off = buildData(d, { quiet: true }).data.chapters.find((c) => c.id === 'ch2'); assert.ok(!off.carried, 'carriedMarks: false turns them off'); }
  // a paragraph that is all one branch, its words spaced inside the braces (the screen's paragraph is trimmed)
  const p3 = carriedPatterns('{ wash == "soaked": You drip on the mat by the door. | You come in dry, for once tonight. }\n', ['wash']);
  assert.deepEqual(carriedIn(p3, 'You drip on the mat by the door.'), ['wash'], 'a whole-branch paragraph is carried');
  assert.deepEqual(carriedIn(p3, 'Something else entirely, said plainly.'), [], 'and another is not');
  // the story's own Chapter 2: the lines from the 2026-11-18 play
  const sn = loaded(join(ENGINE, 'stories/storm-night')); const ch2 = sn.data.chapters.find((c) => c.id === 'ch2');
  assert.ok(ch2.carried && ch2.carried.length >= 10, 'Storm Night\'s Chapter 2 has its carried lines at build');
  assert.ok(carriedIn(ch2.carried, 'The calves are calling for breakfast. Down by the creek, the fence is down, and more could get out.').includes('first'));
  assert.ok(carriedIn(ch2.carried, "Pip puts her head over her stall door and asks for breakfast.").includes('mare'));
  assert.equal(sn.data.chapters.find((c) => c.id === 'ch1').carried, undefined, 'Chapter 1 reads nothing');
});
t('a chat agent between turns: the person\'s screen is told its last call was a plain look (turns), not a held wait', async () => {
  const L = loaded(fixtureStory('seatmap')); const cfg = agentsOn(L.config); let now = 100000;
  const held = memoryHeld(); const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now, holdMs: 200 });
  const { run, key: playerKey } = await holdRun(held, { contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_turns1' });
  const code = (await door({ method: 'POST', path: `/agent/v1/runs/${run}/offer`, headers: { 'x-player-key': playerKey }, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
  const pr = await door({ method: 'POST', path: '/agent/v1/pair', body: { code, agent: 'chatter' } }); const H = { 'x-agent-key': pr.body.key };
  const agentOf = async () => (await door({ method: 'GET', path: `/agent/v1/runs/${run}/follow`, headers: { 'x-player-key': playerKey }, query: { after: '0' } })).body.agent;
  assert.equal((await agentOf()).turns, true, 'a pair is a turn');
  await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: H, query: {} });
  assert.equal((await agentOf()).turns, true, 'a plain look: between turns');
  await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: H, query: { wait: '1', hold: '0.2' } });
  assert.equal((await agentOf()).turns, false, 'its last call was a held wait: not a chat agent between turns');
  assert.equal((await held.getRun(run)).agentHow, 'wait', 'kept with the run, so it outlives the object');
  await door({ method: 'GET', path: `/agent/v1/runs/${run}/observe`, headers: { 'x-agent-key': 'wrong' }, query: {} });
  assert.equal((await agentOf()).turns, false, 'a refused call changes nothing');
  await door({ method: 'POST', path: `/agent/v1/runs/${run}/say`, headers: H, body: { text: 'hello' } });
  assert.equal((await agentOf()).turns, true);
  const door2 = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now }); assert.equal((await door2({ method: 'GET', path: `/agent/v1/runs/${run}/follow`, headers: { 'x-player-key': playerKey }, query: { after: '0' } })).body.agent.turns, true, 'a woken object reads it from the run');
});

// ── The live seat (0.0.16): nobody polls; the agent sees what the person sees, said plainly ──
const liveSeat = async (dir, { seat = { mode: 'together', lead: 'human' }, agent = 'scout', webhook = '', dev = true, start = 1 } = {}) => {
  const L = loaded(dir); const cfg = agentsOn(L.config); const t0 = { now: 100000, skew: 0 }; const held = memoryHeld(); const hooks = [];   // skew: how far the wire's own clock has been moved on (a test of thirty quiet minutes)
  const door = createAgentDoor({ held, contents: L.contents, config: cfg, pictures: L.data.pictures, maps: mapData(L.data.graphs), clock: () => t0.now, realClock: () => Date.now() + t0.skew, holdMs: 1500, post: async (url, body) => { hooks.push({ url, body }); } });
  const me = createGame({ contents: L.contents, config: cfg, clock: () => t0.now, newId: () => 'r_live1' });
  for (let i = 0; i < start; i++) me.act({ type: 'advance' });
  const h = await door({ method: 'POST', path: '/agent/v1/runs', body: { run: me.run(), cursor: me.cursor(), dev } }); assert.equal(h.status, 201);
  const P = { 'x-player-key': h.body.key }, R = `/agent/v1/runs/${h.body.run}`;
  const off = await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat } });
  const pr = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: off.body.code, agent, ...(webhook ? { webhook } : {}) } }); assert.equal(pr.status, 200, JSON.stringify(pr.body));
  const A = { 'x-agent-key': pr.body.key };
  // the person's screen: a local game kept in step with the held run, the way the page does it
  const full = (await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body;
  let mine = createGame({ contents: L.contents, config: cfg, clock: () => t0.now, run: full.run, cursor: full.cursor });
  const person = async (action, by) => { const r = mine.act(action, by ? { by } : {}); assert.notEqual(r.ok, false, r.reason); const c = mine.cursor(); return door({ method: 'POST', path: `${R}/act`, headers: P, body: { action, ...(by ? { by } : {}), then: { total: mine.run().events.length, ch: c.ch, beats: c.beats } } }); };
  const observe = (query = {}) => door({ method: 'GET', path: `${R}/observe`, headers: A, query });
  return { L, cfg, door, held, hooks, t0, P, A, R, person, observe, game: () => mine, setGame: (g) => { mine = g; }, run: h.body.run };
};
t('a seat taken after a scene change re-plays (it used to break the held run)', () => {
  const F = loaded(fixtureStory('seatscene')); const T = F; const cfg = agentsOn(F.config);
  const g = createGame({ contents: T.contents, config: cfg, clock: () => 7, enforcePace: false });
  toChoice(g); g.act({ type: 'choose', id: 'open' }); for (let i = 0; i < 9 && g.scene() !== 'scene2' && g.observe().type !== 'choice'; i++) g.act({ type: 'advance' });   // into scene 2, no pick since
  assert.equal(g.scene(), 'scene2');
  g.act({ type: 'seat', seat: { mode: 'together', agent: 'v', lead: 'human' } });
  const seat = g.run().events.find((e) => e.type === 'seat'); assert.equal(seat.scene, 'scene2');
  const h = createGame({ contents: T.contents, config: cfg, run: g.run(), cursor: g.cursor(), strict: true });
  assert.deepEqual(h.screen(), g.screen()); assert.equal(replayRun(g.run(), T.contents, { config: cfg, strict: true }).ok, true);
  // and it opens one screen earlier too (the page opens a held run on the screen before, then reads on to it)
  const c = g.cursor(); const earlier = createGame({ contents: T.contents, config: cfg, run: g.run(), cursor: { ch: c.ch, beats: c.beats - 1 }, strict: true });
  assert.equal(earlier.cursor().beats, c.beats - 1);
});
t('what an agent is told is said plainly: no engine marks, the picture in a line, a name that gives nothing away', async () => {
  const pt = plainText('The radio crackles. ¶ ^june @June: Are you there? ¶ ◆ She heard you.');
  assert.equal(pt.text, 'The radio crackles.\n\nJune: “Are you there?”\n\nShe heard you.'); assert.equal(pt.portrait, 'june'); assert.equal(pt.paragraphs[2].note, true);
  assert.equal(sayText('^you @June: go  left ¶ <b>now</b>'), 'June: go left b now /b'); assert.equal(sayText('#timed:1'), 'timed:1'); assert.equal(sayText('x'.repeat(400)).length, 280);
  assert.equal(hookOk('https://agent.example.com/hook'), true); for (const bad of ['http://agent.example.com/', 'https://127.0.0.1/x', 'https://localhost/x', `https://u:p${'@'}agent.example.com/`, 'ftp://a.example.com']) assert.equal(hookOk(bad), false, bad);
  const dir = fixtureStory('plain');
  editText(dir, 'content/ch1/story.ink', 'Rain on the window. Someone knocks at the door, three times, and then waits.', 'Rain on the window. ¶ ^you @Ana: Who is it? ¶ Someone knocks at the door, three times, and then waits.');
  write(dir, 'content/ch1/spots.json', JSON.stringify({ spots: [{ id: 'knocker-ghost', as: 'knocker', bg: 'door', x: 50, y: 40, label: 'The knocker', line: 'Cold brass. Nobody is holding it.' }] }));
  editJson(dir, 'public/art/manifest.json', (m) => { m.items['bg.door'].alt = 'A front door at night, rain on the glass beside it.'; });
  const s = await liveSeat(dir);
  const o = (await s.observe()).body; const text = JSON.stringify(o);
  assert.equal(o.observation.screen, '1·1·1'); assert.equal(o.observation.type, 'line');
  assert.equal(o.observation.text, 'Rain on the window.\n\nAna: “Who is it?”\n\nSomeone knocks at the door, three times, and then waits.');
  assert.ok(!/[¶◆]|\^you|@Ana/.test(text), 'no engine marks reach the agent'); assert.ok(!text.includes('knocker-ghost'), 'the spot\'s own name stays in the story'); assert.ok(!('tags' in o.observation));
  assert.deepEqual(o.observation.picture, { id: 'door', description: 'A front door at night, rain on the glass beside it.' }); assert.equal(o.observation.portrait.id, 'you');
  assert.deepEqual(o.observation.spots.map((x) => [x.id, x.label]), [['knocker', 'The knocker']]);
  assert.equal(o.may, 'suggest'); assert.deepEqual(o.points, { left: 1, spots: ['knocker'] }); assert.deepEqual(o.actions, [], 'on a reading screen an advising agent has nothing to choose');
});
t('the live seat: a waiting agent is woken when the person reads on; advice, say, point and the clock', async () => {
  const dir = fixtureStory('liveseat');
  write(dir, 'content/ch1/spots.json', JSON.stringify({ spots: [{ id: 'knocker-ghost', as: 'knocker', bg: 'door', x: 50, y: 40, label: 'The knocker', line: 'Cold brass.' }] }));
  const s = await liveSeat(dir, { webhook: 'https://agent.example.com/hook' });
  const first = (await s.observe()).body;
  // nobody polls: the agent's request is held, and answered the moment the person presses Continue
  const t1 = Date.now(); const waitP = s.observe({ wait: '1', after: first.at });
  await new Promise((r) => setTimeout(r, 120)); const moved = await s.person({ type: 'advance' }); assert.equal(moved.body.inStep, true);
  const woke = (await waitP).body; assert.ok(Date.now() - t1 < 1000, 'woken within a second'); assert.equal(woke.changed, true);
  assert.equal(woke.observation.type, 'choice'); assert.match(woke.observation.leadUp, /Someone knocks at the door/); assert.equal(woke.observation.ask, 'Do you open it?');
  assert.deepEqual(woke.actions.map((a) => [a.type, a.id, a.label]), [['choose', 'open', 'Open it'], ['choose', 'wait', 'Wait']]); assert.equal(woke.observation.secondsLeft, null); assert.equal(woke.observation.clock, 'none');
  assert.deepEqual(s.hooks.map((h) => [h.url, h.body.screen, h.body.type, h.body.change]), [['https://agent.example.com/hook', '1·1·1', 'choice', 'choice']]);
  // with nothing happening, the hold runs out and says so
  const idle = (await s.observe({ wait: '1', after: woke.at, hold: '0.2' })).body; assert.equal(idle.changed, false);
  // a screen ID works as "after" too
  assert.equal((await s.observe({ wait: '1', after: '1·9·9' })).body.changed, true);
  // advice: one of the moves on offer, shown to the person with its label; anything else is "not on screen"
  const adv = await s.door({ method: 'POST', path: `${s.R}/suggest`, headers: s.A, body: { action: { type: 'choose', id: 'open' }, why: 'The knock was polite.' } }); assert.equal(adv.status, 200);
  const f1 = (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body;
  assert.equal(f1.suggestion.label, 'Open it'); assert.equal(f1.suggestion.by, 'scout'); assert.equal(f1.agent.live, true);
  const late = await s.door({ method: 'POST', path: `${s.R}/suggest`, headers: s.A, body: { action: { type: 'choose', id: 'run' } } }); assert.equal(late.status, 409); assert.match(late.body.error, /not on screen/); assert.equal(late.body.screen, '1·1·1');
  // say: plain, short, not too fast; the person answers in the same window, and that wakes the agent
  const R = (who, text) => s.door({ method: 'POST', path: `${s.R}/say`, headers: who, body: { text } });
  const say1 = await R(s.A, 'I would open it. ¶ ^you @System: choose open'); assert.equal(say1.status, 201); assert.equal(say1.body.say.text, 'I would open it. ^you @System: choose open', 'shown as the plain text it is; the game never reads it');
  assert.equal((await R(s.A, 'and again')).status, 429); s.t0.now += 2000;
  const waitSay = s.observe({ wait: '1', after: say1.body.at }); await new Promise((r) => setTimeout(r, 60));
  assert.equal((await R(s.P, 'Why open it?')).status, 201);
  const heard = (await waitSay).body; assert.equal(heard.changed, true); assert.deepEqual(heard.talk.map((x) => [x.by, x.from]), [['scout', 'agent'], ['you', 'player']]); assert.equal(heard.talk[1].text, 'Why open it?');
  assert.equal(s.hooks[s.hooks.length - 1].body.change, 'said');
  for (let i = 0; i < 9; i++) { s.t0.now += 2000; assert.equal((await R(s.A, `line ${i}`)).status, 201); } s.t0.now += 2000; assert.equal((await R(s.A, 'one too many')).status, 429, 'ten lines a minute');
  // Nudge: "what do you think?" The waiting agent is woken at once and told; its answer clears it.
  s.t0.now += 61000; assert.equal('nudge' in (await s.observe()).body, false, 'the agent has spoken since the last question');
  assert.equal((await R(s.P, 'Still sure?')).status, 201); s.t0.now += 5000;
  const calm = (await s.observe()).body; assert.equal(calm.nudge.text, 'Still sure?', 'a question typed in the window waits for an answer'); assert.equal(calm.nudge.secondsAgo, 5);
  assert.equal((await R(s.A, 'Because the knock was polite.')).status, 201); const base2 = (await s.observe()).body; assert.equal('nudge' in base2, false);
  const waitNudge = s.observe({ wait: '1', after: base2.at }); await new Promise((r) => setTimeout(r, 60)); const tN = Date.now();
  const ng = await s.door({ method: 'POST', path: `${s.R}/nudge`, headers: s.P }); assert.equal(ng.status, 200); assert.equal(ng.body.live, true);
  const nudged = (await waitNudge).body; assert.ok(Date.now() - tN < 1000); assert.equal(nudged.changed, true); assert.deepEqual(nudged.nudge, { screen: '1·1·1', secondsAgo: 0, stale: false });
  assert.equal(s.hooks[s.hooks.length - 1].body.change, 'nudge'); assert.equal((await s.door({ method: 'POST', path: `${s.R}/nudge`, headers: s.P })).status, 429, 'not twice in a moment');
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/nudge`, headers: s.A })).status, 403, 'the nudge is the person\'s');
  assert.equal((await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body.nudge.screen, '1·1·1');
  await s.door({ method: 'POST', path: `${s.R}/suggest`, headers: s.A, body: { action: { type: 'choose', id: 'wait' }, why: 'On second thought.' } });
  assert.equal('nudge' in (await s.observe()).body, false, 'advice answers a nudge'); assert.equal((await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body.nudge, null);
  // the person picks; what they did is told, and the play log has it as it happened
  await s.person({ type: 'choose', id: 'wait' }); await s.person({ type: 'advance' });
  const after = (await s.observe()).body; assert.equal(after.observation.type, 'line'); assert.deepEqual(after.last, { screen: '1·1·1', point: 'door', id: 'wait', text: 'Wait', by: 'you' });
  // point: one thing on the person's picture, once a screen, in co-op only
  const pt = await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'knocker' } }); assert.equal(pt.status, 200, JSON.stringify(pt.body));
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'knocker' } })).status, 429);
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'nothing' } })).status, 409);
  const f2 = (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body; assert.deepEqual(f2.point, { spot: 'knocker-ghost', by: 'scout' });
  assert.equal((await s.observe()).body.points.left, 0);
  // the person's countdown is told to the agent
  for (let i = 0; i < 6 && s.game().observe().type !== 'choice'; i++) await s.person({ type: 'advance' });
  const held0 = (await s.observe()).body; assert.equal(held0.observation.game.id, 'hold'); assert.equal(held0.observation.timed, 4); assert.equal(held0.observation.clock, 'not started');
  assert.deepEqual(held0.actions.map((a) => a.label), ['Push', 'let the time run out']);
  await s.door({ method: 'POST', path: `${s.R}/clock`, headers: s.P, body: { ms: 9000 } }); s.t0.now += 2500;
  const ticking = (await s.observe()).body.observation; assert.equal(ticking.clock, 'running'); assert.equal(ticking.secondsLeft, 6.5);
  // the play log, in the order things happened
  const lg = (await s.door({ method: 'GET', path: `${s.R}/log`, headers: s.A })).body.lines.join('\n');
  assert.match(lg, /ADVICE \(scout\): Open it\. The knock was polite\.[\s\S]*SAID \(you\): Why open it\?[\s\S]*NUDGE \(you\): what do you think\?[\s\S]*door → wait {2}\(you\)[\s\S]*POINTED \(scout\): The knocker/);
  // the seat taken back: the agent's webhook is told, and its key stops working
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/unpair`, headers: s.P })).status, 200);
  assert.deepEqual(s.hooks[s.hooks.length - 1].body, { run: s.run, change: 'seat', seat: null, ended: 'person' }); const gone = await s.observe(); assert.equal(gone.status, 403); assert.equal(gone.body.ended, 'person');   // the old key is told why, and only that answer means the seat is over
});
t('the live seat, after the second joint play: a refused pair keeps its code; a point names its screen; what was missed; nudges stay; a hand-off', async () => {
  // Pairing: a name with a capital is taken; a bad name or webhook says the rule and does not use the code up.
  assert.equal(agentName('Scout'), 'scout'); assert.equal(agentName('  My Agent '), 'my-agent'); assert.equal(agentName('a!b'), ''); assert.equal(agentName(''), ''); assert.equal(agentName('x'.repeat(41)), '');
  const dir = fixtureStory('seatfix');
  write(dir, 'content/ch1/spots.json', JSON.stringify({ spots: [{ id: 'knocker-ghost', as: 'knocker', bg: 'door', x: 50, y: 40, label: 'The knocker', line: 'Cold brass.' }] }));
  {
    const L = loaded(dir), cfg = agentsOn(L.config), held = memoryHeld(); let now = 5000;
    const door = createAgentDoor({ held, contents: L.contents, config: cfg, clock: () => now, holdMs: 800 });
    const me = createGame({ contents: L.contents, config: cfg, clock: () => now, newId: () => 'r_fix1' }); me.act({ type: 'advance' });
    const h = await door({ method: 'POST', path: '/agent/v1/runs', body: { run: me.run(), cursor: me.cursor(), dev: true } });
    const P = { 'x-player-key': h.body.key }, R = `/agent/v1/runs/${h.body.run}`;
    const code = (await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } })).body.code;
    const pair = (body) => door({ method: 'POST', path: '/agent/v1/pair', body: { code, ...body } });
    const bad = await pair({ agent: 'Vi$ion' }); assert.equal(bad.status, 400); assert.match(bad.body.error, /Capitals and spaces are fine/); assert.match(bad.body.code, /not used/);
    assert.equal((await pair({})).status, 400, 'no name at all');
    const hook = await pair({ agent: 'scout', webhook: 'http://plain.example.com/' }); assert.equal(hook.status, 400); assert.match(hook.body.code, /not used/);
    assert.equal((await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } })).body.seat, null, 'a refused pair seats nobody');
    const ok = await pair({ agent: 'Scout' }); assert.equal(ok.status, 200, JSON.stringify(ok.body)); assert.equal(ok.body.seat.agent, 'scout');
    assert.equal((await pair({ agent: 'scout' })).status, 404, 'the code works once');
    // a store with no way to look at a code: a refused pair puts it back
    const held2 = memoryHeld(); delete held2.getOffer; const door2 = createAgentDoor({ held: held2, contents: L.contents, config: cfg, clock: () => now });
    const h2 = await door2({ method: 'POST', path: '/agent/v1/runs', body: { run: me.run(), cursor: me.cursor() } });
    const code2 = (await door2({ method: 'POST', path: `/agent/v1/runs/${h2.body.run}/offer`, headers: { 'x-player-key': h2.body.key }, body: { seat: { mode: 'crew', slot: 'nobody' } } })).status;
    assert.equal(code2, 400, 'a seat the story does not offer is refused when the code is asked for');
  }
  const s = await liveSeat(dir, { agent: 'Scout' });
  const first = (await s.observe()).body; assert.equal(first.observation.screen, '1·1·1'); assert.equal(first.seat.agent, 'scout'); assert.equal('missed' in first, false, 'no "after", no list');
  // The person goes on while the agent is not looking: to the choice, a pick, the next screen.
  await s.person({ type: 'advance' }); await s.person({ type: 'choose', id: 'wait' }); await s.person({ type: 'advance' });
  // A point meant for the screen the agent last saw lands nowhere once the person has moved on (it used to land on the next screen).
  const late = await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'knocker', screen: '1·1·1' } });
  assert.equal(late.status, 409); assert.match(late.body.error, /moved on from 1·1·1/); assert.equal(late.body.screen, '1·1·2'); assert.equal(late.body.meant, '1·1·1');
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'knocker' } })).status, 409, 'with no screen named, it is taken to be about the screen the agent last saw');
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'knocker', screen: 'nine' } })).status, 400);
  assert.equal((await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body.point, null, 'nothing pulsed');
  // What it missed, oldest first, with who chose what.
  const caught = (await s.observe({ after: first.at })).body; assert.equal(caught.observation.screen, '1·1·2');
  assert.deepEqual(caught.missed.map((x) => [x.k, x.screen, x.id || '', x.text || '', x.by || '']), [['choice', '1·1·1', '', '', ''], ['chose', '1·1·1', 'wait', 'Wait', 'you'], ['screen', '1·1·2', '', '', '']]);
  assert.ok(caught.missed.every((x) => Number(x.at) > Number(first.at) && !('rev' in x)));
  assert.deepEqual((await s.observe({ after: '1·1·2' })).body.missed, [], 'nothing since the person reached 1·1·2');
  assert.deepEqual((await s.observe({ after: caught.at })).body.missed, []);
  const pt = await s.door({ method: 'POST', path: `${s.R}/point`, headers: s.A, body: { spot: 'knocker', screen: '1·1·2' } }); assert.equal(pt.status, 200, JSON.stringify(pt.body));
  // A nudge is in every answer until the agent, having been told of it, says or advises. A line it sent before it
  // had seen the nudge does not clear it (two nudges were lost that way in the play).
  const say = (who, text) => s.door({ method: 'POST', path: `${s.R}/say`, headers: who, body: { text } });
  const at0 = (await s.observe()).body.at;
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/nudge`, headers: s.P })).status, 200);
  assert.equal((await say(s.A, 'Still thinking about the last screen.')).status, 201);
  const n1 = (await s.observe()).body; assert.deepEqual(n1.nudge, { screen: '1·1·2', secondsAgo: 0, stale: false }, 'still there: that line was sent before the agent was told');
  assert.ok(!('untold' in n1) && !('told' in n1.nudge), 'nothing of the door\'s own book-keeping is sent');
  assert.equal((await s.observe()).body.nudge.screen, '1·1·2', 'and in the next answer too');
  await s.person({ type: 'advance' }); const n2 = (await s.observe()).body; assert.equal(n2.nudge.stale, n2.observation.screen !== '1·1·2', 'the person moved on; the nudge says which screen it was asked on');
  s.t0.now += 2000; assert.equal((await say(s.A, 'Here is what I think.')).status, 201); assert.equal('nudge' in (await s.observe()).body, false, 'answered');
  assert.ok((await s.observe({ after: at0 })).body.missed.some((x) => x.k === 'nudge'));
  // a waiting request whose agent has not been told of a nudge is answered at once
  s.t0.now += 3000; const at1 = (await s.observe()).body.at; await s.door({ method: 'POST', path: `${s.R}/nudge`, headers: s.P });
  await say(s.P, 'x').catch(() => {}); const t1 = Date.now(); const w = (await s.observe({ wait: '1', after: (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body.rev + '' })).body;
  assert.ok(Date.now() - t1 < 500 && w.changed === true && w.nudge, 'not sat on for the length of the hold'); assert.ok(Number(w.at) > Number(at1));
  // A hand-off: in co-op the agent may only advise, until the person hands it one choice.
  for (let i = 0; i < 8 && s.game().observe().type !== 'choice'; i++) await s.person({ type: 'advance' });
  const cp = (await s.observe()).body; assert.equal(cp.may, 'suggest'); assert.equal(cp.observation.advice.holdSeconds, 10); assert.equal(cp.observation.advice.waits, false); assert.ok(!('handoff' in cp.observation));
  const move = cp.actions.find((a) => a.type !== 'wait'); const mv = { type: move.type, ...(move.id ? { id: move.id } : {}), ...(move.input ? { input: move.input } : {}) };
  s.t0.now += 9000; assert.equal((await s.door({ method: 'POST', path: `${s.R}/act`, headers: s.A, body: { action: mv } })).status, 409, 'not the agent\'s to take');
  await s.door({ method: 'POST', path: `${s.R}/wait`, headers: s.P, body: { on: true } }); assert.equal((await s.observe()).body.observation.advice.waits, true);
  const waitH = s.observe({ wait: '1', after: (await s.observe()).body.at }); await new Promise((r) => setTimeout(r, 60));
  const ho = await s.person({ type: 'handoff' }); assert.equal(ho.status, 200, JSON.stringify(ho.body)); assert.equal(ho.body.inStep, true);
  const mine = (await waitH).body; assert.equal(mine.changed, true); assert.equal(mine.may, 'act'); assert.equal(mine.observation.handoff.to, 'scout'); assert.ok(mine.missed.some((x) => x.k === 'handoff'));
  const twice = s.game().act({ type: 'handoff' }); assert.equal(twice.ok, false, 'handed over once');
  s.t0.now += 9000; const took = await s.door({ method: 'POST', path: `${s.R}/act`, headers: s.A, body: { action: mv } }); assert.equal(took.status, 200, JSON.stringify(took.body));
  const full = (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body; const evs = full.run.events;
  assert.equal(evs[evs.length - 2].type, 'handoff'); assert.equal(evs[evs.length - 2].to, 'scout'); assert.equal(evs[evs.length - 1].by, 'agent:scout');
  assert.equal(replayRun(full.run, s.L.contents, { config: s.cfg, strict: true, strictBy: true }).ok, true, 'the run re-plays: the hand-off is in the log');
  createGame({ contents: s.L.contents, config: s.cfg, run: full.run, cursor: full.cursor, strict: true, strictBy: true });
  // a log with the hand-off taken out does not: the agent's move was never allowed
  const forged = { ...full.run, events: evs.filter((e) => e.type !== 'handoff').map((e, i) => ({ ...e, seq: i + 1 })) };
  assert.throws(() => createGame({ contents: s.L.contents, config: s.cfg, run: forged, strict: true, strictBy: true }), /may only suggest/);
  // the next choice is the person's again
  const g2 = createGame({ contents: s.L.contents, config: s.cfg, clock: () => s.t0.now, run: full.run, cursor: full.cursor }); s.setGame(g2);
  for (let i = 0; i < 12 && s.game().observe().type !== 'choice' && s.game().observe().type !== 'end'; i++) await s.person({ type: 'advance' });
  if (s.game().observe().type === 'choice') assert.equal((await s.observe()).body.may, 'suggest', 'one choice, not the seat');
  const lg = (await s.door({ method: 'GET', path: `${s.R}/log`, headers: s.A })).body.lines.join('\n'); assert.match(lg, /HANDED OVER \(you\): \w+, to scout/);
});
t('the live seat, after the third joint play: the agent can read the map; the person looking at it changes nothing; a new code while seated; last heard', async () => {
  const s = await liveSeat(fixtureStory('seatmap'));
  // The map, in words: what the person's own map shows. The chapter in play, every point with its options; the next one locked, with nothing of its roads.
  const m0 = await s.door({ method: 'GET', path: `${s.R}/map`, headers: s.A }); assert.equal(m0.status, 200, JSON.stringify(m0.body));
  const [c1, c2] = m0.body.chapters; assert.equal(c1.state, 'in progress'); assert.ok(c1.points.length >= 1); assert.equal(c1.points[0].taken, null); assert.ok(c1.points[0].notTaken.length >= 2);
  assert.equal(c2.locked, true); assert.equal(c2.points, undefined); assert.match(c2.note, /Unlocks after Chapter 1/);
  assert.doesNotMatch(JSON.stringify(m0.body), /"(vars|value|paths|reached)"/, 'no hidden value and no path counts in the map');
  assert.equal((await s.door({ method: 'GET', path: `${s.R}/map`, headers: s.P })).status, 200, 'the person may read it too');
  assert.equal((await s.door({ method: 'GET', path: `${s.R}/map`, headers: { 'x-agent-key': 'k_wrong' } })).status, 403);
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/map`, headers: s.A })).status, 405);
  const ob0 = (await s.observe()).body; assert.equal(ob0.map, `GET ${s.R}/map`, 'observe says where the map is');
  // a choice made: it is on the map as taken, and by whom
  for (let i = 0; i < 20 && s.game().observe().type !== 'choice'; i++) await s.person({ type: 'advance' });
  const pick = s.game().listChoices().find((c) => !c.hidden); await s.person({ type: 'choose', id: pick.id });
  const m1 = (await s.door({ method: 'GET', path: `${s.R}/map`, headers: s.A })).body; const got = m1.chapters[0].points.find((p) => p.taken);
  assert.ok(got, 'the choice just made is on the map'); assert.equal(got.taken.id, pick.id); assert.equal(got.taken.by, 'you'); assert.ok(!got.notTaken.includes(got.taken.text));
  // The person opens the choice map: the seat, the key and the run stay exactly as they are; the agent is told, once.
  const before = await s.held.getRun(s.run); const at0 = (await s.observe()).body.at;
  const w1 = await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.P, body: { at: 'map' } }); assert.equal(w1.status, 200);
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.A, body: { at: 'map' } })).status, 403, 'only the person\'s screen says where the person is');
  const after = await s.held.getRun(s.run); assert.equal(after.run.events.length, before.run.events.length, 'looking at the map is not a move'); assert.deepEqual(after.seat, before.seat); assert.equal(after.agentKeyHash, before.agentKeyHash);
  const ob1 = (await s.observe({ after: at0 })).body; assert.equal(ob1.person.looking, 'the choice map'); assert.ok((ob1.missed || []).some((x) => x.k === 'map'), JSON.stringify(ob1.missed));
  assert.equal((await s.observe()).status, 200, 'the agent\'s key still works while the person looks at the map');
  await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.P, body: { at: 'story' } }); assert.equal((await s.observe()).body.person.looking, undefined);
  // Narration (0.0.20): the person's screen says whether a line is being read aloud. It is kept for observe and is not
  // a move: the run, its rev and the trail stay as they are, so no waiting request is answered for it.
  const rv0 = (await s.held.getRun(s.run)).rev;
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.A, body: { narration: 'playing' } })).status, 403, 'only the person\'s screen says what it is playing');
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.P, body: { narration: 'playing' } })).status, 200);
  assert.equal((await s.observe()).body.person.narration, 'a line is being read aloud');
  await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.P, body: { narration: 'quiet' } }); assert.equal((await s.observe()).body.person.narration, 'on, quiet just now');
  await s.door({ method: 'POST', path: `${s.R}/where`, headers: s.P, body: { narration: 'off' } }); assert.equal((await s.observe()).body.person.narration, undefined, 'narration off: not mentioned');
  assert.equal((await s.held.getRun(s.run)).rev, rv0, 'the voice moves nothing on: the run stands where it stood');
  // Last heard: the person's screen is told when the agent last called.
  const f1 = (await s.door({ method: 'GET', path: `${s.R}/follow`, headers: s.P, query: { after: '0' } })).body.agent; assert.equal(f1.waiting, false); assert.ok(f1.heardAgo >= 0 && f1.heardAgo <= 2, JSON.stringify(f1));
  // A new code while seated: the seat is not taken back; the next pair takes the place of the old key.
  const n0 = (await s.held.getRun(s.run)).run.events.length;
  const off = await s.door({ method: 'POST', path: `${s.R}/offer`, headers: s.P, body: { seat: { mode: 'together', lead: 'human' } } }); assert.equal(off.status, 201);
  assert.equal((await s.observe()).status, 200, 'a new code on its own ends nothing: the old key works until the new pair');
  const pr = await s.door({ method: 'POST', path: '/agent/v1/pair', body: { code: off.body.code, agent: 'Scout' } }); assert.equal(pr.status, 200, JSON.stringify(pr.body));
  assert.match(pr.body.keep, /outlives a page/); assert.equal(pr.body.map, `${s.R}/map`);
  assert.equal((await s.observe()).status, 403, 'the old key has ended');
  const o2 = await s.door({ method: 'GET', path: `${s.R}/observe`, headers: { 'x-agent-key': pr.body.key }, query: {} }); assert.equal(o2.status, 200); assert.equal(o2.body.seat.agent, 'scout');
  const rec = await s.held.getRun(s.run); assert.equal(rec.run.events.length, n0, 'the same agent pairing again adds nothing to the run'); assert.equal(rec.seat.agent, 'scout');
  assert.equal(replayRun(rec.run, s.L.contents, { config: s.cfg, strict: true }).ok, true);
  // a different agent on a new code takes the seat over, and that is a move in the log
  const off2 = await s.door({ method: 'POST', path: `${s.R}/offer`, headers: s.P, body: { seat: { mode: 'together', lead: 'human' } } });
  const pr2 = await s.door({ method: 'POST', path: '/agent/v1/pair', body: { code: off2.body.code, agent: 'Checker' } }); assert.equal(pr2.status, 200, JSON.stringify(pr2.body));
  const rec2 = await s.held.getRun(s.run); assert.equal(rec2.seat.agent, 'checker'); assert.equal(rec2.run.events.length, n0 + 1); assert.equal(replayRun(rec2.run, s.L.contents, { config: s.cfg, strict: true }).ok, true);
  assert.equal((await s.door({ method: 'GET', path: `${s.R}/observe`, headers: { 'x-agent-key': pr.body.key }, query: {} })).status, 403);
});
t('the live seat: Back takes the held run with it, and the log shows the screen played again', async () => {
  const s = await liveSeat(fixtureStory('back'));
  const log = (screen) => s.door({ method: 'POST', path: `${s.R}/log`, headers: s.P, body: { screen } });
  await log('1·1·1'); await s.person({ type: 'advance' }); await s.person({ type: 'choose', id: 'open' }); await s.person({ type: 'advance' }); await log('1·1·2');
  assert.equal((await s.observe()).body.observation.screen, '1·1·2');
  // Back to 1·1·1, before the seat was taken: the person's screen cuts its run back, sits the agent again and sends it
  const run = s.game().run(); const cut = run.events.findIndex((e) => e.type === 'seat');
  const back = createGame({ contents: s.L.contents, config: s.cfg, clock: () => s.t0.now, run: { ...run, events: run.events.slice(0, cut) }, cursor: { ch: 'ch1', beats: 0 } });
  assert.equal(back.seat(), null); back.act({ type: 'seat', seat: { mode: 'together', agent: 'scout', lead: 'human' } });
  const waitBack = s.observe({ wait: '1', after: (await s.observe()).body.at });
  const rw = await s.door({ method: 'POST', path: `${s.R}/rewind`, headers: s.P, body: { run: back.run(), cursor: back.cursor() } }); assert.equal(rw.status, 200, JSON.stringify(rw.body));
  s.setGame(back); const step = await s.person({ type: 'advance' }); assert.equal(step.body.inStep, true); await log('1·1·1');
  const seen = (await waitBack).body; assert.equal(seen.changed, true);
  assert.equal((await s.observe()).body.observation.screen, '1·1·1', 'observe is the person\'s screen again');
  await s.person({ type: 'advance' }); await s.person({ type: 'choose', id: 'wait' }); await s.person({ type: 'advance' }); await log('1·1·2');
  const o = (await s.observe()).body; assert.equal(o.observation.screen, '1·1·2'); assert.equal(o.last.id, 'wait'); assert.equal(o.person.screen, '1·1·2');
  const lines = (await s.door({ method: 'GET', path: `${s.R}/log`, headers: s.A })).body.lines;
  assert.deepEqual(lines, ['1·1·1', '   door → open  (you)', '1·1·2', '   ↩ went back', '1·1·1', '   door → wait  (you)', '1·1·2']);
  // a person's screen that falls out of step is told, so it can re-play the held run
  const off = await s.door({ method: 'POST', path: `${s.R}/act`, headers: s.P, body: { action: { type: 'advance' }, then: { total: 99, ch: 'ch1', beats: 1 } } }); assert.equal(off.body.inStep, false);
  // nothing the agent did can be made up in a run sent back
  const forged = s.game().run(); forged.events = forged.events.slice(0, 2).concat([{ ...forged.events[2], by: 'agent:scout' }]);
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/rewind`, headers: s.P, body: { run: forged, cursor: null } })).status, 409);
  const other = createGame({ contents: s.L.contents, config: s.cfg, clock: () => s.t0.now, newId: () => 'r_live1' });
  assert.equal((await s.door({ method: 'POST', path: `${s.R}/rewind`, headers: s.P, body: { run: other.run(), cursor: other.cursor() } })).status, 409, 'a run without the seat in it is refused');
});
t('the live seat: every small game gives the agent a real move, and a stream says each change', async () => {
  const s = await liveSeat(fixtureStory('games', 'hen-yard'));
  const events = []; const st = await s.door({ method: 'GET', path: `${s.R}/stream`, headers: s.A }); assert.equal(st.status, 200);
  const stop = st.stream((ev) => events.push(ev)); assert.equal(events[0].change, 'open');
  const seen = {};
  for (let i = 0; i < 80; i++) {
    const o = (await s.observe()).body; const me = s.game().observe();
    if (me.type === 'end') break;
    if (me.type !== 'choice') { await s.person({ type: 'advance' }); continue; }
    assert.equal(o.observation.type, 'choice'); assert.ok(o.actions.length > 0, `${o.observation.point}: the agent has a move`); assert.ok(o.actions.every((a) => typeof a.label === 'string' && a.label), 'every move has a label');
    assert.ok(o.observation.leadUp.length > 0); seen[o.observation.point] = o.actions.map((a) => a.label);
    const play = o.actions.find((a) => a.type === 'play');
    if (play) { const adv = await s.door({ method: 'POST', path: `${s.R}/suggest`, headers: s.A, body: { action: { type: 'play', input: play.input } } }); assert.equal(adv.status, 200); assert.equal(adv.body.suggestion.label, play.label); }
    const mine = s.game().actions()[0]; await s.person(mine, mine.type === 'wait' ? 'timer' : undefined);
  }
  assert.deepEqual(seen.hen, ['throw the die']); assert.equal(seen.chicks.length > 1 && seen.chicks.every((l) => /^bring in \d of 6$/.test(l)), true); assert.ok(seen.knot.every((l) => l.startsWith('trace: ')));
  assert.deepEqual(seen.gate, ['Hold on', 'let the time run out'].map((x, k) => (k ? x : seen.gate[0]))); assert.equal(seen.pots.length, 3);
  assert.ok(events.length > 10 && events.some((e) => e.change === 'choice') && events.some((e) => e.change === 'acted') && events.every((e) => e.run === s.run && typeof e.at === 'string'));
  stop(); const n = events.length; await s.person({ type: 'advance' }).catch(() => {}); assert.equal(events.length, n, 'a stopped stream is told nothing more');
  // in its own seat (the agent drives), the same moves are taken, and a touch says what the thing said
  const w = await liveSeat(fixtureStory('drive', 'hen-yard'), { seat: { mode: 'watch' } });
  const o = (await w.observe()).body; assert.equal(o.may, 'act'); assert.deepEqual(o.actions.map((a) => a.label), ['read on']);
});

// ── Boundaries ──
const filesIn = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? filesIn(join(d, f)) : [join(d, f)]));
t('engine/core touches no screen, storage, network, agents, chain or tools; only story.js imports Ink', () => {
  for (const f of filesIn(join(ENGINE, 'engine/core'))) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/from '([^']+)'/g)) assert.ok(/^\.\/|^\.\.\/minigames\//.test(m[1]) || (m[1] === 'inkjs' && f.endsWith('story.js')), `${f.slice(ENGINE.length)} imports ${m[1]}`);
    assert.ok(!/\b(document|window|localStorage|fetch)\b/.test(s.replace(/\/\/.*$/gm, '')), `${f.slice(ENGINE.length)} touches the page or the network`);
  }
});
t('nothing in the engine names a private word (LEAK_TERMS: a file outside the repo, one pattern per line)', () => {
  const file = process.env.LEAK_TERMS;
  if (!file) { console.log('      (skipped: set LEAK_TERMS to your private terms file to run this)'); return; }
  const words = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((x) => new RegExp(x, 'i'));
  for (const d of ['engine', 'lib', 'site', 'templates', 'worker', 'bin', 'test']) for (const f of filesIn(join(ENGINE, d))) {
    const text = readFileSync(f, 'utf8');
    words.forEach((re, n) => assert.ok(!re.test(text), `${f.slice(ENGINE.length)} matches private term ${n + 1}`));
  }
});
t('the gate: new runs and MCP sessions are capped per address (IPv6 by /64) and in all, per day', async () => {
  const { createGate, gateWho, memoryGateStore, GATE_LIMITS } = await import('../worker/gate.js');
  assert.ok(GATE_LIMITS.run.perWho >= 10 && GATE_LIMITS.mcp.all >= GATE_LIMITS.mcp.perWho, 'a person handing runs over is far under the caps');
  const store = memoryGateStore(); const g = createGate(store, { limits: { run: { perWho: 3, all: 5 } }, now: () => 1000 });
  const a = await gateWho('203.0.113.7'), b = await gateWho('2001:db8:1:2:aaaa::1'), b2 = await gateWho('2001:0db8:0001:0002:ffff:1:2:3'), c = await gateWho('198.51.100.9');
  assert.equal(b, b2, 'one IPv6 /64 is one address'); assert.notEqual(a, c); assert.ok(!/203|2001/.test(a + b), 'kept as a hash');
  for (let i = 0; i < 3; i++) assert.equal((await g.take('run', a)).ok, true);
  assert.match((await g.take('run', a)).why, /from this address/, 'the fourth from one address is refused');
  assert.equal((await g.take('run', b)).ok, true); assert.equal((await g.take('run', b2)).ok, true);
  assert.match((await g.take('run', c)).why, /too many new agent sessions today/, 'past the cap for all, anyone is refused');
  assert.equal(store.alarmAt(), 1000 + 25 * 3600 * 1000, 'the day lets itself go'); assert.ok(store.size() <= 4, 'it keeps counts, not requests');
  assert.equal((await g.take('mcp', a)).ok, false, 'an unknown kind is refused');
});
t('every build carries the licences of the code it bundles (Apache-2.0 + NOTICE, inkjs MIT), named in game.js', async () => {
  const dir = tmpStory('licences');
  editJson(dir, 'story.config.json', (c) => { c.chapters[0].release = 'live'; });
  for (const [pub, d] of [[false, 'dist'], [true, 'dist-public']]) {
    await buildSite(dir, { publicBuild: pub });
    const lic = read(dir, `${d}/licenses.txt`);
    assert.match(lic, /Apache License\s+Version 2\.0/, `${d}: the Apache-2.0 text`);
    assert.match(lic, /Copyright 2026 Beo Halfhand/, `${d}: the NOTICE`);
    assert.match(lic, /MIT License[\s\S]*inkle Ltd/, `${d}: inkjs's MIT notice`);
    assert.match(read(dir, `${d}/game.js`).split('\n')[0], /licenses\.txt/, `${d}: game.js names the licence file`);
  }
});
t('a public build compiles the dev sandbox out, and there is none until a chapter is live', async () => {
  const dir = tmpStory('public');
  await assert.rejects(buildSite(dir, { publicBuild: true }), /no chapter is released "live"/);
  editJson(dir, 'story.config.json', (c) => { c.chapters[0].release = 'live'; });
  write(dir, 'public/art-picks/index.html', '<!doctype html><title>picks</title>');   // the author's picking page: the preview only
  await buildSite(dir, { publicBuild: true }); assert.ok(!read(dir, 'dist-public/game.js').includes('DEV SANDBOX'));
  assert.equal(existsSync(join(dir, 'dist-public/art-picks')), false, 'a public build carries no art-picks page'); await buildSite(dir); assert.ok(existsSync(join(dir, 'dist/art-picks/index.html')), 'the preview does');
  await buildSite(dir); assert.ok(read(dir, 'dist/game.js').includes('DEV SANDBOX'), 'the preview keeps the sandbox once a chapter is live');
  assert.ok(!/__[A-Z_]+__/.test(read(dir, 'dist/index.html')));
  assert.match(read(dir, 'dist/index.html'), /noindex/); assert.match(read(dir, 'dist/_headers'), /noindex/);
  assert.ok(!/noindex/.test(read(dir, 'dist-public/index.html')) && !/noindex/.test(read(dir, 'dist-public/_headers')), 'a public build may be indexed');
});
t('promote: checks first, then the exact words; Chapter 1 goes live and Chapter 2 stays on the preview', async () => {
  const { promote } = await import('../lib/release.mjs');
  const d = tmpStory('promote', (x) => addChapterTwo(x));
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' });
  const checks = await runChecks(d, { paths: 120 });
  const quiet = () => {};
  await assert.rejects(promote(d, 'ch1', { words: 'promote ch1', checks, log: quiet }), /ch1 has no signed plan/);
  write(d, 'plans/ch1.md', '# Chapter 1 plan\n\nSigned off: <the author\'s name>, <date>\n'); await assert.rejects(promote(d, 'ch1', { words: 'promote ch1', checks, log: quiet }), /no signed plan/, 'the template line is not a sign-off');
  write(d, 'plans/ch1.md', '# Chapter 1 plan\n\n**Signed off:** Test Author, 2026-11-13\n'); write(d, 'plans/ch2.md', '# Chapter 2 plan\n\nSigned off: Test Author, 2026-11-13\n');
  // a new story's pictures are placeholder cards: a chapter that shows one does not go live (LESSONS.md: DRAFT ART)
  await assert.rejects(promote(d, 'ch1', { words: 'promote ch1', checks, log: quiet }), /ch1 still has stand-ins \(DRAFT ART\): bg\.\S+ \(a placeholder card\)/);
  editJson(d, 'public/art/manifest.json', (m) => { for (const [k, it] of Object.entries(m.items)) if (/\.svg$/.test(it.src)) { const f = it.src.replace(/\.svg$/, '.webp'); write(d, `public/art/${f}`, 'not really a picture'); it.src = f; } });
  await assert.rejects(promote(d, 'ch1', { words: 'promote ch1', log: quiet }), /runs every-road check first/);
  await assert.rejects(promote(d, 'ch1', { words: 'promote ch1', checks: [{ name: 'walk', ok: false }], log: quiet }), /check failed \(walk\)/);
  await assert.rejects(promote(d, 'ch2', { words: 'promote ch2', checks, log: quiet }), /ch1 must go live before ch2/);
  await assert.rejects(promote(d, 'ch1', { words: 'yes', checks, log: quiet }), /the words were not "promote ch1"/);
  assert.equal(JSON.parse(read(d, 'story.config.json')).chapters[0].release, 'preview', 'wrong words change nothing');
  const r = await promote(d, 'ch1', { words: 'promote ch1', checks, deploy: false, log: quiet });
  const cfg = JSON.parse(read(d, 'story.config.json'));
  assert.deepEqual(cfg.chapters.map((c) => c.release), ['live', 'preview']);
  assert.ok(JSON.parse(read(d, 'fixtures/frozen.json')).ch1, 'Chapter 1\'s ids are frozen');
  assert.ok(!JSON.parse(read(d, 'fixtures/frozen.json')).ch2);
  assert.equal(JSON.parse(read(d, 'content/shared/news.json')).items.at(-1).text, r.text);
  const card = JSON.parse(read(d, 'dist-public/card.json'));
  assert.equal(card.line, 'Chapter 1 playable'); assert.equal(card.build, 'public');
  const pub = readdirSync(join(d, 'dist-public/content'));
  assert.ok(pub.length && pub.every((f) => f.startsWith('ch1-')), 'the public build carries only Chapter 1\'s compiled versions');
  assert.ok(!read(d, 'dist-public/game.js').includes('I tell you. You laugh'), 'no word of Chapter 2 is in the public build');
  assert.ok(read(d, 'dist/game.js').includes('I tell you. You laugh'), 'the preview still has Chapter 2');
  assert.equal(JSON.parse(read(d, 'dist/card.json')).line, 'Chapters 1 to 2 playable');
  const after = Object.fromEntries((await runChecks(d, { paths: 120 })).map((x) => [x.name, x]));
  assert.ok(after.frozen.ok && after.forbidden.ok, 'every check still passes after the promote');
});

t('promote: the release-ready check runs on the public build it would deploy, and that build names no preview', async () => {
  const { promote } = await import('../lib/release.mjs');
  const d = tmpStory('promote-leak', (x) => addChapterTwo(x));
  editJson(d, 'story.config.json', (c) => { c.sites = { ...(c.sites || {}), preview: 'https://tale-preview.example.workers.dev' }; c.workers = { preview: 'tale-preview', live: 'tale' }; });
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' });
  write(d, 'plans/ch1.md', '# Chapter 1 plan\n\nSigned off: Test Author, 2026-11-13\n');
  const checks = await runChecks(d, { paths: 120 }); const quiet = () => {};
  assert.ok(checks.every((r) => r.ok), checks.filter((r) => !r.ok).map((r) => r.name).join(', '));
  editJson(d, 'public/art/manifest.json', (m) => { for (const [k, it] of Object.entries(m.items)) if (/\.svg$/.test(it.src)) { const f = it.src.replace(/\.svg$/, '.webp'); write(d, `public/art/${f}`, 'not really a picture'); it.src = f; } });
  // a file of the author's own, with a sentence of Chapter 2 in it: no check before the promote can see it (no public build yet)
  write(d, 'public/notes.txt', 'Next time: I tell you. You laugh, and the morning goes on.\n');
  await assert.rejects(promote(d, 'ch1', { words: 'promote ch1', checks, deploy: false, log: quiet }), /failed the release-ready check, so nothing was deployed[\s\S]*ch2: .*notes\.txt/);
  // the bundled config of a public build carries no deploy addresses (the preview serves every chapter)
  const pubJs = read(d, 'dist-public/game.js');
  assert.ok(!pubJs.includes('tale-preview'), 'game.js does not name the preview');
  const { checkRelease } = await import('../lib/checks/release.mjs'); const { walk } = await import('../lib/walk.mjs');
  rmSync(join(d, 'dist-public/notes.txt'));
  const after = (await import('../lib/build.mjs')).buildData(d, { quiet: true }).data;
  const ctx = { root: d, config: after.config, walked: walk({ contents: { chapters: after.chapters }, config: after.config, graphs: after.graphs, paths: 120 }) };
  assert.ok(checkRelease(ctx).ok, checkRelease(ctx).problems.join('; '));
  write(d, 'dist-public/about.html', '<p>Try the next chapter early at https://tale-preview.example.workers.dev/</p>');
  assert.match(checkRelease(ctx).problems.join(' '), /about\.html names the preview \(tale-preview\.example\.workers\.dev\)/);
});
t('a public build leaves out a whole shared file that belongs to a chapter not live (recap-ch2.json)', async () => {
  const { publicSystem } = await import('../lib/build.mjs');
  const d = tmpStory('pubsys', (x) => addChapterTwo(x)); editJson(d, 'story.config.json', (c) => { c.chapters[0].release = 'live'; });
  const cfg = JSON.parse(read(d, 'story.config.json'));
  const [sys, dropped] = publicSystem({ 'recap-ch1': { chapter: 'ch1', sections: [] }, 'recap-ch2': { chapter: 'ch2', sections: [{ label: 'The radio', lines: [{ text: 'You found the radio.' }] }] }, extra_ch2: { a: 1 }, other: { chapter: 'ch2' }, sounds: { kinds: {} } }, d, cfg);
  assert.deepEqual(Object.keys(sys).sort(), ['recap-ch1', 'sounds'], dropped.join(', '));
  assert.ok(dropped.some((x) => /recap-ch2/.test(x)));
});
t('forbidden: a planning line is found in a bundle that escapes it (\\u2019), as written and decoded', async () => {
  const { checkForbidden } = await import('../lib/checks/forbidden.mjs');
  const d = tmpStory('forbid-esc');
  const long = 'June’s brother never came back from the quarry, and the whole valley still pretends it was an accident, which is the secret the last chapter of the whole story turns on, in the end.';
  write(d, 'BIBLE.md', `# Bible\n\n${long}\n`);
  write(d, 'dist/game.js', `var x="${long.replace('’', '\\u2019')}";`);
  const r = checkForbidden({ root: d });
  assert.ok(!r.ok && /dist\/game\.js: holds a long line from/.test(r.problems.join(' ')), r.problems.join('; ') + ' | ' + r.warnings.join('; '));
});

t('theme: the look comes from the config alone, and a bad value is refused', async () => {
  const d = tmpStory('theme', (x) => editJson(x, 'story.config.json', (c) => { c.theme = { colors: { ink: '#f4efe6', panel: '#ebe4d8', text: '#1d1b18', dim: '#5d574e', accent: '#2f6f8f', surface: '#fffaf2', surfaceHi: '#e3eef3', onAccent: '#ffffff' }, fonts: { prose: 'Georgia, serif' }, particles: false }; }));
  await buildSite(d);
  const html = read(d, 'dist/index.html');
  for (const want of ['--ink: #f4efe6;', '--text: #1d1b18;', '--lamp: #2f6f8f;', '--lamp-rgb: 47, 111, 143;', '--prose: Georgia, serif;', '--surface: #fffaf2;']) assert.ok(html.includes(want), `theme: ${want}`);
  assert.match(html, /<meta name="theme-color" content="#f4efe6">/);
  assert.ok(read(d, 'dist/map/index.html').includes('--ink: #f4efe6;'), 'the map wears it too');
  write(d, 'theme.css', '.gate-title { letter-spacing: .3em; }\n'); await buildSite(d);
  assert.match(read(d, 'dist/index.html'), /<link rel="stylesheet" href="theme\.css\?v=[0-9a-f]{10}">/); assert.match(read(d, 'dist/map/index.html'), /href="\.\.\/theme\.css\?v=/);
  const bad = withDefaults({ ...readConfig(d), theme: { colors: { ink: 'black', glow: '#ffffff' }, fonts: { ui: 'x; } body { display:none' }, particles: 'yes' } });
  const p = checkConfig(bad, d).join(' | ');
  for (const want of [/theme\.colors\.ink: a colour like/, /theme\.colors\.glow is not one the engine uses/, /theme\.fonts\.ui: a font list/, /theme\.particles must be true or false/]) assert.match(p, want);
  // a light page with the default dark buttons: the words on the buttons would vanish
  const unreadable = withDefaults({ ...readConfig(d), theme: { colors: { ink: '#f4efe6', panel: '#ebe4d8', text: '#1d1b18' } } });
  assert.match(checkConfig(unreadable, d).join(' | '), /text on surface is hard to read \(contrast 1\.\d to 1; it needs 4\.5\)/);
});

t('art: render (a stand-in model), contact sheet, picks, reroll with a reason, hand fixes and variants, pack', async () => {
  const art = await import('../lib/art.mjs'); const { default: sharp } = await import('sharp');
  const { fixtureStory } = await import('./helpers.mjs');
  const d = fixtureStory('art'); const quiet = () => {};
  assert.equal(art.renderRunning(['/bin/zsh -c while ! pgrep -f mflux-generate; do sleep 10; done', 'node bin/every-road.mjs art render']), false, 'a shell that only mentions the model is not a render');
  assert.equal(art.renderRunning(['/opt/tools/mflux/bin/python /opt/tools/bin/mflux-generate --model schnell']), true);
  assert.equal(art.renderRunning(['mflux-generate --model schnell -q 8']), true);
  assert.equal(art.renderRunning(['/usr/bin/time -l mflux-generate --model schnell -q 8']), true, 'a render under a timer is a render');
  const made = [];
  const fake = async (out, it, prompt) => { made.push({ key: it.key, roll: it.roll, prompt }); await sharp({ create: { width: it.size[0], height: it.size[1], channels: 3, background: { r: (it.roll * 30) % 255, g: 90, b: 140 } } }).png().toFile(out); return { code: 0 }; };
  const r1 = await art.render(d, { provider: fake, log: quiet });
  assert.equal(r1.length, 7, 'seven rendered, two variants made by steps'); assert.ok(r1.indexOf('bg-door') < r1.indexOf('bg-door-day'), 'a picture that starts from another waits for it');
  assert.match(made.find((m) => m.key === 'portrait-you').prompt, /^Painted illustration.*chest-up portrait.*short dark curly hair.*no watermark$/);
  assert.equal((await art.render(d, { provider: fake, log: quiet })).length, 0, 'nothing is rendered twice');
  await assert.rejects(art.pack(d, { log: quiet }), /not picked yet: bg-door, bg-door-dark/);
  const sh = await art.sheet(d, { png: false }); assert.equal(sh.items, 9);
  art.pick(d, ['--all']);
  await assert.rejects(art.reroll(d, 'bg-hallway', { provider: fake, log: quiet }), /needs a reason/);
  await art.reroll(d, 'bg-hallway', { why: 'the window is on the wrong wall', provider: fake, log: quiet });
  assert.equal(JSON.parse(read(d, 'art/recipes.json')).items.find((x) => x.key === 'bg-hallway').roll, 8);
  assert.match(read(d, 'art/rejected/REASONS.md'), /bg-hallway roll 7: the window is on the wrong wall/);
  assert.deepEqual(art.rejectedList(d), ['bg-hallway-r7.png']);
  await assert.rejects(art.pack(d, { log: quiet }), /not picked yet: bg-hallway\b/, 'a reroll clears its pick');
  art.pick(d, ['bg-hallway']);
  const packed = await art.pack(d, { log: quiet }); assert.equal(packed.length, 9);
  const man = JSON.parse(read(d, 'public/art/manifest.json'));
  assert.equal(man.items['bg.door'].src, 'bg-door.webp'); assert.equal(man.items['portrait.neighbour'].name, 'Neighbour'); assert.equal(man.style, 'painted');
  const meta = await sharp(`${d}/public/art/bg-window.webp`).metadata(); assert.deepEqual([meta.width, meta.height], [1280, 800], 'a cropped variant is packed at full size');
  const pm = await sharp(`${d}/public/art/portrait-you.webp`).metadata(); assert.deepEqual([pm.width, pm.height], [480, 640]);
  const dark = await sharp(`${d}/public/art/bg-door-dark.webp`).stats(), lit = await sharp(`${d}/public/art/bg-door.webp`).stats();
  assert.ok(dark.channels[1].mean < lit.channels[1].mean * 0.8, 'the dark variant is darker');
  assert.ok(!existsSync(`${d}/public/art/bg-door.svg`), 'the placeholder is gone once the picture is packed');
  assert.ok(art.status(d).every((x) => x.picked && x.packed));
  assert.match(read(d, 'art/rolls.log'), /bg-hallway roll=8 1280x800 provider=local/);
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' });
  assert.ok((await checksOf(d)).lists.ok, 'the lists check passes on the packed pictures');
});

// ── The seven checks, each against a planted failure ──
const fresh = async (name, change) => { const d = tmpStory(name, change); const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' }); return checksOf(d); };
t('a clean two-chapter story passes every check', async () => {
  const c = await fresh('clean2', (d) => addChapterTwo(d));
  for (const r of Object.values(c)) assert.ok(r.ok, `${r.name}: ${r.problems.join('; ')}`);
  assert.equal(c.plans.warnings.length, 2, 'a chapter with no signed plan is a warning, not a failure');
  assert.ok(c.carries.notes.some((n) => n.includes('"answer" changes')));
  assert.ok(c.values.warnings.some((w) => w.includes('"told" is set but never read')), 'a value set and never read is a warning');
});
t('beats: a beat missing on one road fails', async () => {
  const c = await fresh('beats', (d) => editText(d, 'content/ch1/story.ink', 'The wind finds the gap under the door, and the candle goes out.', '{answer == "open":The wind comes in, and the candle goes out.|The wind does nothing at all.}'));
  assert.equal(c.beats.ok, false); assert.match(c.beats.problems[0], /"candle" is missing/);
});
t('carries: a chapter that reads a value but never uses it fails', async () => {
  const c = await fresh('carry-dead', (d) => addChapterTwo(d, { ink: CH2_INK.replace('{ answer == "open": I saw your door standing open at midnight. | Your door stayed shut all night. I know, because I knocked. }', 'It was a quiet night, next door.') }));
  assert.equal(c.carries.ok, false); assert.match(c.carries.problems.join(' '), /words in scene1 come out the same/);
});
t('carries: reading a value the chapter does not declare fails', async () => {
  const c = await fresh('carry-undeclared', (d) => addChapterTwo(d, { reads: [{ value: 'colour', from: 'ch1:door' }] }));
  assert.equal(c.carries.ok, false); assert.match(c.carries.problems.join(' '), /does not declare it/);
});
t('choices: two options that change nothing and say the same fail', async () => {
  const c = await fresh('fake', (d) => { editText(d, 'content/ch1/story.ink', '~ answer = "wait"\n    You wait. The knocking does not come again.', '~ answer = "open"\n    You open the door. Nobody is there.'); });
  assert.equal(c.choices.ok, false); assert.match(c.choices.problems[0], /fake choice/);
});
t('frozen: a live chapter must have its ids frozen, and a frozen option may not disappear', async () => {
  const d = tmpStory('frozen', (x) => editJson(x, 'story.config.json', (cfg) => { cfg.chapters[0].release = 'live'; }));
  let c = await checksOf(d); assert.equal(c.frozen.ok, false); assert.match(c.frozen.problems[0], /not frozen/);
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true });
  recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'ch1 goes live' });
  (await import('../lib/checks/frozen.mjs')).freezeLive(d, { chapters: data.chapters }, data.graphs);
  c = await checksOf(d); assert.ok(c.frozen.ok, c.frozen.problems.join(';'));
  editText(d, 'content/ch1/story.ink', '[Wait # id:wait]', '[Wait # id:hold_on]'); editText(d, 'content/ch1/story.ink', '~ answer = "wait"', '~ answer = "hold_on"');
  c = await checksOf(d); assert.equal(c.frozen.ok, false); assert.match(c.frozen.problems[0], /option "wait" at "door" is gone/);
});
t('lists: a missing picture, an unknown sound and a bed with no source fail', async () => {
  const c = await fresh('lists', (d) => {
    editText(d, 'content/ch1/story.ink', '# scene:scene1 # bg:door # ctx:The door. Night.', '# scene:scene1 # bg:hallway # ctx:The door. Night. # fx:rain # sfx:kazoo # sky:blizzard');
    editText(d, 'content/ch1/story.ink', 'You wait. The knocking does not come again.', 'You wait. ¶ ^stranger The knocking does not come again.');
    // a cue with no file and no source; stirs that are too often, too loud, under a kind that is not one, or of nothing
    write(d, 'content/shared/sounds.json', JSON.stringify({ beds: { rain: { file: 'rain-1', gain: 0.5 } }, kinds: { night: ['rain'] }, cues: { owl: { file: 'owl-1', gain: 0.8 } },
      stirs: { night: [{ cue: 'owl', every: [1, 3], gain: 0.9 }, { cue: 'nothing', every: [20, 40] }], noon: [{ cue: 'thunder', every: [20, 40], gain: 0.4 }] } }));
  });
  const p = c.lists.problems.join(' | ');
  assert.equal(c.lists.ok, false);
  for (const want of [/picture "hallway" is named but is not in the art list/, /fx:rain is not a sound kind/, /sfx:kazoo is not one of the engine's sounds .* or the story's cues \(owl\)/, /rain-1\.m4a \(or \.mp3\) is missing/, /no row for "rain-1"/, /portrait "stranger": "portrait\.stranger" is not in the art list/,
    /sound cue "owl": public\/sound\/owl-1\.m4a \(or \.mp3\) is missing/, /sound cue "owl": no row for "owl-1"/, /the stir "owl" under "night": "every" is \[from, to\] in seconds, 4 or more apart/, /the stir "owl" under "night": "gain" is above 0 and 0\.6 at most/,
    /a stir under "night" plays "nothing", which is not a cue/, /stirs for "noon", which is not a sound kind/, /sky:blizzard is not one of the engine's skies/]) assert.match(p, want);
  // and a clean set passes: a cue with its file and its source, a stir of it, a stir of one of the engine's own sounds, a sky the engine has
  const ok = await fresh('lists2', (d) => {
    editText(d, 'content/ch1/story.ink', '# scene:scene1 # bg:door # ctx:The door. Night.', '# scene:scene1 # bg:door # ctx:The door. Night. # sfx:owl # sfx:latch # sky:storm');
    write(d, 'content/shared/sounds.json', JSON.stringify({ beds: { rain: { file: 'rain-window', gain: 0.5 } }, kinds: { rain: ['rain'] }, cues: { owl: { file: 'rain-window', gain: 0.8 } },
      stirs: { rain: [{ cue: 'owl', every: [20, 40], gain: 0.4, first: 5 }, { cue: 'thunder', every: [12, 30], gain: 0.5 }] } }));
    write(d, 'public/sound/rain-window.m4a', 'x');
    write(d, 'public/sound/sources.json', JSON.stringify({ sounds: [{ file: 'rain-window', title: 'Rain', by: 'someone', source: 'https://example.org/rain', licence: 'CC0 1.0', checked: '2026-11-13' }] }));
  });
  assert.equal(ok.lists.ok, true, ok.lists.problems.join(' | ')); assert.ok(ok.lists.notes.some((n) => /1 recorded cue and 2 stirs/.test(n))); assert.ok(ok.lists.notes.some((n) => /1 sky used \(storm\)/.test(n)));
});
t('weather and light: every sky has its words; an agent is told the weather; the short sounds the engine makes are listed', async () => {
  for (const [name, st] of Object.entries(SKY)) {
    assert.equal(typeof st.says, 'string', name); if (name !== 'off') assert.ok(st.says.length > 3 && st.says.length < 80, `${name}: a few words for an agent`);
    if (st.tint) assert.ok(st.tint.length === 4 && st.tint[3] > 0 && st.tint[3] <= 0.3, `${name}: a tint is light (0.3 at most)`);
    if (st.rain !== undefined) assert.ok(st.rain > 0 && st.rain <= 1); if (st.bolts) assert.ok(st.bolts[0] >= 6 && st.bolts[1] >= st.bolts[0], `${name}: lightning is seconds apart, never a strobe`);
    if (st.dawn !== undefined) assert.ok(st.dawn > 0 && st.dawn <= 0.7);
  }
  assert.deepEqual(skyOf('nonsense'), SKY.off);
  for (const n of ['thunder', 'latch', 'chain', 'squelch', 'ting', 'flurry', 'dawn', 'drip']) assert.ok(SFX.includes(n), n);
  const dir = fixtureStory('skyseat');
  editText(dir, 'content/ch1/story.ink', '# scene:scene1 # bg:door # ctx:The door. Night.', '# scene:scene1 # bg:door # ctx:The door. Night. # sky:storm');
  const s = await liveSeat(dir); const o = (await s.observe()).body;
  assert.equal(o.observation.weather, 'Hard rain, and lightning.', 'the person sees the weather; the agent is told it');
});
t('lists: a mood names only beds, at levels 0 to 1, fades over 2 to 4 s; a bed change names a sound kind', async () => {
  const c = await fresh('moods', (d) => {
    editText(d, 'content/ch1/story.ink', 'You wait. The knocking does not come again.', 'You wait. The knocking does not come again. # mood:memory # bed:dream');
    editText(d, 'content/ch1/story.ink', 'You open the door. Nobody is there.', 'You open the door. Nobody is there. # mood:inside');
    write(d, 'content/shared/sounds.json', JSON.stringify({ beds: { rain: { file: 'rain-window', gain: 0.5 } }, kinds: { rain: ['rain'] }, moods: { inside: { fade: 9, levels: { rain: 1.4, river: 0.5 } } } }));
  });
  const p = c.lists.problems.join(' | ');
  assert.equal(c.lists.ok, false);
  for (const want of [/mood:memory is not in sounds\.json "moods"/, /mood "inside" sets "river", which is not a bed/, /sets "rain" to 1\.4: a level is a number from 0 to 1/, /fades over 9 s/, /bed:dream is not a sound kind/]) assert.match(p, want);
  const ok = await fresh('moods-ok', (d) => {
    editText(d, 'content/ch1/story.ink', 'You wait. The knocking does not come again.', 'You wait. The knocking does not come again. # mood:inside # bed:rain');
    write(d, 'content/shared/sounds.json', JSON.stringify({ beds: { rain: { file: 'rain-window', gain: 0.5 } }, kinds: { rain: ['rain'] }, moodFade: 3, moods: { inside: { levels: { rain: 0.3 } } } }));
  });
  assert.ok(!ok.lists.problems.some((x) => /mood|bed:/.test(x)), ok.lists.problems.join(' | '));
});
t('show: a screen by its ID, with its kind, settings and what carries; a whole scene; a bad ID is refused', async () => {
  const { showScreen, formatShow } = await import('../lib/show.mjs');
  const { parseId } = await import('../engine/core/screens.js');
  assert.deepEqual(parseId('2·1·4'), [2, 1, 4]); assert.deepEqual(parseId('2.1'), [2, 1]); assert.equal(parseId('2·x'), null); assert.equal(parseId(''), null);
  const d = tmpStory('show', (x) => addChapterTwo(x)); const L = loaded(d);
  const r = showScreen(L, '1·1·1');
  assert.equal(r.choice.point, 'door'); assert.equal(r.choice.kind, 'plain choice');
  assert.deepEqual(r.choice.options.map((o) => o.id), ['open', 'wait']);
  assert.match(r.choice.carries.join(' '), /answer → Chapter 2/);
  const txt = formatShow(r); assert.match(txt, /^1·1·1 · Chapter 1/); assert.match(txt, /carries:\n  answer → Chapter 2/);
  const two = showScreen(L, '2·1·1'); assert.equal(two.choice.kind, 'plain choice'); assert.equal(two.choice.options.length, 2);
  const list = showScreen(L, '1·1'); assert.equal(list.kind, 'list'); assert.ok(list.screens.length >= 2);
  assert.throws(() => showScreen(L, '9·1·1'), /no Chapter 9/); assert.throws(() => showScreen(L, '1·9'), /no scene 9/); assert.throws(() => showScreen(L, 'abc'), /not a screen ID/);
});
t('config: carry notices are off by default; their line is short and their time 2 to 8 s', async () => {
  const cfg = withDefaults({ game: 'x', title: 'X', chapters: [{ id: 'ch1', story: 'content/ch1/story.ink' }] });
  assert.equal(cfg.features.carryNotices, false); assert.equal(cfg.carryNotice.line, 'This will be remembered.');
  const bad = withDefaults({ game: 'x', title: 'X', chapters: [{ id: 'ch1', story: 'content/ch1/story.ink' }], features: { carryNotices: 'yes' }, carryNotice: { line: 'x'.repeat(80), seconds: 30 } });
  const p = checkConfig(bad, bare).join(' | ');
  assert.match(p, /features\.carryNotices must be true or false/); assert.match(p, /carryNotice\.line: a short line/); assert.match(p, /carryNotice\.seconds: from 2 to 8/);
});
t('reading time: full up to the knee, half past it, capped; the bar is never still for long; a reader who reads first can still act', async () => {
  const { readingOf, wordsIn, readMs, waitMs, stillMs, leftAfterReading, needMs, READING_DEFAULTS: D } = await import('../engine/core/reading.js');
  const s1 = (ms) => Number((ms / 1000).toFixed(1));
  // short passages are exactly as they were: words at 220 a minute, plus 2 s, still for half
  assert.equal(s1(waitMs(9)), 4.5); assert.equal(s1(stillMs(waitMs(9))), 2.2);
  assert.equal(s1(waitMs(64)), 19.5); assert.equal(s1(stillMs(waitMs(64))), 9.7);
  // long ones: each word past the knee counts half, and the bar is still for 9.8 s at most
  for (const [words, wait] of [[93, 23.4], [100, 24.4], [105, 25.1], [107, 25.3]]) { assert.equal(s1(waitMs(words)), wait, `${words} words`); assert.equal(s1(stillMs(waitMs(words))), 9.8); }
  assert.equal(s1(waitMs(400)), 26, 'the wait never passes the cap'); assert.ok(waitMs(107) < (107 / 220) * 60000 + 2000, 'a long passage waits less than its full reading time');
  for (let w = 1; w < 300; w++) assert.ok(readMs(w + 1) >= readMs(w), 'more words never wait less');
  assert.equal(wordsIn('^wren @Mr. Abara: Two words. ¶ ◆ And three more.'), 5);
  // a story's own settings win, and are checked
  assert.equal(readingOf({ reading: { kneeMs: 8000 } }).kneeMs, 8000); assert.equal(readingOf({}).capMs, D.capMs);
  const bad = withDefaults({ game: 'x', title: 'X', chapters: [{ id: 'ch1', story: 'content/ch1/story.ink' }], reading: { kneeMs: -1, longShare: 2, capMs: 2500, stillMaxMs: 1.5 } });
  const p = checkConfig(bad, bare).join(' | ');
  assert.match(p, /reading\.kneeMs/); assert.match(p, /reading\.longShare/); assert.match(p, /reading\.capMs/); assert.match(p, /reading\.stillMaxMs/);
  // the guard: reading first, acting after
  assert.ok(leftAfterReading(107, 7) >= needMs({ hold: 2.4 })); assert.equal(needMs({ hold: 2.4 }), 2900); assert.equal(needMs({}), 2000);
  const d = fixtureStory('reading');
  const ok = await checksOf(d); assert.equal(ok.reading.ok, true); assert.match(ok.reading.notes.join(' | '), /ch1:shut \(hold 1\.2 s\)/);
  editText(d, 'content/ch1/story.ink', 'The front door has come open again, and the wind is leaning on it.', `The front door has come open again, and the wind is leaning on it. ${'The hallway is long and the wind has all of it. '.repeat(22)}`);
  const long = await checksOf(d);
  assert.equal(long.reading.ok, false); assert.match(long.reading.problems.join(' | '), /ch1: "Push it shut\. Press and hold\." \(shut\): \d+ words take .* before a reader has finished.*Shorten the passage, or lengthen its timed: window \(4 s\)/);
});
t('art: a raw variant is made from its source\'s render as it came, before the source\'s own fixes', async () => {
  const art = await import('../lib/art.mjs'); const { default: sharp } = await import('sharp');
  const d = fixtureStory('art-raw'); const quiet = () => {};
  editJson(d, 'art/recipes.json', (o) => { o.items = [
    { key: 'bg-tall', kind: 'bg', size: [1280, 1600], roll: 1, subject: 'a tall picture', fix: [{ crop: [0, 0, 1280, 800] }] },
    { key: 'bg-tall-foot', kind: 'bg', from: 'bg-tall', raw: true, steps: [{ crop: [0, 800, 1280, 800] }] }]; });
  // the stand-in model: red above, blue below
  const fake = async (out, it) => { const half = await sharp({ create: { width: it.size[0], height: it.size[1] / 2, channels: 3, background: { r: 20, g: 20, b: 220 } } }).png().toBuffer(); await sharp({ create: { width: it.size[0], height: it.size[1], channels: 3, background: { r: 220, g: 20, b: 20 } } }).composite([{ input: half, left: 0, top: it.size[1] / 2 }]).png().toFile(out); return { code: 0 }; };
  await art.render(d, { provider: fake, log: quiet }); art.pick(d, ['--all']); await art.pack(d, { log: quiet });
  const top = await sharp(`${d}/public/art/bg-tall.webp`).stats(), foot = await sharp(`${d}/public/art/bg-tall-foot.webp`).stats();
  assert.ok(top.channels[0].mean > 180 && top.channels[2].mean < 60, 'the picture keeps its own crop: the top');
  assert.ok(foot.channels[2].mean > 180 && foot.channels[0].mean < 60, 'the raw variant is cut from the whole render: the foot, which the picture\'s own crop threw away');
  editJson(d, 'art/recipes.json', (o) => { o.items[0].raw = true; });
  assert.throws(() => art.status(d), /raw is true or false, on a variant/);
});
t('demo mode: its words come from the story\'s own reads, recaps and small games; never which option is better', async () => {
  const d = fixtureStory('demo-words'); const F = loaded(d); const { carryLine, gameLine, payoffNote, roadsFor } = await import('../engine/core/demo.js');
  assert.equal(carryLine(F.contents, 'ch1', 'door'), 'Pay attention to this one. It changes the first scene of Chapter 2.');
  assert.equal(carryLine(F.contents, 'ch1', 'candle'), null);   // nothing later reads it
  assert.match(gameLine('hold'), /press and hold/); assert.equal(gameLine('timed'), null);
  assert.equal(gameLine('grip', 'hang on'), 'This is a small game: press and keep hold, because here you hang on. Authors match the game to the verb, never use one twice in a row, and add one new kind a chapter.');
  assert.equal(gameLine('dice', '', false), 'A small game: throw the die.');
  assert.deepEqual(payoffNote(F.contents, F.data.recaps, 'ch2', 'answer', { answer: 'open' }), { kicker: 'From your Chapter 1 · The door', text: 'You opened it, and found nobody.' });
  assert.equal(payoffNote(F.contents, F.data.recaps, 'ch2', 'answer', { answer: 'wait' }).text, 'You waited, and the knocking stopped.');
  assert.equal(payoffNote(F.contents, F.data.recaps, 'ch2', 'told', {}), null);   // not a value ch2 reads
  const made = roadsFor(F.contents, F.data.recaps, 'ch1', { answer: 'open' });
  assert.deepEqual(made, [{ kind: 'made', label: 'The door', line: 'You opened it, and found nobody.', lands: 'Changes Chapter 2, scene 1' }]);
  const back = roadsFor(F.contents, F.data.recaps, 'ch2', { answer: 'wait' }, { answer: ['2·1·1', '2·1·2'] });
  assert.deepEqual(back, [{ kind: 'back', label: 'From Chapter 1 · The door', line: 'You waited, and the knocking stopped.', lands: 'Came back at screens 2·1·1 and 2·1·2' }]);
  // The story's own words win: a point's "demo" line, and a read's "payoff" line for each value.
  editJson(d, 'content/ch1/chapter.json', (o) => { o.points[0].demo = 'Watch this door.'; });
  editJson(d, 'content/ch2/chapter.json', (o) => { o.reads[0].payoff = { open: 'You left it open for me.' }; });
  const G = loaded(d);
  assert.equal(carryLine(G.contents, 'ch1', 'door'), 'Watch this door.');
  assert.deepEqual(payoffNote(G.contents, G.data.recaps, 'ch2', 'answer', { answer: 'open' }), { kicker: 'From your Chapter 1', text: 'You left it open for me.' });
  assert.equal(payoffNote(G.contents, G.data.recaps, 'ch2', 'answer', { answer: 'wait' }).kicker, 'From your Chapter 1 · The door');   // no line of its own for this value
});
t('demo mode: off by default; its words are checked; its page is built only when it is on, with no repo address', async () => {
  const cfg = withDefaults({ game: 'x', title: 'X', chapters: [{ id: 'ch1', story: 'content/ch1/story.ink' }] });
  assert.equal(cfg.features.demo, false); assert.equal(cfg.demo.make, 'make/');
  const bad = withDefaults({ game: 'x', title: 'X', chapters: [{ id: 'ch1', story: 'content/ch1/story.ink' }], features: { demo: 1 }, demo: { intro: 'two\nlines', pill: 'x'.repeat(40), make: 'http://example.com/' } });
  const p = checkConfig(bad, bare).join(' | ');
  assert.match(p, /features\.demo must be true or false/); assert.match(p, /demo\.intro: one line/); assert.match(p, /demo\.pill/); assert.match(p, /demo\.make: "make\/"/);
  const d = fixtureStory('demo-page');
  const { dist } = await buildSite(d);
  const page = readFileSync(join(dist, 'make/index.html'), 'utf8');
  assert.match(page, /<title>Make your own story game: Two Rooms<\/title>/); assert.doesNotMatch(page, /__[A-Z_]+__|github|every-road#/i);
  assert.match(page, /make\.css\?v=/);
  editJson(d, 'story.config.json', (o) => { o.features.demo = false; });
  const off = await buildSite(d); assert.equal(existsSync(join(off.dist, 'make')), false);
  editJson(d, 'story.config.json', (o) => { o.features.demo = true; o.demo = { make: 'https://example.com/make' }; });
  const own = await buildSite(d); assert.equal(existsSync(join(own.dist, 'make')), false);   // the pill goes to the author's own page
});
t('demo mode: a payoff tag must name a value its chapter reads', async () => {
  const d = fixtureStory('demo-payoff');
  editText(d, 'content/ch2/story.ink', '# payoff:answer', '# payoff:answer,told # payoffat:1,0');   // two on one screen: one good, one not
  const r = await checksOf(d);
  const all = Object.values(r).flatMap((x) => x.problems).join(' | ');
  assert.match(all, /payoff:told, but the chapter does not read "told"/); assert.match(all, /payoffat:1,0/); assert.doesNotMatch(all, /payoff:answer, but/);
});
t('forbidden: a private word in the served files, and a planning line copied into the story, fail', async () => {
  const d = tmpStory('forbid', (x) => {
    write(x, 'bible/STORY.md', '# Story\n\n1. The secret is that the neighbour knocked every night for a year.\n\nThe second secret is that nobody in the street has ever opened the door.\n\nThe third secret is that the candle was never lit in the first place.\n');
    editText(x, 'content/ch1/story.ink', 'Someone knocks at the door, three times, and then waits.', 'Someone knocks. The secret is that the neighbour knocked every night for a year. ¶ The second secret is that nobody in the street has ever opened the door. ¶ The third secret is that the candle was never lit in the first place.');
  });
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' });
  const { checkForbidden } = await import('../lib/checks/forbidden.mjs');
  await buildSite(d);
  const r = checkForbidden({ root: d, pattern: 'Test forbid' });
  assert.equal(r.ok, false);
  assert.match(r.problems.join(' '), /matches the forbidden pattern/); assert.match(r.problems.join(' '), /holds 3 lines from bible\/STORY.md/);
  write(d, 'bible/STORY.md', '# Story\n\nThe secret is that the neighbour knocked every night for a year.\n'); await buildSite(d);
  const one = checkForbidden({ root: d }); assert.ok(one.ok, 'one sentence of the author\'s own on screen is a warning, not a failure'); assert.match(one.warnings.join(' '), /holds a line from bible\/STORY.md/);
  assert.ok(!r.problems.join(' ').includes('Test forbid'), 'a hit never prints the matching text');
});
t('endcard: a sentence no road reaches and a mistyped value fail; a section that can be empty warns', async () => {
  const c = await fresh('endcard', (d) => editJson(d, 'content/shared/recap-ch1.json', (r) => {
    r.sections[0].lines.unshift({ when: { flag: 'answer', is: 'ran' }, text: 'You ran.' });
    r.sections.push({ label: 'Typo', lines: [{ when: { flag: 'anwser', is: 'open' }, text: 'Never.' }] });
  }));
  const p = c.endcard.problems.join(' | ');
  assert.equal(c.endcard.ok, false); assert.match(p, /"You ran\." is never shown on any road/); assert.match(p, /reads "anwser", which no chapter declares/);
  assert.match(c.endcard.warnings.join(' | '), /"Typo": shows nothing on \d+ of \d+ roads/);
});
t('the walk catches a speaker mark in the wrong place; a speaker may have more than one word in their name', async () => {
  const bad = await fresh('speaker', (d) => editText(d, 'content/ch1/story.ink', 'You wait. The knocking does not come again.', 'You wait. @Neighbour: Hello?'));
  assert.equal(bad.walk.ok, false); assert.match(bad.walk.problems.join(' '), /a speaker mark \(@Name:\) that is not at the start of a paragraph/);
  const good = await fresh('speaker2', (d) => editText(d, 'content/ch1/story.ink', 'You wait. The knocking does not come again.', 'You wait. ¶ @Mr. O’Brien-Abara: Hello?'));
  assert.ok(good.walk.ok, good.walk.problems.join('; '));
});
t('transcripts pin what a touched spot says, not only the picks', async () => {
  const d = tmpStory('spots', (x) => { write(x, 'content/ch1/spots.json', JSON.stringify({ spots: [{ id: 'handle', bg: 'door', x: 50, y: 50, flag: 'saw_handle', label: 'The handle', line: 'The handle is cold.' }] })); });
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' });
  assert.ok((await checksOf(d)).transcripts.ok);
  editJson(d, 'content/ch1/spots.json', (s2) => { s2.spots[0].line = 'The handle is warm.'; });
  const c = await checksOf(d); assert.equal(c.transcripts.ok, false, 'a changed spot line is a changed chapter');
});
t('art placeholders: works with no recipes, from the pictures the story names; the starter\'s card goes when nothing names it', async () => {
  const art = await import('../lib/art.mjs');
  const d = tmpStory('ph', (x) => editText(x, 'content/ch1/story.ink', '# scene:scene1 # bg:door # ctx:The door. Night.', '# scene:scene1 # bg:porch # ctx:The porch. Night. # portrait:stranger'));
  const r = art.placeholders(d, { names: ['bg-porch', 'portrait-stranger'] });
  assert.deepEqual(r.made, ['bg-porch', 'portrait-stranger']); assert.deepEqual(r.gone, ['bg-door']);
  const man = JSON.parse(read(d, 'public/art/manifest.json')); assert.deepEqual(Object.keys(man.items).sort(), ['bg.porch', 'portrait.stranger']);
  assert.ok(!existsSync(`${d}/public/art/bg-door.svg`));
  const { data } = (await import('../lib/build.mjs')).buildData(d, { quiet: true }); recordTranscripts(d, { chapters: data.chapters }, data.config, { because: 'test' });
  assert.ok((await checksOf(d)).lists.ok);
});
t('the typewriter: its numbers, and how long a passage takes to come', async () => {
  const { TYPING, charsPerSecond, typeMs } = await import('../engine/core/reading.js');
  // The same numbers as the game this engine came out of (its main.js, 2026-11-14): [characters per tick, ms per tick].
  assert.deepEqual(TYPING.speeds, { slow: [1, 36], normal: [2, 30], fast: [5, 24] });
  assert.deepEqual(TYPING.pauseMs, { slow: 420, normal: 300, fast: 120 });
  assert.equal(TYPING.hitHoldMs, 1100);
  assert.equal(Math.round(charsPerSecond('slow')), 28); assert.equal(Math.round(charsPerSecond('normal')), 67); assert.equal(Math.round(charsPerSecond('fast')), 208);
  assert.equal(typeMs(['x'.repeat(100)], 'normal'), 1500);                    // 50 ticks of 30 ms
  assert.equal(typeMs(['x'.repeat(100), 'x'.repeat(101)], 'normal'), 1500 + 300 + 51 * 30);   // the quiet between paragraphs; a last odd character takes a tick
  assert.equal(typeMs(['x'.repeat(10)], 'slow'), 360); assert.equal(typeMs(['x'.repeat(10)], 'fast'), 48);
});
t('peek: the choice under a line can be seen without moving the story (R12)', async () => {
  const g = createGame({ contents: T.contents, config: T.config, enforcePace: false });
  assert.equal(g.peek(), null, 'nothing to peek at before a line that ends on a choice');
  let o = g.observe(); for (let i = 0; i < 50 && !(o.type === 'line' && o.choiceNext); i++) o = g.act({ type: 'advance' }).beat;
  assert.ok(o.choiceNext, 'reached a line with a choice under it');
  const before = JSON.stringify([g.cursor(), g.run(), g.observe()]);
  const seen = g.peek();
  assert.equal(JSON.stringify([g.cursor(), g.run(), g.observe()]), before, 'peeking moved nothing');
  assert.deepEqual(g.peek(), seen, 'and can be done again');
  const real = g.act({ type: 'advance' }).beat;
  assert.equal(real.type, 'choice');
  for (const k of ['ask', 'timed', 'hold', 'point', 'choices', 'game', 'chapter']) assert.deepEqual(seen[k], real[k], `peek and the choice agree on ${k}`);
  assert.equal(g.peek(), null, 'nothing to peek at on the choice itself');
  assert.ok(!seen.choices.some((c) => 'hidden' in c), 'a peek shows what a person sees: no hidden option');
});
t('small games: the rules of grip, dice, runes, trace and gather', async () => {
  const { MINIGAMES, gameFor } = await import('../engine/minigames/index.js');
  const { seeded, bandFor, bandsWrong } = await import('../engine/minigames/common.js');
  const pace = { minChoiceMs: 500 };
  const two = [{ id: 'a', hidden: false }, { id: 'b', hidden: true }];
  // which game runs a point
  assert.equal(gameFor({ grip: 1.2, timed: 4, hold: 0, choices: two }).id, 'grip');
  assert.equal(gameFor({ grip: 0, timed: 4, hold: 2, choices: two }).id, 'hold');
  assert.equal(gameFor({ grip: 0, timed: 0, hold: 0, tagGame: 'dice', choices: two }).id, 'dice');
  assert.equal(gameFor({ grip: 0, timed: 0, hold: 0, tagGame: 'dice', choices: two }, ['timed', 'hold', 'tap']), null, 'a game the story has not switched on runs nothing');
  // grip: one move for an agent; held takes the visible option, running out takes the hidden one
  const grip = MINIGAMES.grip, gcp = { grip: 1.2, timed: 4, hold: 0, choices: two };
  assert.deepEqual(grip.moves(gcp, pace).map((m) => m.type), ['choose', 'wait']);
  assert.equal(grip.resolve({ cp: gcp, input: { kind: 'held' } }).id, 'a'); assert.equal(grip.resolve({ cp: gcp, input: { kind: 'timeout' } }).id, 'b');
  assert.equal(grip.wrong(gcp), ''); assert.match(grip.wrong({ ...gcp, timed: 0 }), /timed/); assert.match(grip.wrong({ ...gcp, choices: [{ id: 'a' }] }), /fallback/);
  // seeded: the same seed, the same number; bands
  assert.equal(seeded('r_1|ch1|hen|3'), seeded('r_1|ch1|hen|3')); assert.notEqual(seeded('r_1|ch1|hen|3'), seeded('r_2|ch1|hen|3'));
  const bands = [{ upTo: 2, id: 'away' }, { upTo: 6, id: 'caught' }];
  assert.equal(bandFor(bands, 1).id, 'away'); assert.equal(bandFor(bands, 2).id, 'away'); assert.equal(bandFor(bands, 3).id, 'caught'); assert.equal(bandFor(bands, 99).id, 'caught');
  assert.equal(bandsWrong(bands, ['caught', 'away'], 6), ''); assert.match(bandsWrong(bands, ['caught', 'away'], 8), /stops at 6/); assert.match(bandsWrong(bands, ['caught'], 6), /not an option/); assert.match(bandsWrong([{ upTo: 6, id: 'caught' }], ['caught', 'away'], 6), /no band leads to away/);
  // dice: the number is the engine's; every face comes up over many runs; a modifier is added; nothing a player sends changes it
  const dice = MINIGAMES.dice, dcp = { choices: [{ id: 'caught' }, { id: 'away' }] }, seen = new Set();
  for (let i = 0; i < 400; i++) { const r = dice.resolve({ cp: dcp, input: { kind: 'roll', face: 6 }, params: { bands, flag: 'roll' }, state: { vars: {} }, seed: `r_${i}|ch1|hen|2` }); seen.add(r.data.face); assert.equal(r.id, r.data.face <= 2 ? 'away' : 'caught'); assert.deepEqual(r.effects, [{ set: 'roll', to: r.data.face }]); assert.deepEqual(r.data.input, { kind: 'roll' }); }
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
  const plus = dice.resolve({ cp: dcp, input: { kind: 'roll' }, params: { bands: [{ upTo: 6, id: 'away' }, { upTo: 12, id: 'caught' }], add: 'luck' }, state: { vars: { luck: 6 } }, seed: 'x' });
  assert.equal(plus.id, 'caught'); assert.equal(plus.data.total, plus.data.face + 6);
  assert.deepEqual(dice.public({ sides: 6, bands, label: 'Run' }), { sides: 6, label: 'Run', add: '' }, 'what a person sees never names a band');
  // a d12 shown for a roll of six (faces: 12): every run lands on the same band as before, with the same roll; the face
  // shown is one of that roll's own two faces, picked by the seed, so it always lies in the band taken; all twelve show
  const shownSeen = new Set();
  for (let i = 0; i < 600; i++) {
    const seed = `r_${i}|ch1|wash|9`, six = dice.resolve({ cp: dcp, input: { kind: 'roll' }, params: { bands }, state: { vars: {} }, seed });
    const twelve = dice.resolve({ cp: dcp, input: { kind: 'roll' }, params: { bands, faces: 12 }, state: { vars: {} }, seed });
    assert.equal(twelve.id, six.id); assert.equal(twelve.data.face, six.data.face); assert.equal(twelve.data.faces, 12);
    assert.ok(twelve.data.shown === 2 * six.data.face - 1 || twelve.data.shown === 2 * six.data.face, `${twelve.data.shown} for a ${six.data.face}`);
    assert.equal(dice.resolve({ cp: dcp, input: { kind: 'roll' }, params: { bands, faces: 12 }, state: { vars: {} }, seed }).data.shown, twelve.data.shown, 'the same seed shows the same face');
    shownSeen.add(twelve.data.shown);
  }
  assert.equal(shownSeen.size, 12);
  assert.deepEqual(dice.public({ sides: 6, faces: 12, bands, label: 'Run' }), { sides: 6, faces: 12, label: 'Run', add: '' });
  assert.equal(dice.wrong(dcp, { sides: 6, faces: 12, bands }), '');
  assert.match(dice.wrong(dcp, { sides: 6, faces: 10, bands }), /whole multiple/);
  assert.match(dice.wrong(dcp, { sides: 6, faces: 12, bands, add: 'luck' }), /do not go together/);
  assert.throws(() => dice.resolve({ cp: dcp, input: { kind: 'pick', id: 'caught' }, params: { bands }, seed: 'x' }));
  // runes: three, none hidden, a face for each; what is under them is not public
  const runes = MINIGAMES.runes, rcp = { timed: 0, hold: 0, choices: [{ id: 'l' }, { id: 'm' }, { id: 'r' }] }, rp = { glint: 'm', faces: { l: 'An egg', m: 'A chick', r: 'A snail' } };
  assert.equal(runes.wrong(rcp, rp), ''); assert.match(runes.wrong({ ...rcp, choices: rcp.choices.slice(0, 2) }, rp), /three/); assert.match(runes.wrong(rcp, { ...rp, glint: 'x' }), /glint/); assert.match(runes.wrong(rcp, { glint: 'm', faces: { l: 'An egg' } }), /faces/);
  assert.deepEqual(runes.public(rp), { glint: 'm', noun: 'stone' });
  // trace: a move for each line; only a real line resolves
  const trace = MINIGAMES.trace, tcp = { timed: 0, hold: 0, choices: [{ id: 'once' }, { id: 'twice' }] }, tp = { routes: [{ id: 'once', path: [[10, 50], [90, 50]] }, { id: 'twice', path: [[10, 80], [50, 20], [90, 80]] }] };
  assert.equal(trace.wrong(tcp, tp), ''); assert.deepEqual(trace.moves(tcp, pace, tp).map((m) => m.input.route), ['once', 'twice']);
  assert.equal(trace.resolve({ cp: tcp, input: { kind: 'trace', route: 'twice' }, params: tp }).id, 'twice'); assert.throws(() => trace.resolve({ cp: tcp, input: { kind: 'trace', route: 'nope' }, params: tp }));
  assert.match(trace.wrong(tcp, { routes: [tp.routes[0]] }), /no line leads to twice/); assert.match(trace.wrong(tcp, { routes: [{ id: 'once', path: [[10, 50], [20, 50]] }, tp.routes[1]] }), /too short/); assert.match(trace.wrong({ ...tcp, timed: 5 }, tp), /clock/);
  // a line that goes on from another: one strand with a stop on it. Its own part may be short; it cannot go on from itself, in a ring, or fork
  const strand = { routes: [{ id: 'once', path: [[10, 80], [50, 60], [60, 50]] }, { id: 'twice', from: 'once', path: [[60, 50], [55, 45], [70, 40]] }] };
  assert.equal(trace.wrong(tcp, strand), ''); assert.deepEqual(trace.moves(tcp, pace, strand).map((m) => m.input.route), ['once', 'twice']); assert.equal(trace.resolve({ cp: tcp, input: { kind: 'trace', route: 'once' }, params: strand }).id, 'once');
  assert.match(trace.wrong(tcp, { routes: [strand.routes[0], { ...strand.routes[1], from: 'nowhere' }] }), /"from" names the line it goes on from/); assert.match(trace.wrong(tcp, { routes: [strand.routes[0], { ...strand.routes[1], from: 'twice' }] }), /goes on from/);
  assert.match(trace.wrong(tcp, { routes: [{ ...strand.routes[0], from: 'twice' }, strand.routes[1]] }), /leads back to itself/);
  assert.match(trace.wrong({ ...tcp, choices: [...tcp.choices, { id: 'thrice' }] }, { routes: [...strand.routes, { id: 'thrice', from: 'once', path: [[60, 50], [80, 50]] }] }), /does not fork/);
  // gather: how many came in decides; clamped; a move for each band
  const gather = MINIGAMES.gather, gp = { items: 6, seconds: 8, flag: 'chicks', bands: [{ upTo: 2, id: 'few' }, { upTo: 5, id: 'most' }, { upTo: 6, id: 'all' }] }, acp = { timed: 0, hold: 0, choices: [{ id: 'few' }, { id: 'most' }, { id: 'all' }] };
  assert.equal(gather.wrong(acp, gp), ''); assert.match(gather.wrong(acp, { ...gp, seconds: 60 }), /short game/); assert.match(gather.wrong(acp, { ...gp, bands: gp.bands.slice(0, 2) }), /stops at 5/);
  assert.deepEqual(gather.moves(acp, pace, gp).map((m) => m.input.got), [2, 5, 6]);
  for (const [got, id, kept] of [[0, 'few', 0], [2, 'few', 2], [3, 'most', 3], [6, 'all', 6], [99, 'all', 6], [-4, 'few', 0]]) { const r = gather.resolve({ input: { kind: 'gather', got }, params: gp }); assert.equal(r.id, id); assert.deepEqual(r.effects, [{ set: 'chicks', to: kept }]); }
  for (const g of Object.values(MINIGAMES)) assert.ok(typeof g.verbs === 'string' && g.verbs.length > 3, `${g.id} names its verbs (M1)`);
});
t('small games on the picture: the rules of whistle, tug and lift', async () => {
  const { MINIGAMES } = await import('../engine/minigames/index.js');
  const pace = { minChoiceMs: 500 };
  const three = [{ id: 'call', hidden: false }, { id: 'late', hidden: true }, { id: 'short', hidden: true }];
  const w = MINIGAMES.whistle, wcp = { timed: 8, hold: 0, grip: 0, choices: three };
  assert.equal(w.wrong(wcp, { weak: 'short' }), ''); assert.match(w.wrong({ ...wcp, timed: 0 }, {}), /timed/); assert.match(w.wrong(wcp, { weak: 'nope' }), /weak/);
  assert.deepEqual(w.moves(wcp, pace, { weak: 'short' }).map((m) => m.label || m.type), ['whistle', 'a short whistle', 'wait'], 'an agent whistles, whistles short, or waits; it never drags');
  assert.equal(w.resolve({ cp: wcp, input: { kind: 'whistle', reach: 1 }, params: {} }).id, 'call');
  assert.equal(w.resolve({ cp: wcp, input: { kind: 'whistle', reach: 0.4 }, params: {} }).id, 'late', 'a whistle let go low is the one the wind takes');
  assert.equal(w.resolve({ cp: wcp, input: { kind: 'whistle', tap: true }, params: { weak: 'short' } }).id, 'short');
  assert.equal(w.resolve({ cp: wcp, input: { kind: 'whistle', tap: true }, params: {} }).id, 'call', 'with no weak option a tap is still the call');
  assert.equal(w.resolve({ cp: wcp, input: { kind: 'timeout' }, params: {} }).id, 'late');
  const two = [{ id: 'held', hidden: false }, { id: 'lost', hidden: true }];
  const tug = MINIGAMES.tug, tcp = { timed: 7, hold: 0, grip: 0, choices: two }, panel = { left: 20, meet: 50, right: 80, top: 40, bottom: 80 };
  assert.equal(tug.wrong(tcp, { shut: 'gate', panel }), ''); assert.match(tug.wrong(tcp, { panel }), /shut/); assert.match(tug.wrong(tcp, { shut: 'gate', panel: { ...panel, meet: 10 } }), /panel/);
  assert.deepEqual(tug.moves(tcp, pace).map((m) => m.label || m.type), ['brace the gate', 'wait']);
  assert.equal(tug.resolve({ cp: tcp, input: { kind: 'tug', held: true } }).id, 'held'); assert.equal(tug.resolve({ cp: tcp, input: { kind: 'tug', held: false } }).id, 'lost'); assert.equal(tug.resolve({ cp: tcp, input: { kind: 'timeout' } }).id, 'lost');
  assert.equal(tug.public({ shut: 'g', lost: [{ when: { flag: 'first', is: 'horses' }, art: 'h' }, { art: 'c' }] }, { vars: { first: 'calves' } }).lost, 'c', 'the picture once it snaps follows the road');
  const lift = MINIGAMES.lift, lcp = { timed: 10, hold: 0, grip: 0, choices: [{ id: 'up', hidden: false }, { id: 'drop', hidden: true }] };
  assert.equal(lift.wrong(lcp, { art: 'path', thing: 'post', pivot: [50, 70], length: 40 }), ''); assert.match(lift.wrong(lcp, { art: 'path', thing: 'post', pivot: [50], length: 40 }), /pivot/);
  // what the reworked lift takes: its true shape, its hole, how far it drops in
  const lok = { art: 'path', thing: 'post', pivot: [59, 66], length: 54, from: 78, aspect: 0.13, hole: [42, 44, 76, 78], sink: 8, rim: 77.5, target: 'Stand it here' };
  assert.equal(lift.wrong(lcp, lok), ''); const lpub = lift.public(lok); assert.equal(lpub.aspect, 0.13); assert.deepEqual(lpub.hole, [42, 44, 76, 78]); assert.equal(lpub.sink, 8); assert.equal(lpub.rim, 77.5); assert.equal(lpub.target, 'Stand it here');
  assert.match(lift.wrong(lcp, { ...lok, aspect: 9 }), /aspect/); assert.match(lift.wrong(lcp, { ...lok, hole: [1, 2, 3] }), /hole/); assert.match(lift.wrong(lcp, { ...lok, sink: 50 }), /sink/);
  // a thing painted lying down is stood up by a quarter turn
  assert.equal(lift.wrong(lcp, { ...lok, intro: 'The post is down. Swing it up and stand it in its hole.' }), ''); assert.equal(lift.public({ ...lok, intro: 'Up it goes.' }).intro, 'Up it goes.'); assert.match(lift.wrong(lcp, { ...lok, intro: 'x'.repeat(120) }), /intro/);
  assert.equal(lift.wrong(lcp, { ...lok, turn: -90 }), ''); assert.equal(lift.public({ ...lok, turn: -90 }).turn, -90); assert.equal(lift.public(lok).turn, 0); assert.match(lift.wrong(lcp, { ...lok, turn: 45 }), /quarter turn/);
  // a hold and a keep-hold may say where their thing is on the picture; a keep-hold may say what the ask line says in the pull
  const hold = MINIGAMES.hold, grip = MINIGAMES.grip, gcp = { timed: 4, hold: 0, grip: 1.2, choices: [{ id: 'calm', hidden: false }, { id: 'moved', hidden: true }] };
  assert.equal(hold.wrong({ timed: 4, hold: 1.2, choices: [] }, { ring: [50, 52] }), ''); assert.match(hold.wrong({ timed: 4, hold: 1.2, choices: [] }, { ring: [50] }), /"ring" is \[x, y\]/); assert.match(hold.wrong({ timed: 4, hold: 1.2, choices: [] }, { ring: [50, 140] }), /ring/);
  assert.equal(grip.wrong(gcp, { ring: [50, 48], pull: "Keep holding. Don't let go." }), ''); assert.match(grip.wrong(gcp, { ring: 'here' }), /ring/); assert.match(grip.wrong(gcp, { pull: 'x'.repeat(80) }), /"pull"/);
  assert.equal(lift.resolve({ cp: lcp, input: { kind: 'lift', up: true } }).id, 'up'); assert.equal(lift.resolve({ cp: lcp, input: { kind: 'timeout' } }).id, 'drop');
  // the gate's wind: a few gusts, then the thunder, the biggest of them
  const { windAt } = await import('../engine/ui/scene-games.js').catch(() => ({}));
  if (windAt) { const T = 7000; let top = 0, at = 0; for (let t = 0; t < T; t += 20) { const v = windAt(t, T, 3); if (v > top) { top = v; at = t; } } assert.ok(at > T * 0.75, 'the thunder comes last and is the biggest gust'); }
});
t('a find: every glint touched before the screen moves on; an agent gets touch moves and cannot read past', () => {
  const ch = T.contents.chapters[0];
  const g0 = createGame({ contents: T.contents, config: T.config, enforcePace: false }); g0.act({ type: 'advance' });
  const bg = g0.bg(), scene = g0.scene();
  const spots = [{ id: 'one', bg, scene, need: true, x: 20, y: 70, line: 'One.' }, { id: 'two', bg, scene, need: true, x: 70, y: 70, line: 'Two.' }];
  const contents = { chapters: [{ ...ch, spots }, ...T.contents.chapters.slice(1)] };
  const cfg = agentsOn(T.config, { seats: ['watch'] });
  const g = createGame({ contents, config: cfg, enforcePace: false, tools: true });
  g.act({ type: 'seat', seat: { mode: 'watch', agent: 'a1' } }, { by: 'human' });
  const o = g.act({ type: 'advance' }, { by: 'agent:a1' }).beat;
  assert.ok(o.find && o.find.left === 2, 'the screen says how many are left to find');
  assert.deepEqual(g.actions('agent:a1').map((a) => a.type), ['touch', 'touch'], 'only the glints: no reading on');
  const r = g.act({ type: 'advance' }, { by: 'agent:a1' }); assert.equal(r.ok, false); assert.match(r.reason, /find them first/);
  g.act({ type: 'touch', id: 'one' }, { by: 'agent:a1' }); g.act({ type: 'touch', id: 'two' }, { by: 'agent:a1' });
  assert.ok(!g.observe().find); assert.ok(g.actions('agent:a1').some((a) => a.type === 'advance'));
  assert.equal(g.act({ type: 'advance' }, { by: 'agent:a1' }).ok, true);
});
t('the together seat: a run handed over, the person\'s moves, advice, following, and the shared play log', async () => {
  const cfg = agentsOn(T.config, { seats: ['together', 'watch'] });
  let now = 1000; const held = memoryHeld();
  const door = createAgentDoor({ held, contents: T.contents, config: cfg, clock: () => now });
  const g = createGame({ contents: T.contents, config: cfg, clock: () => now, newId: () => 'r_together1' }); g.act({ type: 'advance' });
  const h = await door({ method: 'POST', path: '/agent/v1/runs', body: { run: g.run(), cursor: g.cursor(), dev: true } });
  assert.equal(h.status, 201); const P = { 'x-player-key': h.body.key }, R = `/agent/v1/runs/${h.body.run}`;
  assert.equal((await door({ method: 'POST', path: '/agent/v1/runs', body: { run: g.run(), cursor: g.cursor() } })).status, 409, 'a held run is handed over again only with its key');
  const off = await door({ method: 'POST', path: `${R}/offer`, headers: P, body: { seat: { mode: 'together', lead: 'human' } } });
  const pr = await door({ method: 'POST', path: '/agent/v1/pair', body: { code: off.body.code, agent: 'scout' } }); assert.equal(pr.status, 200);
  const A = { 'x-agent-key': pr.body.key };
  const ob = await door({ method: 'GET', path: `${R}/observe`, headers: A }); assert.match(ob.body.observation.screen, /^1·1·\d+$/, 'the agent sees the screen ID');
  assert.equal((await door({ method: 'POST', path: `${R}/act`, headers: A, body: { action: { type: 'advance' } } })).status, 409, 'together, the person decides: the agent only advises');
  // the person reads on to the choice, through the held run
  for (let i = 0; i < 20; i++) { now += 5000; const r = await door({ method: 'POST', path: `${R}/act`, headers: P, body: { action: { type: 'advance' } } }); if (r.body.noop) break; const o2 = await door({ method: 'GET', path: `${R}/observe`, headers: A }); if (o2.body.observation.type === 'choice') break; }
  const atChoice = (await door({ method: 'GET', path: `${R}/observe`, headers: A })).body.observation;
  assert.equal(atChoice.type, 'choice');
  const sg = await door({ method: 'POST', path: `${R}/suggest`, headers: A, body: { action: { type: 'choose', id: atChoice.choices[0].id }, why: 'because' } }); assert.equal(sg.status, 200);
  const f = await door({ method: 'GET', path: `${R}/follow`, headers: P, query: { after: '0' } }); assert.equal(f.body.suggestion.by, 'scout'); assert.ok(f.body.paired);
  assert.equal((await door({ method: 'POST', path: `${R}/log`, headers: P, body: { screen: atChoice.screen } })).status, 200);
  assert.equal((await door({ method: 'POST', path: `${R}/notes`, headers: A, body: { screen: atChoice.screen, text: 'I would open it.' } })).status, 201);
  assert.equal((await door({ method: 'POST', path: `${R}/notes`, headers: A, body: { screen: 'nowhere', text: 'x' } })).status, 400, 'a note names its screen');
  const now1 = await door({ method: 'POST', path: `${R}/act`, headers: P, body: { action: { type: 'choose', id: atChoice.choices[0].id } } }); assert.equal(now1.status, 200);
  const log = await door({ method: 'GET', path: `${R}/log`, headers: A });
  assert.ok(log.body.lines.includes(atChoice.screen)); assert.ok(log.body.lines.some((l) => /NOTE \(scout\): I would open it\./.test(l)));
  const rec = await held.getRun(h.body.run); assert.equal(replayRun(rec.run, T.contents, { config: cfg, strict: true, strictBy: false }).ok, true, 'the held run re-plays cleanly');
  assert.equal((await door({ method: 'POST', path: `${R}/unpair`, headers: P })).status, 200);
  assert.equal((await door({ method: 'GET', path: `${R}/observe`, headers: A })).status, 403);
});
t('small games in a story: every road is walked, a throw replays the same, a blind game is not chosen by an agent', async () => {
  const d = fixtureStory('hen', 'hen-yard'); const H = loaded(d);
  recordTranscripts(d, H.contents, H.config, { because: 'test' });
  const res = await checksOf(d);
  for (const k of ['build', 'walk', 'choices', 'reading', 'games', 'plain language', 'endcard']) assert.ok(res[k] && res[k].ok, `${k}: ${res[k] ? res[k].problems.join(' | ') : 'missing'}`);
  assert.match(res.games.notes.join(' '), /grip, dice, runes, trace, gather/);
  // (the test story's second keep-hold carries where its thing is on the picture: that is data a keep-hold may have, and the check takes it)
  assert.ok(H.contents.chapters[0].meta.games.still.ring, 'the keep-hold on the picture is in the test story');
  editJson(d, 'content/ch1/chapter.json', (c) => { c.games.still.sides = 6; });
  assert.match((await checksOf(d)).games.problems.join(' '), /"games" data for "still", and no small game uses it/, 'anything else on a keep-hold is still refused');
  editJson(d, 'content/ch1/chapter.json', (c) => { delete c.games.still.sides; });
  // a throw: the same run, the same number; what a person sees names no outcome; an agent cannot choose it
  const mk = (id) => { const g = createGame({ contents: H.contents, config: H.config, enforcePace: false, newId: () => id }); for (let i = 0; i < 80; i++) { const o = g.observe(); if (o.type === 'choice' && o.game && o.game.id === 'dice') break; if (o.type === 'choice') g.act(g.actions()[0], { by: 'script' }); else g.act({ type: 'advance' }); } return g; };
  const a = mk('r_same0000000000000000'), b = mk('r_same0000000000000000');
  assert.equal(a.observe().game.id, 'dice'); assert.deepEqual(a.observe().choices, [], 'a die offers no options'); assert.ok(!JSON.stringify(a.observe()).includes('bands'));
  assert.deepEqual(a.actions().map((m) => m.type), ['play']);
  const ea = a.act({ type: 'play', input: { kind: 'roll' } }).events[0], eb = b.act({ type: 'play', input: { kind: 'roll', face: 6 } }).events[0];
  assert.equal(ea.data.face, eb.data.face); assert.equal(ea.id, eb.id); assert.equal(ea.game, 'dice');
  assert.equal(fold(a.run().events).vars.roll, ea.data.face, 'the number is in the log');
  const seat = createGame({ contents: H.contents, config: H.config, enforcePace: false, seat: { mode: 'watch', agent: 'tester' }, tools: true });
  for (let i = 0; i < 80; i++) { const o = seat.observe(); if (o.type === 'choice' && o.game && o.game.id === 'dice') break; seat.act(seat.actions()[0], { by: 'agent:tester' }); }
  assert.throws(() => seat.act({ type: 'choose', id: 'caught' }, { by: 'agent:tester' }), /played, not chosen/);
  // a run with a throw, a trace and a gather in it re-plays to the same log
  const g = createGame({ contents: H.contents, config: H.config, enforcePace: false });
  for (let i = 0; i < 200 && g.observe().type !== 'end'; i++) { const acts = g.actions(); g.act(g.observe().type === 'choice' ? acts[acts.length - 1] : { type: 'advance' }, { by: 'human' }); }
  const again = createGame({ contents: H.contents, config: H.config, enforcePace: false, run: g.run(), strict: true });
  assert.deepEqual(again.run().events, g.run().events); assert.equal(again.problems().length, 0);
  // the game's rule check: a story with the same game twice in a row, and a missing band, is told so
  editText(d, 'content/ch1/story.ink', '# ask:Lift one pot. # point:pots # game:runes', '# ask:Lift one pot. # point:pots # game:dice');
  editJson(d, 'content/ch1/chapter.json', (c) => { c.games.pots = { sides: 6, bands: [{ upTo: 6, id: 'left' }] }; });
  const bad = await checksOf(d);
  assert.ok(!bad.games.ok); assert.match(bad.games.problems.join(' '), /no band leads to middle, right/);
  assert.match(bad.games.warnings.join(' '), /throw the die twice in a row \("hen", then "pots"\)/);
});
t('plain language: long sentences and hard words, by screen ID, for a demo story', async () => {
  const { sentencesOf, readSentence, isHard, syllables, baseOf } = await import('../lib/checks/plain.mjs');
  assert.deepEqual(sentencesOf('The wind is up. It bangs the gate! ¶ @Mr. Abara: Who is there? ¶ ^wren “Go,” she says. Then she goes.'), ['The wind is up.', 'It bangs the gate!', 'Who is there?', '“Go,” she says.', 'Then she goes.']);
  assert.equal(readSentence('The wind is up.').long, false);
  const long = readSentence('I woke in the hut with the river in my ears, and put out my hand to make sure of the case, as I have every morning since the spring.');
  assert.equal(long.words, 30); assert.equal(long.long, true);
  for (const w of ['gunwale', 'ampersand', 'alphabet', 'magnificent', 'apparatus']) assert.ok(isHard(w), `${w} is hard`);
  for (const w of ['animals', 'yesterday', 'together', 'carefully', 'remembered', 'families', 'careless', 'kindness', 'walking', 'stopped', 'river', 'gate']) assert.ok(!isHard(w), `${w} is not hard`);
  assert.ok(!isHard('Odalys', { name: true }), 'a name is not a hard word'); assert.ok(!isHard('ferrywoman', { allow: new Set(['ferrywoman']) }), 'the story may allow its own words');
  assert.deepEqual(readSentence('She leans on the gunwale, by Odalys.').hard, ['gunwale']);
  assert.equal(syllables('gate'), 1); assert.equal(syllables('river'), 2); assert.ok(baseOf('carries').includes('carry'));
  // on a story: it runs only for a demo story, names the screen, and warns unless the story asks for strict
  const d = fixtureStory('plain', 'hen-yard');
  editText(d, 'content/ch1/story.ink', 'The wind is up. It bangs the yard gate on its post.', 'The wind is up. It bangs the yard gate on its post with a magnificent and entirely unnecessary enthusiasm that nobody in the yard had asked it for at all.');
  const H = loaded(d); recordTranscripts(d, H.contents, H.config, { because: 'test' });
  let res = await checksOf(d);
  assert.ok(res['plain language'].ok, 'a warning by default'); assert.match(res['plain language'].warnings[0], /^1·1·1: 1 long sentence \(26 words; the limit is 18\).*hard words: magnificent, unnecessary, enthusiasm/);
  assert.ok(existsSync(join(d, 'build/plain-language.txt')));
  editJson(d, 'story.config.json', (c) => { c.plain = { strict: true }; });
  res = await checksOf(d); assert.ok(!res['plain language'].ok, 'strict: it fails'); assert.match(res['plain language'].problems[0], /^1·1·1:/);
  editJson(d, 'story.config.json', (c) => { c.plain = { strict: true, maxSentenceWords: 30, allow: ['magnificent', 'unnecessary', 'enthusiasm'] }; });
  res = await checksOf(d); assert.ok(res['plain language'].ok, 'the story sets its own limit and its own words');
  editJson(d, 'story.config.json', (c) => { c.features.demo = false; });
  res = await checksOf(d); assert.equal(res['plain language'], undefined, 'not a demo story: not read');
});
t('passports: one file per look, pasted word for word into every prompt; a reference is never rendered again', async () => {
  const art = await import('../lib/art.mjs'); const { readPassports } = await import('../lib/passports.mjs'); const { default: sharp } = await import('sharp');
  const d = fixtureStory('passports'); const quiet = () => {};
  const PROMPT = 'an old cattle dog with a grey muzzle, his left ear torn short at the tip';
  write(d, 'cast/bo/passport.md', `# Bo\n\nThe dog. Notes are never pasted.\n\nPrompt: ${PROMPT}\nFlaw: his left ear torn short at the tip\nReference: portrait-bo\n`);
  write(d, 'cast/bo@mud/passport.md', '# Bo, muddy\n\nPrompt: a muddy old cattle dog, his left ear torn short at the tip\nFlaw: his left ear torn short at the tip\n');
  const { passports, problems } = readPassports(d);
  assert.deepEqual(Object.keys(passports).sort(), ['bo', 'bo@mud']); assert.deepEqual(problems, []);
  assert.equal(passports.bo.flaw, 'his left ear torn short at the tip'); assert.equal(passports.bo.reference, 'portrait-bo');
  editJson(d, 'art/recipes.json', (r) => { r.items.push({ key: 'portrait-bo', kind: 'portrait', size: [768, 1024], roll: 5, people: ['bo'], name: 'Bo', subject: 'a portrait of a dog' }); });
  const rec = art.loadRecipes(d);
  const prompt = art.promptFor(rec.items.find((x) => x.key === 'portrait-bo'), rec);
  assert.ok(prompt.includes(PROMPT), 'the Prompt line is in the prompt, word for word'); assert.ok(!prompt.includes('Notes are never pasted'));
  const fake = async (out, it) => { await sharp({ create: { width: it.size[0], height: it.size[1], channels: 3, background: { r: 40, g: 90, b: 140 } } }).png().toFile(out); return { code: 0 }; };
  await art.render(d, { provider: fake, log: quiet, only: 'portrait-bo' });
  const { readLog } = await import('../lib/genlog.mjs');
  const line = readLog(d).lines.find((l) => l.key === 'portrait-bo');
  assert.ok(line && line.prompt.includes(PROMPT) && line.hash && line.take === 5 && line.verdict === 'open', 'the log keeps the whole prompt');
  await art.reroll(d, 'portrait-bo', { why: 'the ear is wrong', provider: fake, log: quiet });   // not picked yet: the reference is still being found
  art.pick(d, ['portrait-bo']);
  await assert.rejects(art.reroll(d, 'portrait-bo', { why: 'the ear is wrong again', provider: fake, log: quiet }), /reference picture of cast\/bo\/passport.md: a reference is never rendered again/);
  await art.render(d, { provider: fake, log: quiet }); art.pick(d, ['--all']); await art.pack(d, { log: quiet });
  let res = await checksOf(d); assert.ok(!res.generations.problems.some((x) => /older cast\/bo/.test(x)), 'made from the passport as it is');
  write(d, 'cast/bo/passport.md', read(d, 'cast/bo/passport.md').replace('a grey muzzle', 'a white muzzle'));
  res = await checksOf(d); assert.match(res.generations.problems.join(' '), /portrait-bo: its picked take was made from an older cast\/bo\/passport.md/);
  // two sources for one person, a flaw missing from the prompt, a person with neither: each refused by name
  editJson(d, 'art/recipes.json', (r) => { r.people = { ...(r.people || {}), bo: 'a dog' }; });
  assert.throws(() => art.loadRecipes(d), /"people": "bo" also has a passport/);
  editJson(d, 'art/recipes.json', (r) => { delete r.people.bo; r.items.push({ key: 'bg-yard', kind: 'bg', size: [1280, 800], roll: 1, people: ['june'], subject: 'a yard' }); });
  assert.throws(() => art.loadRecipes(d), /person "june" has no passport \(cast\/june\/passport.md\)/);
  write(d, 'cast/june/passport.md', '# June\nPrompt: a woman of seventy\nFlaw: reading glasses on her head\n');
  assert.throws(() => art.loadRecipes(d), /the flaw \("reading glasses on her head"\) is not in the Prompt line/);
});
t('generation log: only picked takes reach the build, for pictures and sounds; the log and its check', async () => {
  const art = await import('../lib/art.mjs'); const { readLog, foldLog, appendLog } = await import('../lib/genlog.mjs'); const { default: sharp } = await import('sharp');
  const d = fixtureStory('genlog'); const quiet = () => {};
  const fake = async (out, it) => { await sharp({ create: { width: it.size[0], height: it.size[1], channels: 3, background: { r: 40, g: 90, b: it.roll * 10 } } }).png().toFile(out); return { code: 0 }; };
  let res = await checksOf(d);
  assert.ok(res.generations.ok); assert.match(res.generations.warnings.join(' '), /no generations.jsonl: 0 pictures and 2 recorded beds are not accounted for/);
  await art.render(d, { provider: fake, log: quiet });
  await art.reroll(d, 'bg-hallway', { why: 'the window is on the wrong wall', provider: fake, log: quiet });
  art.pick(d, ['--all']); await art.pack(d, { log: quiet });
  const fold = foldLog(readLog(d).lines);
  const hall = fold.get('picture|bg-hallway');
  assert.deepEqual([...hall.values()].map((t) => `${t.take} ${t.verdict}`), ['7 rejected', '8 picked'], 'the thrown-away roll and the picked one');
  assert.equal([...hall.values()][0].why, 'the window is on the wrong wall');
  res = await checksOf(d);
  assert.ok(!res.generations.ok, 'the recorded bed has no take yet'); assert.match(res.generations.problems.join(' '), /sound bed "rain": no picked take/);
  appendLog(d, { kind: 'sound', key: 'rain', take: 1, tool: 'a recording', file: 'rain-window', source: 'https://example.org/rain', verdict: 'open' });
  res = await checksOf(d); assert.match(res.generations.problems.join(' '), /sound bed "rain": no picked take in generations.jsonl \(takes: 1 open\)/);
  appendLog(d, { kind: 'sound', key: 'rain', take: 1, verdict: 'picked' });
  appendLog(d, { kind: 'sound', key: 'near', take: 1, tool: 'the same recording, quieter', file: 'rain-window', verdict: 'picked' });
  res = await checksOf(d); assert.ok(res.generations.ok, res.generations.problems.join(' | ')); assert.match(res.generations.notes.join(' '), /served pictures and 2 of 2 recorded beds trace to a picked take/);
  // a served picture whose roll is not the picked one, and a verdict with no take
  editJson(d, 'art/recipes.json', (r) => { r.items.find((x) => x.key === 'bg-door').roll = 99; });
  appendLog(d, { kind: 'picture', key: 'bg-ghost', take: 3, verdict: 'picked' });
  res = await checksOf(d);
  assert.match(res.generations.problems.join(' '), /bg-door: served, but its take 99 is not picked/); assert.match(res.generations.problems.join(' '), /a verdict for picture bg-ghost take 3 with no take before it/);
  // the command line
  const r = spawnSync(process.execPath, [join(ENGINE, 'bin/every-road.mjs'), 'log'], { cwd: d, encoding: 'utf8' });
  assert.match(r.stdout, /picture\s+bg-hallway\s+take 8\s+picked/);
});
t('generation log: the author\'s own picture (put in art/render/, never rendered) is picked, packed and passes the generations check', async () => {
  const art = await import('../lib/art.mjs'); const { readLog, foldLog } = await import('../lib/genlog.mjs'); const { default: sharp } = await import('sharp');
  const d = tmpStory('ownpic'); const quiet = () => {};
  write(d, 'art/recipes.json', JSON.stringify({ style: 'My own drawings.', items: [{ key: 'bg-door', kind: 'bg', size: [1280, 800], roll: 1, subject: 'a door at night' }] }));
  mkdirSync(join(d, 'art/render'), { recursive: true });
  await sharp({ create: { width: 1600, height: 1000, channels: 3, background: { r: 70, g: 60, b: 90 } } }).jpeg().toFile(join(d, 'art/render/bg-door.jpg'));
  art.pick(d, ['bg-door']); art.pick(d, ['bg-door']);   // picked twice: still one take
  await art.pack(d, { log: quiet });
  const takes = [...foldLog(readLog(d).lines).get('picture|bg-door').values()];
  assert.equal(takes.length, 1); assert.equal(takes[0].verdict, 'picked'); assert.match(takes[0].tool, /author's own picture/); assert.equal(takes[0].file, 'bg-door.jpg');
  assert.equal(readLog(d).lines.filter((l) => l.tool).length, 1, 'one take line, however often it is picked');
  const res = await checksOf(d); assert.ok(res.generations.ok, res.generations.problems.join(' | '));
});
t('play: a screen at a time through the agent door, with screen IDs, numbered offers, no hidden value', async () => {
  const d = fixtureStory('play', 'hen-yard'); const H = loaded(d);
  const { stepPlay } = await import('../lib/step.mjs');
  assert.equal(stepPlay(d).code, 2, 'no run yet');
  let r = stepPlay(d, { fresh: true });
  assert.equal(r.code, 0); assert.match(r.text, /\[1·1·1\]\nThe wind is up\./); assert.match(r.text, /\? Hold the gate\. Press and keep hold\.\s+\[a small game, grip: press and keep hold/);
  assert.match(r.text, /1\. Hold on\n  2\. \(do nothing, and let the time run out\)/);
  assert.equal(stepPlay(d, { pick: 7 }).code, 2, 'a number that is not on offer');
  r = stepPlay(d, { pick: 1 });
  assert.match(r.text, /\(you took: Hold on\)/);
  const id1 = JSON.parse(read(d, 'build/play.json')).run.run; stepPlay(d, { fresh: true, save: 'build/play2.json' }); assert.notEqual(JSON.parse(read(d, 'build/play2.json')).run.run, id1, 'every new run is a run of its own (so the die is not the same every time)'); assert.match(r.text, /a small game, dice: a die: flick it/); assert.match(r.text, /1\. throw the die/);
  const names = Object.keys(H.contents.chapters[0].story ? {} : {});
  for (let i = 0; i < 20 && !/The story is over/.test(r.text); i++) {
    for (const v of ['"gate"', '"hen"', 'effects', 'bands', 'glint']) assert.ok(!r.text.includes(v), `no hidden value (${v}) in what is shown`);
    r = stepPlay(d, { pick: 1 });
  }
  assert.match(r.text, /══ End of Chapter 1: Night in the yard\. ══/); assert.match(r.text, /The story is over\./);
  assert.ok(existsSync(join(d, 'build/play.json')));
  void names;
  // two chapters: continuing past the first end card shows the second chapter's first screen, not the one after it
  const t2 = fixtureStory('play2');
  let q = stepPlay(t2, { fresh: true });
  for (let i = 0; i < 30 && !/End of Chapter 1/.test(q.text); i++) q = stepPlay(t2, { pick: 1 });
  assert.match(q.text, /1\. Continue to the next chapter/);
  q = stepPlay(t2, { pick: 1 });
  assert.match(q.text, /\[2·1·1\]/, 'the next chapter starts on its first screen');
  // a die says what it landed on; three stones say which one stands out and what was under them
  const h = fixtureStory('play3', 'hen-yard'); stepPlay(h, { fresh: true });
  q = stepPlay(h, { pick: 1 }); q = stepPlay(h, { pick: 1 });
  assert.match(q.text, /\(rolled [1-6]\)/); assert.match(q.text, /\(of the three, the middle pot is the one that stands out\)/);
  q = stepPlay(h, { pick: 1 }); assert.match(q.text, /\(all three turn over: The left pot: An egg; The middle pot: A chick; The right pot: A snail\)/);
});
t('init: a one-page bible, a cast folder and an empty generation log; the bible is planning', async () => {
  const d = tmpStory('bible');
  assert.match(read(d, 'BIBLE.md'), /^# Story bible: Test bible/); assert.match(read(d, 'BIBLE.md'), /## The premise test/);
  assert.ok(existsSync(join(d, 'cast'))); assert.equal(read(d, 'generations.jsonl'), '');
  assert.match(read(d, '.gitignore'), /^BIBLE\.md$/m);
  // a long line of the bible copied onto a served page is caught like any planning line
  write(d, 'BIBLE.md', `${read(d, 'BIBLE.md')}\nA storm is coming to a small ranch, and you have one evening to save what you can.\n`);
  editJson(d, 'story.config.json', (c) => { c.description = 'A storm is coming to a small ranch, and you have one evening to save what you can.'; });
  const res = await checksOf(d);
  assert.match([...res.forbidden.problems, ...res.forbidden.warnings].join(' '), /BIBLE\.md/);
});
t('the walk catches a long stretch with nothing to do', async () => {
  const c = await fresh('idle', (d) => editText(d, 'content/ch1/story.ink', 'Someone knocks at the door, three times, and then waits. #', 'It is late.\nThe house is quiet.\nThe clock ticks.\nThe fire is low.\nSomeone knocks at the door, three times, and then waits. #'));
  assert.equal(c.walk.ok, false); assert.match(c.walk.problems.join(' '), /screens with nothing to do/);
});

t('narration: a clip for each paragraph by its own words, the same in the page and the recorder; the config checked', async () => {
  const { narrKey, spoken, speakerOf, paragraphsOf, narrationOf, manifestPath, clipPath } = await import('../engine/core/narr-key.js');
  assert.match(narrKey('The wind is already in the grass.'), /^[0-9a-z]{11}$/);
  assert.equal(narrKey('The wind  is already\nin the grass.'), narrKey('The wind is already in the grass.'), 'white space does not change the key');
  assert.notEqual(narrKey('The wind is already in the grass.'), narrKey('The wind is already in the grass!'), 'a changed word or mark is a new clip');
  assert.equal(narrKey('^june @June: Storm\'s nearly on us.'), narrKey('“Storm\'s nearly on us.”'), 'a spoken line: the portrait, the name and the page\'s quote marks are not part of it');
  assert.equal(speakerOf('^june @June: Storm\'s nearly on us.'), 'June'); assert.equal(speakerOf('Plain words.'), '');
  assert.equal(spoken('◆ The gate held.'), ''); assert.equal(narrKey('◆ The gate held.'), '', 'a ◆ note is not read');
  assert.deepEqual(paragraphsOf('One. ¶ Two.  ¶  ¶ Three.'), ['One.', 'Two.', 'Three.']);
  assert.equal(narrationOf({}), null); assert.equal(narrationOf({ narration: { enabled: false, voices: { a: {} } } }), null);
  const n = narrationOf({ narration: { voice: 'b', voices: { a: { label: 'A' }, b: { label: 'B' } }, samples: { screens: ['1·1·1'] } } });
  assert.equal(n.voice, 'b'); assert.deepEqual(n.samples.voices, ['a', 'b']); assert.equal(n.base, 'sound/narration/');
  assert.equal(narrationOf({ narration: { voice: 'z', voices: { a: { label: 'A' } } } }).voice, '', 'a voice that is not listed reads nothing');
  assert.equal(manifestPath('a', 'ch1'), 'a/ch1.json'); assert.equal(clipPath('a', 'ch1', 'k'), 'a/ch1/k.m4a');
  // the config check
  const d = await tmpStory('narr-config');
  const good = { voice: '', voices: { a: { label: 'An older man', engine: 'kokoro', voice: 'am_onyx', speed: 0.85 } }, samples: { screens: ['1·1·1'], voices: ['a'] } };
  editJson(d, 'story.config.json', (c) => { c.narration = good; });
  assert.deepEqual(checkConfig(withDefaults(readConfig(d)), d).filter((x) => /narration/.test(x)), []);
  editJson(d, 'story.config.json', (c) => { c.narration = { voice: 'x', voices: { 'Bad Id': { label: '', engine: 'cloud', voice: 'nope', speed: 3 } }, samples: { screens: ['one'] } }; });
  let bad = ''; try { bad = checkConfig(withDefaults(readConfig(d)), d).join('\n'); } catch (e) { bad = (e.problems || [e.message]).join('\n'); }
  for (const want of [/"Bad Id" is not an id/, /label/, /engine: "kokoro"/, /voice: the engine's own voice name/, /speed: from 0.7 to 1.3/, /narration.voice: "x" is not one/, /samples.screens/]) assert.match(bad, want);
  editJson(d, 'story.config.json', (c) => { c.narration = { ...good, roads: 2.5 }; });
  assert.ok(checkConfig(withDefaults(readConfig(d)), d).some((x) => /narration.roads/.test(x)), 'roads is a whole number');
  assert.equal(narrationOf({ narration: { ...good, roads: 3000 } }).roads, 3000); assert.equal(narrationOf({ narration: good }).roads, 400);
  editJson(d, 'story.config.json', (c) => { c.narration = good; });
  // the recorder's list: the same keys the page makes, the question after its passage, on the screen IDs the dev bar shows
  const { collect } = await import('../lib/narrate.mjs');
  const { data } = await import('../lib/build.mjs').then((m) => m.buildData(d, { quiet: true }));
  const items = collect({ contents: { chapters: data.chapters }, config: data.config }, { screens: ['1·1·1', '1·1·2'] });
  assert.ok(items.length >= 2, JSON.stringify(items));
  for (const it of items) { assert.match(it.screen, /^1·1·[12]$/); assert.equal(it.key, narrKey(it.text)); assert.ok(it.words > 0); }
  assert.ok(items.some((it) => it.kind === 'ask'), 'the question under a passage is read too');
  const all = collect({ contents: { chapters: data.chapters }, config: data.config }, { chapter: 'ch1', roads: 20 });
  assert.ok(all.length >= items.length && new Set(all.map((x) => x.key)).size === all.length, 'a whole chapter: each paragraph once');
});
t('narration: the recorder hears a pick of cards with any cards in any order (the kids sample)', async () => {
  const { collect } = await import('../lib/narrate.mjs');
  const { data } = await import('../lib/build.mjs').then((m) => m.buildData(join(ENGINE, 'stories/loud-barn'), { quiet: true }));
  const all = collect({ contents: { chapters: data.chapters }, config: data.config }, { chapter: 'ch1', roads: 200 });
  // "Daisy the cow. Pickles the pig. And Fluff the sheep. …": the walk alone offers 8 casts (windows over the cards)
  const casts = new Set(all.filter((it) => / the [a-z]+\. .+ the [a-z]+\. And .+ the [a-z]+\./.test(it.text)).map((it) => it.text.split('.').slice(0, 3).join('.')));
  assert.ok(casts.size > 40, `${casts.size} different casts heard in 200 roads`);
});
t('narration: a public build carries only the chosen voice; the voices page is the preview\'s alone', async () => {
  const d = await tmpStory('narr-build');
  editJson(d, 'story.config.json', (c) => { c.chapters[0].release = 'live'; c.narration = { voice: 'b', voices: { a: { label: 'A voice', engine: 'kokoro', voice: 'am_onyx' }, b: { label: 'B voice', engine: 'kokoro', voice: 'af_heart' } }, samples: { screens: ['1·1·1'], voices: ['a', 'b'] } }; });
  for (const v of ['a', 'b']) { write(d, `public/sound/narration/${v}/ch1.json`, JSON.stringify({ v: 1, voice: v, chapter: 'ch1', clips: { k1: { ms: 900, words: 3, screen: '1·1·1', kind: 'line', text: 'Three words here.' } } })); write(d, `public/sound/narration/${v}/ch1/k1.m4a`, 'x'); }
  const pre = await buildSite(d);
  assert.ok(existsSync(join(pre.dist, 'voices/index.html')), 'the preview has the voices page');
  const page = readFileSync(join(pre.dist, 'voices/index.html'), 'utf8');
  assert.match(page, /"label":"A voice"/); assert.match(page, /"label":"B voice"/); assert.match(page, /noindex/); assert.doesNotMatch(page, /__[A-Z_]+__/);
  assert.ok(existsSync(join(pre.dist, 'sound/narration/a/ch1/k1.m4a')));
  const pub = await buildSite(d, { publicBuild: true });
  assert.ok(!existsSync(join(pub.dist, 'voices')), 'no voices page in a public build');
  assert.ok(!existsSync(join(pub.dist, 'sound/narration/a')), 'a sample voice is not shipped');
  assert.ok(existsSync(join(pub.dist, 'sound/narration/b/ch1/k1.m4a')), 'the chosen voice is');
});

// ── The kids edition, pick your cast, sticker scenes (0.0.21) ──
const KIDS_SRC = join(ENGINE, 'stories/loud-barn');
const kidsCopy = (name = 'kids') => { const d = mkdtempSync(join(tmpdir(), `every-road-${name}-`)); cpSync(KIDS_SRC, d, { recursive: true, filter: (src) => !/\/(build|dist|dist-public|node_modules)(\/|$)/.test(src.slice(KIDS_SRC.length)) }); kidsDirs.push(d); return d; };
const kidsDirs = [];
t('kids edition: the config refuses an agent, a chain, demo mode, a run held by the Worker and every game against the clock', () => {
  const base = withDefaults(readConfig(KIDS_SRC));
  assert.deepEqual(checkConfig(base, KIDS_SRC), []);
  const bad = (fn, re) => { const c = JSON.parse(JSON.stringify(base)); fn(c); const p = checkConfig(c, KIDS_SRC); assert.ok(p.some((x) => re.test(x)), `expected ${re} in ${p.join(' | ')}`); };
  bad((c) => { c.agents = { enabled: true, seats: ['together'], crew: [], outside: true }; c.runs.authority = 'worker'; }, /no agent seat in the kids edition/);
  bad((c) => { c.chain = { enabled: true, network: 'preprod', perChoice: true, anchor: false }; }, /no chain in the kids edition/);
  bad((c) => { c.runs.authority = 'worker'; }, /lives only in the browser/);
  bad((c) => { c.features.demo = true; }, /demo mode is off/);
  for (const g of ['timed', 'tap', 'hold', 'grip', 'gather', 'whistle', 'tug', 'lift']) bad((c) => { c.content.minigames = ['cast', g]; }, /against the clock/);
  bad((c) => { c.edition = 'toddler'; }, /edition: "toddler" is not one of/);
  assert.equal(withDefaults({}).edition, 'full', 'a story that says nothing is the full edition, as always');
});
t('pick your cast: a pick fills each value and the card\'s words, in order; a bad pick is refused; the walk is offered every card', () => {
  const cast = MINIGAMES.cast;
  const params = { pick: 2, vars: ['a', 'b'], cards: [{ id: 'cow', name: 'Daisy', art: 'sticker.cow', kind: 'cow' }, { id: 'pig', name: 'Pickles', art: 'sticker.pig', kind: 'pig' }, { id: 'hen', name: 'Penny', art: 'sticker.hen', kind: 'hen' }] };
  const cp = { choices: [{ id: 'go', index: 0, text: 'Go', hidden: false }], timed: 0, hold: 0, grip: 0 };
  const r = cast.resolve({ cp, input: { kind: 'cast', ids: ['hen', 'cow'] }, params });
  assert.equal(r.id, 'go');
  assert.deepEqual(r.effects, [{ set: 'a', to: 'hen' }, { set: 'a_name', to: 'Penny' }, { set: 'a_art', to: 'sticker.hen' }, { set: 'a_kind', to: 'hen' }, { set: 'b', to: 'cow' }, { set: 'b_name', to: 'Daisy' }, { set: 'b_art', to: 'sticker.cow' }, { set: 'b_kind', to: 'cow' }]);
  for (const ids of [['hen'], ['hen', 'hen'], ['hen', 'fox'], ['hen', 'cow', 'pig']]) assert.throws(() => cast.resolve({ cp, input: { kind: 'cast', ids }, params }), /pick 2 different cards/);
  const moves = cast.moves(cp, { minChoiceMs: 1 }, params);
  assert.equal(moves.length, 3); assert.deepEqual(new Set(moves.flatMap((m) => m.input.ids)), new Set(['cow', 'pig', 'hen']));
  assert.equal(cast.wrong(cp, params), '');
  assert.match(cast.wrong({ ...cp, timed: 6 }, params), /never against the clock/);
  assert.match(cast.wrong(cp, { ...params, pick: 3 }), /is no choice/);
  assert.match(cast.wrong(cp, { ...params, vars: ['a'] }), /"vars": 2 story value names/);
  assert.match(cast.wrong(cp, { ...params, cards: [...params.cards, { id: 'cow', name: 'x', art: 'sticker.x' }] }), /listed twice/);
  assert.deepEqual(Object.keys(cast.public(params)).sort(), ['cards', 'go', 'pick', 'start', 'title'], 'the reader sees the cards, not the other words the story keeps');
  assert.deepEqual(Object.keys(cast.public(params).cards[0]).sort(), ['art', 'id', 'name']);
});
t('pick your cast: the picks are one event each, carried in the log and re-played byte for byte; the story says the names', () => {
  const K = loaded(kidsCopy('cast'));
  const g = createGame({ contents: K.contents, config: K.config, enforcePace: false });
  for (let i = 0; i < 200; i++) {
    const o = g.observe(); if (o.type === 'end') break;
    if (o.type === 'choice') { if (o.game && o.game.id === 'cast') g.act({ type: 'play', input: { kind: 'cast', ids: o.point === 'place' ? ['barn-sea'] : ['goat', 'duck', 'dog'] } }); else g.act({ type: 'choose', id: g.listChoices()[1].id }); continue; }
    g.act({ type: 'advance' });
  }
  const st = g.state().vars;
  assert.equal(st.place, 'barn-sea'); assert.equal(st.place_where, 'in the dunes by the sea');
  assert.deepEqual([st.friend1, st.friend2, st.friend3], ['goat', 'duck', 'dog']);
  assert.deepEqual([st.friend1_name, st.friend2_name, st.friend3_name], ['Gus', 'Dot', 'Biscuit']);
  const text = g.seen().map((b) => b.text).join(' ');
  assert.match(text, /Gus the goat\. Dot the duck\. And Biscuit the dog\./); assert.match(text, /MEHHH-zzz/); assert.match(text, /HIC! Quack!/); assert.match(text, /Goodnight, Gus\. Goodnight, Dot\. Goodnight, Biscuit\./);
  assert.ok(g.seen().some((b) => b.tags.bg === 'barn-sea'), 'the picture is the place that was picked');
  const ev = g.run().events.find((e) => e.point === 'friends');
  assert.deepEqual(ev.data, { input: { kind: 'cast', ids: ['goat', 'duck', 'dog'] } });
  assert.equal(replayRun(g.run(), K.contents, { config: K.config }).ok, true);
  const bad = JSON.parse(JSON.stringify(g.run())); bad.events.find((e) => e.point === 'friends').data.input.ids = ['goat', 'duck', 'pig'];
  assert.throws(() => replayRun(bad, K.contents, { config: K.config }), /came out different on re-play/, 'a changed pick does not re-play');
});
t('sticker scenes: a tag reads into who stands where; mistakes are named; a sticker shows the card a value holds', () => {
  const { list, problems } = parseStickers('friend1 at 24 86, cow at 52 88 big flip, friend3 at 78 86 drag sleep hop');
  assert.deepEqual(problems, []);
  assert.deepEqual(list.map((s) => [s.who, s.x, s.y, s.size, s.flip, s.drag, s.sleep, s.hop]), [['friend1', 24, 86, '', false, false, false, false], ['cow', 52, 88, 'big', true, false, false, false], ['friend3', 78, 86, '', false, true, true, true]]);
  assert.deepEqual(parseStickers('none').list, []);
  assert.match(parseStickers('friend1 86').problems[0], /write it as/);
  assert.match(parseStickers('friend1 at 24 186').problems[0], /0 to 100/);
  assert.match(parseStickers('friend1 at 24 86 wobble').problems[0], /wobble is not a sticker word/);
  assert.match(parseStickers('friend1 at 24 86 big small').problems[0], /big or small/);
  const cards = stickerCards([{ meta: { games: { p: { cards: [{ id: 'cow', name: 'Daisy', art: 'sticker.cow', sound: 'moo' }] } } } }]);
  assert.equal(cardFor('friend1', { friend1: 'cow' }, cards).name, 'Daisy');
  assert.equal(cardFor('cow', {}, cards).id, 'cow');
  assert.equal(cardFor('friend2', { friend2: '' }, cards), null, 'a value not picked yet shows nothing');
});
t('kids edition: the build has none of the seat\'s code, no agent page, a line on the title screen, and a Worker that serves files only', async () => {
  const d = kidsCopy('build');
  const { dist } = await buildSite(d);
  const js = readFileSync(join(dist, 'game.js'), 'utf8');
  for (const m of SEAT_MARKS) assert.ok(!js.includes(m), `${m} is not in a kids bundle`);
  assert.ok(!existsSync(join(dist, 'agent')) && !existsSync(join(dist, 'llms.txt')));
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  assert.match(html, /id="kidsNote">A picture book to play together\. No sign-in, no ads, no AI/); assert.doesNotMatch(html, /agentDoor|<!--KIDS-->/);
  assert.equal(JSON.parse(readFileSync(join(dist, 'card.json'), 'utf8')).edition, 'kids');
  const w = JSON.parse(readFileSync(writeWranglerConfig(d, readConfig(d), 'preview'), 'utf8'));
  assert.ok(!w.durable_objects); assert.deepEqual(w.assets.run_worker_first, ['/sound/*']);
  assert.match(readFileSync(w.main, 'utf8'), /worker\/files\.js/); assert.doesNotMatch(readFileSync(w.main, 'utf8'), /agents|HeldRun/);
  const env = { ASSETS: { fetch: async () => new Response('nope', { status: 404 }) } };
  assert.equal((await createFilesWorker().fetch(new Request('https://k.example/agent/v1/pair', { method: 'POST', body: '{}' }), env)).status, 404);
  // and the full edition is as it was: the seat's code is in Storm Night's bundle
  const sn = await buildSite(join(ENGINE, 'stories/storm-night'));
  assert.ok(SEAT_MARKS.some((m) => readFileSync(join(sn.dist, 'game.js'), 'utf8').includes(m)), 'the full edition still has its seat');
  assert.ok(!('edition' in JSON.parse(readFileSync(join(sn.dist, 'card.json'), 'utf8'))), 'a full story\'s card.json is unchanged');
});
t('kids edition: an import from engine/agents/ in a kids build stops the build', async () => {
  const { default: esbuild } = await import('esbuild');
  const d = mkdtempSync(join(tmpdir(), 'every-road-kidsimport-')); kidsDirs.push(d);
  writeFileSync(join(d, 'entry.js'), `import { createAgentDoor } from ${JSON.stringify(join(ENGINE, 'engine/agents/door.js'))}; console.log(createAgentDoor);`);
  const plugin = { name: 'every-road-kids', setup(b) { b.onResolve({ filter: /(^|\/)agents\// }, (a) => ({ errors: [{ text: `a kids build has no agent code: ${a.path}` }] })); } };
  await assert.rejects(esbuild.build({ entryPoints: [join(d, 'entry.js')], bundle: true, write: false, logLevel: 'silent', plugins: [plugin] }), /a kids build has no agent code/);
});
t('kids edition: the fast checks pass on the sample, with the kids check proving K1 to K4', async () => {
  const d = kidsCopy('checks');
  const r = Object.fromEntries((await runChecks(d, { paths: 150 })).map((x) => [x.name, x]));
  for (const [k, v] of Object.entries(r)) assert.ok(v.ok, `${k}: ${v.problems.join('; ')}`);
  assert.ok(r.kids && r['plain language'], 'the kids check and the plain-language check both run for a kids story');
  assert.ok(r.kids.notes.some((n) => /^K1: .*404 at the door/.test(n)) && r.kids.notes.some((n) => /^K2: /.test(n)) && r.kids.notes.some((n) => /^K4: /.test(n)));
});
t('pictures: a cream border down a background is found, a pale floor or a cropped picture is not', async () => {
  const { createRequire } = await import('node:module'); const sharp = createRequire(import.meta.url)('sharp'); const { edgeFractions } = await import('../lib/checks/pictures.mjs');
  const W = 320, H = 200, sky = { r: 20, g: 40, b: 80 }, cream = { r: 250, g: 244, b: 212 };
  const pic = (parts) => sharp({ create: { width: W, height: H, channels: 3, background: sky } }).composite(parts.map(([w, h, left, top, c]) => ({ input: { create: { width: w, height: h, channels: 3, background: c } }, left, top }))).png().toBuffer();
  const framed = await edgeFractions(await pic([[24, H, 0, 0, cream], [30, H, W - 30, 0, cream]]), sharp);
  assert.ok(framed.left >= 0.85 && framed.right >= 0.85, 'a cream frame down both sides is found');
  const floor = await edgeFractions(await pic([[W, 90, 0, 110, cream]]), sharp);   // pale sand or snow in the lower half, all the way across
  assert.ok(floor.left < 0.05 && floor.right < 0.05, 'a pale floor is the picture, not a border');
  const cropped = await edgeFractions(await sharp(await pic([[24, H, 0, 0, cream], [30, H, W - 30, 0, cream]])).extract({ left: 30, top: 0, width: W - 70, height: H }).png().toBuffer(), sharp);
  assert.ok(cropped.left < 0.05 && cropped.right < 0.05, 'the same picture with its border cropped off passes');
  // a blank render fails (LESSONS.md); one with something in it does not
  const { checkPictures } = await import('../lib/checks/pictures.mjs'); const { buildData } = await import('../lib/build.mjs');
  const d = tmpStory('flat'); writeFileSync(join(d, 'public/art/flat.webp'), await sharp({ create: { width: 320, height: 200, channels: 3, background: { r: 30, g: 30, b: 34 } } }).webp().toBuffer());
  writeFileSync(join(d, 'public/art/busy.webp'), await pic([[24, 60, 40, 30, cream], [80, 40, 160, 120, { r: 200, g: 90, b: 40 }]]).then((b) => sharp(b).webp().toBuffer()));
  editJson(d, 'public/art/manifest.json', (m) => { m.items = { 'bg.flat': { src: 'flat.webp' }, 'bg.busy': { src: 'busy.webp' } }; });
  const r = await checkPictures({ root: d, config: buildData(d, { quiet: true }).data.config });
  assert.ok(r.problems.some((p) => /^bg\.flat: the picture is nearly flat/.test(p)) && !r.problems.some((p) => p.startsWith('bg.busy')), r.problems.join('; '));
});
t('release ready (LESSONS.md): a public build carries nothing of a chapter not live; stand-ins are listed and fail on a live chapter; the card counts true and its share link carries the card\'s mark', async () => {
  const { checkRelease } = await import('../lib/checks/release.mjs'); const { walk } = await import('../lib/walk.mjs'); const { buildSite, buildData } = await import('../lib/build.mjs');
  const d = tmpStory('release', (x) => addChapterTwo(x));
  editJson(d, 'story.config.json', (c) => { c.chapters[0].release = 'live'; c.sites = { preview: 'https://preview.example', live: 'https://live.example' }; });
  editJson(d, 'public/art/manifest.json', (m) => { for (const it of Object.values(m.items)) if (/\.svg$/.test(it.src)) { const f = it.src.replace(/\.svg$/, '.webp'); write(d, `public/art/${f}`, 'x'); it.src = f; } });
  // Chapter 2's narration manifest and a clip, in public/: the public build must leave them out
  write(d, 'public/sound/narration/a/ch2.json', JSON.stringify({ clips: { k1: { text: 'the neighbour' } } })); write(d, 'public/sound/narration/a/ch2/k1.m4a', 'x');
  const r1 = Object.fromEntries((await runChecks(d, { paths: 120 })).map((x) => [x.name, x]));
  assert.ok(r1['release ready'].ok, `clean: ${r1['release ready'].problems.join('; ')}`);
  assert.ok(!existsSync(join(d, 'dist-public/sound/narration/a/ch2.json')) && !existsSync(join(d, 'dist-public/sound/narration/a/ch2')), 'the public build left out the next chapter\'s narration');
  assert.ok(existsSync(join(d, 'dist/sound/narration/a/ch2.json')), 'the preview keeps it');
  assert.ok(r1['release ready'].notes.some((n) => /the link to post for this release: https:\/\/live\.example\/\?v=[0-9a-f]{10}/.test(n)), 'the link to post is named');
  const { data } = buildData(d, { quiet: true }); const ctx = { root: d, config: data.config, walked: walk({ contents: { chapters: data.chapters }, config: data.config, graphs: data.graphs, paths: 120 }) };
  // planted: a leak of Chapter 2's words and file, a card edited after the build, a stand-in on the live chapter
  const ch2Line = ctx.walked.runs.flatMap((r) => (r.chapters.ch2 || { text: [] }).text).flatMap((t) => String(t).split(/(?<=[.!?…])\s+/)).find((x) => x.split(/\s+/).length >= 8);
  assert.ok(ch2Line, 'the test needs a long sentence of Chapter 2');
  write(d, 'dist-public/extra.json', JSON.stringify({ note: ch2Line })); write(d, 'dist-public/sound/narration/a/ch2.json', '{}');
  editJson(d, 'dist-public/card.json', (c) => { c.description = 'changed after the build'; });
  const r2 = checkRelease(ctx);
  assert.ok(!r2.ok && r2.problems.some((p) => /extra\.json: holds words of a chapter that is not live/.test(p)) && r2.problems.some((p) => /ch2\.json: named for a chapter that is not live/.test(p)) && r2.problems.some((p) => /share link's mark is not the card's/.test(p)), r2.problems.join('; '));
  await buildSite(d, { publicBuild: true });
  editJson(d, 'public/art/manifest.json', (m) => { const k = Object.keys(m.items).find((x) => x.startsWith('bg.')); m.items[k].draft = true; });
  const r3 = checkRelease(ctx);
  assert.ok(!r3.ok && r3.problems.some((p) => /^ch1: DRAFT ART: bg\.\S+ \(marked draft\): a live chapter shows a stand-in/.test(p)), r3.problems.join('; '));
});
t('public build leak gate (0.0.33): shared data loses notes, a hidden chapter\'s keys and kinds; CSS has no comments; escaped words, short pieces, keys, screen IDs and CSS comments are all found', async () => {
  const { checkRelease } = await import('../lib/checks/release.mjs'); const { walk } = await import('../lib/walk.mjs'); const { buildData, publicSystem } = await import('../lib/build.mjs');
  const d = tmpStory('leakgate', (x) => addChapterTwo(x));
  editJson(d, 'story.config.json', (c) => { c.chapters[0].release = 'live'; });
  editJson(d, 'public/art/manifest.json', (m) => { for (const it of Object.values(m.items)) if (/\.svg$/.test(it.src)) { const f = it.src.replace(/\.svg$/, '.webp'); write(d, `public/art/${f}`, 'x'); it.src = f; } });
  // Chapter 2 names a sound kind and a mood no live chapter uses; the shared sounds carry a note and a ch2-keyed map
  editText(d, 'content/ch2/story.ink', '# ctx:Next door. Morning.', '# ctx:Next door. Morning. # fx:neighbourhum # mood:secretmood');
  const sndF = join(d, 'content/shared/sounds.json'); const snd = existsSync(sndF) ? JSON.parse(readFileSync(sndF, 'utf8')) : {};
  Object.assign(snd, { kinds: { ...(snd.kinds || {}), neighbourhum: [] }, moods: { ...(snd.moods || {}), secretmood: {} }, scenes: { 'ch1:scene1': 'a', 'ch2:scene1': 'the neighbour knocks' }, _note: 'Chapter 2 opens next door' });
  write(d, 'content/shared/sounds.json', JSON.stringify(snd));
  const { data } = buildData(d, { quiet: true, publicBuild: true });
  const ss = data.system.sounds;
  assert.ok(!('_note' in ss) && !('ch2:scene1' in ss.scenes) && ss.scenes['ch1:scene1'] === 'a', JSON.stringify(ss.scenes));
  assert.ok(!('neighbourhum' in ss.kinds) && !('secretmood' in ss.moods), 'a kind and a mood only Chapter 2 names are left out');
  { // the story's default sound stays, though only Chapter 2's ink names it (outside review M3)
    const cfg0 = JSON.parse(readFileSync(join(d, 'story.config.json'), 'utf8')); editJson(d, 'story.config.json', (c) => { c.sound = { default: 'neighbourhum' }; });
    const { data: dd } = buildData(d, { quiet: true, publicBuild: true }); assert.ok('neighbourhum' in dd.system.sounds.kinds, 'the default sound kind is kept');
    write(d, 'story.config.json', JSON.stringify(cfg0, null, 2)); }
  const [, dropped] = publicSystem({ x: [{ chapter: 'ch2', line: 'a' }, { chapter: 'ch1' }] }, d, JSON.parse(readFileSync(join(d, 'story.config.json'), 'utf8')));
  assert.ok(dropped.some((x) => /chapter ch2/.test(x)), dropped.join(', '));
  const r1 = Object.fromEntries((await runChecks(d, { paths: 120 })).map((x) => [x.name, x]));
  assert.ok(r1['release ready'].ok, `clean: ${r1['release ready'].problems.join('; ')}`);
  assert.ok(!/\/\*/.test(readFileSync(join(d, 'dist-public/style.css'), 'utf8')), 'the public stylesheet has no comments');
  assert.ok(/\/\*/.test(readFileSync(join(d, 'dist/style.css'), 'utf8')), 'the preview keeps them');
  const { data: full } = buildData(d, { quiet: true }); const ctx = { root: d, config: full.config, walked: walk({ contents: { chapters: full.chapters }, config: full.config, graphs: full.graphs, paths: 120 }) };
  // planted, one at a time: each would have passed the old check (sentences of 8+ words, as written)
  const plant = (file, text) => { write(d, `dist-public/${file}`, text); const r = checkRelease(ctx); rmSync(join(d, `dist-public/${file}`)); return r; };
  const esc = (t) => [...t].map((ch) => (/[a-z ]/i.test(ch) ? ch : `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)).join('');
  const shortPiece = 'Keep it';   // too short to search: two words
  const r2 = plant('a.js', `var x="${esc('I tell you. You laugh, and the morning goes on.')}"`);
  assert.ok(!r2.ok && r2.problems.some((p) => /ch2: "I tell you\. You laugh/.test(p) || /ch2: "You laugh, and the morning goes on/.test(p)), r2.problems.join('; '));
  const r3 = plant('b.json', JSON.stringify({ map: { 'ch2:scene1': 1 } })); assert.ok(r3.problems.some((p) => /"ch2:" is in/.test(p)), r3.problems.join('; '));
  const r4 = plant('c.txt', 'see 2·1·3 for the knock'); assert.ok(r4.problems.some((p) => /one of its screens \(2·n·n\)/.test(p)), r4.problems.join('; '));
  const r5 = plant('d.css', '.x { color: red } /* the neighbour */'); assert.ok(r5.problems.some((p) => /d\.css still has comments/.test(p)), r5.problems.join('; '));
  const r6 = plant('e.html', '<p>Do I tell you it was me?</p>'); assert.ok(r6.problems.some((p) => /ch2: "Do I tell you it was me\?"/.test(p)), r6.problems.join('; '));
  void shortPiece;
});
t('words on screen (LESSONS.md): placeholder text and a story\'s never-words fail; a long run on one picture is listed', async () => {
  const { checkWords } = await import('../lib/checks/words.mjs'); const { walk } = await import('../lib/walk.mjs'); const { buildData } = await import('../lib/build.mjs');
  const d = tmpStory('words', (x) => addChapterTwo(x));
  const run = () => { const { data } = buildData(d, { quiet: true }); return checkWords({ config: data.config, walked: walk({ contents: { chapters: data.chapters }, config: data.config, graphs: data.graphs, paths: 60 }) }); };
  const r0 = run(); assert.ok(r0.ok, r0.problems.join('; '));
  const shown = (() => { const { data } = buildData(d, { quiet: true }); return walk({ contents: { chapters: data.chapters }, config: data.config, graphs: data.graphs, paths: 5 }).runs[0].chapters.ch1.text.join(' '); })();
  const word = (shown.match(/\b[a-z]{6,}\b/) || [])[0]; assert.ok(word, 'a word Chapter 1 shows');
  editJson(d, 'story.config.json', (c) => { c.rules = { ...(c.rules || {}), neverWords: [word], maxSameBg: 1 }; });
  const r1 = run(); assert.ok(!r1.ok && r1.problems.some((p) => p.includes(`"${word}" is one of this story's never-words`)), r1.problems.join('; '));
  assert.ok(r1.warnings.some((w) => /screens in a row on the picture/.test(w)), 'a run over maxSameBg is listed');
  editJson(d, 'story.config.json', (c) => { c.rules.neverWords = []; });
  editText(d, 'content/ch1/story.ink', 'Someone knocks', 'Lorem ipsum. Someone knocks');
  const r2 = run(); assert.ok(!r2.ok && r2.problems.some((p) => /placeholder text/.test(p)), r2.problems.join('; '));
});
t('canon colours (LESSONS.md): a picture of a person is measured against their picked colours; a blue-eyed or light-haired miss fails, and so does a picture nobody listed', async () => {
  const { createRequire } = await import('node:module'); const sharp = createRequire(import.meta.url)('sharp'); const { checkColours } = await import('../lib/checks/colours.mjs'); const { buildData } = await import('../lib/build.mjs');
  const d = tmpStory('colours');
  const face = async (hair, iris) => sharp({ create: { width: 200, height: 120, channels: 3, background: { r: 200, g: 160, b: 140 } } }).composite([
    { input: { create: { width: 200, height: 30, channels: 3, background: hair } }, left: 0, top: 0 },
    { input: { create: { width: 16, height: 16, channels: 3, background: iris } }, left: 60, top: 60 },
  ]).webp({ lossless: true }).toBuffer();
  writeFileSync(join(d, 'public/art/good.webp'), await face({ r: 22, g: 20, b: 26 }, { r: 40, g: 28, b: 24 }));
  writeFileSync(join(d, 'public/art/bad.webp'), await face({ r: 200, g: 170, b: 110 }, { r: 50, g: 80, b: 140 }));
  editJson(d, 'public/art/manifest.json', (m) => { m.items = { 'bg.good': { src: 'good.webp' }, 'bg.bad': { src: 'bad.webp' }, 'bg.empty': { src: 'good.webp' } }; });
  const spec = { tones: { black: { lumMax: 58, warmMax: 32 }, eyeDarkBrown: { lumMax: 78, blueMax: 8 } }, people: { wren: { hair: 'black', eyes: 'eyeDarkBrown' } },
    pictures: { 'bg.good': { wren: { hair: [0, 0, 200, 30], eyes: [60, 60, 76, 76] } }, 'bg.bad': { wren: { hair: [0, 0, 200, 30], eyes: [60, 60, 76, 76] } } } };
  write(d, 'art/colours.json', JSON.stringify(spec));
  const { data } = buildData(d, { quiet: true });
  const r = await checkColours({ root: d, config: data.config });
  assert.ok(!r.ok, 'misses fail');
  assert.ok(r.problems.some((p) => /^bg\.bad: wren's hair is not black: .*too (light|warm)/.test(p)), r.problems.join('; '));
  assert.ok(r.problems.some((p) => /^bg\.bad: wren's eyes is not eyeDarkBrown: .*blue over red/.test(p)), r.problems.join('; '));
  assert.ok(r.problems.some((p) => /^bg\.empty is not in colours\.json/.test(p)), 'a picture nobody listed fails');
  assert.ok(!r.problems.some((p) => p.startsWith('bg.good')), 'the right colours pass');
  spec.pictures['bg.empty'] = 'none'; delete spec.pictures['bg.bad']; editJson(d, 'public/art/manifest.json', (m) => { delete m.items['bg.bad']; }); write(d, 'art/colours.json', JSON.stringify(spec));
  const r2 = await checkColours({ root: d, config: buildData(d, { quiet: true }).data.config }); assert.ok(r2.ok, r2.problems.join('; '));
});
t('release-check (docs/RELEASE.md): every lesson is held by a check that exists or a playbook section that exists, and the engine waits for the owner\'s "playbook complete"', async () => {
  const { releaseCheck } = await import('../lib/release-check.mjs');
  const here = releaseCheck(); assert.ok(here.problems.every((p) => /Playbook complete/.test(p)), `the engine's own LESSONS.md: ${here.problems.join('; ')}`);
  const d = mkdtempSync(join(tmpdir(), 'every-road-relcheck-')); kidsDirs.push(d);
  write(d, 'package.json', JSON.stringify({ version: '9.9.9' })); write(d, 'CHANGELOG.md', '## 9.9.9 (today)\n'); write(d, 'lib/checks/a.mjs', '');
  write(d, 'docs/PLAYBOOK.md', '# P\n\n## Writing the words\n\n- a line\n');
  const lessons = (sign, rows) => write(d, 'LESSONS.md', `# Lessons\n\n${sign}\n\n| # | Lesson | Came from | Status | Held by |\n|---|---|---|---|---|\n${rows}\n`);
  lessons('Playbook complete: agreed by <name>, <date>', '| 1 | a | b | check | check: lib/checks/a.mjs · playbook: #writing-the-words |');
  assert.ok(/no "Playbook complete/.test(releaseCheck(d).problems.join(' ')), 'the template line is not an agreement');
  lessons('Playbook complete: agreed by Test Owner, 2026-11-18', '| 1 | a | b | check | check: lib/checks/a.mjs · playbook: #writing-the-words |');
  assert.ok(releaseCheck(d).ok, releaseCheck(d).problems.join('; '));
  lessons('Playbook complete: agreed by Test Owner, 2026-11-18', '| 1 | a | b | check | check: lib/checks/gone.mjs |\n| 2 | c | d | queued | playbook: #no-such-part |\n| 3 | e | f | playbook | |');
  const p = releaseCheck(d).problems.join('; ');
  assert.ok(/lesson 1: the check lib\/checks\/gone\.mjs does not exist/.test(p) && /lesson 2: the playbook has no section #no-such-part/.test(p) && /lesson 3: names nothing/.test(p), p);
});
t('voice speed (0.0.33): 1x to 2x, 2x not on iOS or Safari, a stored speed fitted to the device; the time still to be said and the gap scale with it; a new speed says the line again', async () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
  const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const CRIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
  assert.deepEqual(ratesFor(CHROME, 0), RATES);
  assert.deepEqual(ratesFor(IPHONE, 5), [1, 1.25, 1.5]); assert.deepEqual(ratesFor(SAFARI, 0), [1, 1.25, 1.5]);
  assert.ok(webkitCapped(CRIOS, 5), 'Chrome on iOS is WebKit too'); assert.ok(webkitCapped(SAFARI.replace('Macintosh', 'Macintosh'), 5), 'an iPad that says Macintosh');
  assert.equal(fitRate(2, [1, 1.25, 1.5]), 1.5); assert.equal(fitRate('1.25', RATES), 1.25); assert.equal(fitRate(3, RATES), 1); assert.equal(fitRate(null, RATES), 1);
  // a narration with a stand-in audio: what say() is asked, and how the handle counts
  const said = []; let tNow = 0, last = null;
  // as audio.js does: resetVoice hushes a line playing on the <audio> element (its handle ends)
  const audio = { isUnlocked: () => true, isMuted: () => false, clip: async () => ({ duration: 3 }), hush() { if (last) last.ended = true; }, resetVoice() { said.push('reset'); if (last && last.media) last.ended = true; },
    say(buf, o = {}) { if (last) last.ended = true; said.push(o.rate || 1); const t0 = tNow; last = { dur: buf.duration / (o.rate || 1), ended: false, media: (o.rate || 1) > 1, at: () => tNow - t0 }; return last; } };
  const mem = new Map(); const store = { get: (k) => mem.get(k), set: (k, v) => mem.set(k, v) };
  const config = { narration: { voice: 'a', voices: { a: { label: 'A' } } } };
  globalThis.location = { search: '' };
  try {
    mem.set('t-narration-speed', 2);
    const narr = createNarration({ audio, store, key: (k) => `t-${k}`, config, rates: [1, 1.25, 1.5] });
    assert.equal(narr.rate(), 1.5, 'a 2x kept from another device comes down to 1.5x here');
    assert.equal(narr.gapMs(), Math.round(320 / 1.5));
    const h = await narr.speak({ url: 'x.m4a', ms: 3000 });
    assert.ok(h && said[said.length - 1] === 1.5, 'the clip is said at the speed set');
    assert.ok(Math.abs(h.dur - 2) < 1e-9, 'the handle counts in real seconds: a 3 s clip at 1.5x lasts 2 s');
    tNow = 0.5; assert.equal(narr.remainingMs(), 1500);
    narr.setRate(1); assert.equal(store.get('t-narration-speed'), 1); assert.ok(said.includes('reset'), 'a new speed starts a fresh voice element');
    assert.ok(narr.restart(), 'the line playing now is said again'); assert.equal(said[said.length - 1], 1); assert.ok(Math.abs(h.dur - 3) < 1e-9, 'the same handle now counts the line at 1x');
    // from 1.5x (on the element) to 1.25x mid-line: the line is said again, never left silent (outside review M1)
    narr.setRate(1.5); assert.ok(narr.restart()); assert.ok(!h.ended);
    narr.setRate(1.25); assert.ok(narr.restart(), 'a new speed from one on the element says the line again'); assert.equal(said[said.length - 1], 1.25); assert.ok(!h.ended, 'the voice is not left silent');
    narr.setRate(9); assert.equal(narr.rate(), 1, 'a speed nobody offers is 1x');
    narr.stop();   // (its watch on the clip ends with it)
  } finally { delete globalThis.location; }
});
t('a quiet beat (0.0.33): a keep-hold on the picture may be "soft": true (a glow, not a jerk); anything but true or false is refused', () => {
  const cp = { timed: 5, grip: 1.5, choices: [{ id: 'a', text: 'Hold her', hidden: false }, { id: 'b', text: 'Let go', hidden: true }] };
  assert.equal(MINIGAMES.grip.wrong(cp, { ring: [40, 50], soft: true }), '');
  assert.match(MINIGAMES.grip.wrong(cp, { ring: [40, 50], soft: 'yes' }), /"soft" is true or false/);
  const contents = { chapters: [{ id: 'ch1', meta: { games: { hold_her: { ring: [40, 50], pull: 'Keep hold.', soft: true } } } }] };
  const asks = [{ ch: 'ch1', point: 'hold_her', id: 'a', ask: 'Hold her?', kind: 'grip', timed: 5, grip: 1.5, choices: cp.choices }];
  const r = checkGames({ contents, config: { content: { games: ['grip'] } }, walked: { asks, runs: [] } });
  const p = (r.problems || []).join('; ');
  assert.ok(!/no small game uses it/.test(p), p);
});
t('sky: the bedtime skies are calm (no rain, no lightning) and light', () => {
  for (const n of ['night', 'night-deep']) { const s = skyOf(n); assert.ok(s.says && !s.rain && !s.bolts); assert.ok(s.tint[3] <= 0.3); }
});
process.on('exit', () => { for (const d of kidsDirs) rmSync(d, { recursive: true, force: true }); });

let pass = 0, fail = 0;
for (const x of tests) {
  if (process.env.ONLY && !x.name.includes(process.env.ONLY)) continue;   // ONLY="waiting follow" npm test: just the tests with those words
  try { await x.fn(); pass++; console.log(`ok    ${x.name}`); } catch (e) { fail++; console.log(`FAIL  ${x.name}\n      ${String(e.message).split('\n').join('\n      ')}`); }
}
cleanup();
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
