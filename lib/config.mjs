// story.config.json: load it, fill in defaults, and refuse anything that makes no sense. Every build runs this first.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { MINIGAMES } from '../engine/minigames/index.js';
import { MODES } from '../engine/core/seats.js';
import { READING_DEFAULTS } from '../engine/core/reading.js';

export const CONFIG_FILE = 'story.config.json';
export const DEFAULTS = {
  schema: 1,
  // The edition (0.0.21): "full" (the engine as it always was) or "kids" (a picture book a grown-up and a child play
  // together: no agent seat and no agent code in the build, no clocks, big targets; docs/KIDS.md).
  edition: 'full',
  narrator: 'You',
  features: { saves: true, choiceMap: true, changes: false, dev: true, devDefault: true, carryNotices: false, demo: false },   // devDefault (0.0.33): the preview's plain address opens in dev; ?dev=0 is the player's view
  // A carry notice (UX rule W7): the line shown when a choice that a later chapter reads is made. A point in
  // chapter.json may give its own ("notice": "...", or one per option: { "<option id>": "..." }).
  carryNotice: { line: 'This will be remembered.', seconds: 4 },
  // Demo mode (UX rules D1 to D5, features.demo): the pill on every screen, the intro under the title, the notes at
  // the choices that carry, at the first small game of each kind and where a carry pays off, and the end-card cards.
  // "make" is where the pill goes: "make/" is the page the engine serves with the game (no repo address), or a full
  // https:// address of your own.
  demo: { intro: 'A story game made with Every Road. You can make one from your own story.', pill: 'Build your own story', make: 'make/' },
  content: { shared: 'content/shared', archive: 'content/archive', art: 'public/art/manifest.json', minigames: ['timed', 'hold', 'tap'] },
  // Reading time before a countdown (rule R1; engine/core/reading.js): words a minute, the grace, how much of the wait
  // the bar stays still; past kneeMs of reading each word counts for longShare, the whole wait never passes capMs, and
  // the bar is never still for more than stillMaxMs.
  reading: { ...READING_DEFAULTS },
  pace: { wordsPerMinuteMax: 600, minScreenMs: 400, minChoiceMs: 1200 },
  rules: { maxIdle: 3 },
  // Plain language, for a demo story (UX rule D6; lib/checks/plain.mjs): the longest sentence, the story's own
  // words that are not hard for its readers, and whether a finding fails the check or only warns.
  plain: { maxSentenceWords: 18, allow: [], strict: false },
  sound: { default: 'hum' },
  // The look, from the config alone: colours (#rrggbb), font stacks, particles on or off. A story's own theme.css
  // (optional, in its folder) is loaded after these for anything more.
  theme: {
    color: '',
    colors: { ink: '#0b0b0d', panel: '#101013', rule: '#2a2723', text: '#efe9dd', dim: '#a8a092', accent: '#e9a23b', accentDeep: '#b9741c', signal: '#7ee6a1', surface: '#15151a', surfaceHi: '#2a2118', onAccent: '#17110a', note: '#f3d7a6', warn: '#d9482b' },
    fonts: { prose: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', ui: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    particles: true,
    sky: true,   // weather and light over the picture (sky:<name>); false turns the layer off
  },
  agents: { enabled: false, seats: [], crew: [], outside: false },
  chain: { enabled: false, network: 'none', perChoice: false, anchor: false },
  runs: { authority: 'browser' },
  sites: { preview: '', live: '' },
};
// Parts whose interface is built but whose running half is not, yet. Turning one on is refused until it is.
export const NOT_BUILT = {
  chain: 'the chain is not wired into the Worker yet (chain.enabled)',
};
export const NETWORKS = ['none', 'preprod'];   // a chain on any other network (mainnet above all) is refused
export const EDITIONS = ['full', 'kids'];
// The small games a kids story may not use: each one is against a clock (a countdown, a press-and-hold, a game with
// seconds of its own), and a kids story has no clock anywhere (docs/KIDS.md, rule K2).
export const KIDS_NO_GAMES = ['timed', 'tap', 'hold', 'grip', 'gather', 'whistle', 'tug', 'lift'];

const merge = (d, v) => (v && typeof v === 'object' && !Array.isArray(v) && d && typeof d === 'object' && !Array.isArray(d) ? Object.fromEntries([...new Set([...Object.keys(d), ...Object.keys(v)])].map((k) => [k, merge(d[k], v[k])])) : (v === undefined ? d : v));
export function withDefaults(raw) { return merge(DEFAULTS, raw || {}); }

export function readConfig(root) {
  const f = join(root, CONFIG_FILE);
  if (!existsSync(f)) throw new Error(`no ${CONFIG_FILE} here (${root}). Run "every-road init" to make one.`);
  let raw; try { raw = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${CONFIG_FILE} is not valid JSON: ${e.message}`); }
  return withDefaults(raw);
}

// Returns a list of problems; empty means fine. root: the story's folder, to check that files are there.
export function checkConfig(cfg, root) {
  const p = [];
  const req = (cond, why) => { if (!cond) p.push(why); };
  req(/^[a-z0-9][a-z0-9-]{1,39}$/.test(cfg.game || ''), 'game: an id of lowercase letters, digits and -, 2 to 40 long (it names the save keys)');
  req(typeof cfg.title === 'string' && cfg.title.trim().length > 0, 'title: the story\'s name');
  req(Number.isInteger(cfg.schema) && cfg.schema >= 1, 'schema must be a whole number');
  for (const k of ['saves', 'choiceMap', 'changes', 'dev', 'devDefault', 'carryNotices', 'demo']) req(typeof cfg.features[k] === 'boolean', `features.${k} must be true or false`);
  req(typeof cfg.carryNotice.line === 'string' && cfg.carryNotice.line.trim().length > 0 && cfg.carryNotice.line.length <= 60, 'carryNotice.line: a short line, 60 characters at most');
  req(typeof cfg.carryNotice.seconds === 'number' && cfg.carryNotice.seconds >= 2 && cfg.carryNotice.seconds <= 8, 'carryNotice.seconds: from 2 to 8');
  const dm = cfg.demo || {};
  req(typeof dm.intro === 'string' && dm.intro.trim().length > 0 && dm.intro.length <= 120 && !/\n/.test(dm.intro), 'demo.intro: one line under the title, 120 characters at most');
  req(typeof dm.pill === 'string' && dm.pill.trim().length > 0 && dm.pill.length <= 28, 'demo.pill: the pill\'s words, 28 characters at most');
  req(typeof dm.make === 'string' && (dm.make === 'make/' || /^https:\/\/[^\s"<>]+$/.test(dm.make)), 'demo.make: "make/" (the page served with the game) or a full https:// address');
  const pace = cfg.pace || {};
  for (const k of ['wordsPerMinuteMax', 'minScreenMs', 'minChoiceMs']) req(Number.isInteger(pace[k]) && pace[k] > 0, `pace.${k} must be a positive whole number`);
  const rd = cfg.reading || {};
  req(Number.isInteger(rd.wordsPerMinute) && rd.wordsPerMinute >= 60 && rd.wordsPerMinute <= 600, 'reading.wordsPerMinute: a whole number from 60 to 600');
  req(Number.isInteger(rd.graceMs) && rd.graceMs >= 0, 'reading.graceMs: a whole number of milliseconds');
  req(typeof rd.moveAt === 'number' && rd.moveAt >= 0 && rd.moveAt <= 1, 'reading.moveAt: between 0 and 1');
  req(Number.isInteger(rd.kneeMs) && rd.kneeMs >= 0, 'reading.kneeMs: a whole number of milliseconds (past this much reading, each word counts for less)');
  req(typeof rd.longShare === 'number' && rd.longShare >= 0 && rd.longShare <= 1, 'reading.longShare: between 0 and 1 (what a word past the knee counts for)');
  req(Number.isInteger(rd.capMs) && rd.capMs >= (rd.graceMs || 0) + 1000, 'reading.capMs: a whole number of milliseconds, at least a second more than the grace');
  req(Number.isInteger(rd.stillMaxMs) && rd.stillMaxMs >= 0, 'reading.stillMaxMs: a whole number of milliseconds');
  const th = cfg.theme || {};
  for (const [k, v] of Object.entries(th.colors || {})) req(/^#[0-9a-fA-F]{6}$/.test(v), `theme.colors.${k}: a colour like #1a2b3c`);
  for (const k of Object.keys(th.colors || {})) req(k in DEFAULTS.theme.colors, `theme.colors.${k} is not one the engine uses (${Object.keys(DEFAULTS.theme.colors).join(', ')})`);
  if (th.color) req(/^#[0-9a-fA-F]{6}$/.test(th.color), 'theme.color: a colour like #1a2b3c');
  for (const [k, v] of Object.entries(th.fonts || {})) { req(k === 'prose' || k === 'ui', `theme.fonts.${k}: only prose and ui`); req(typeof v === 'string' && v.trim() && !/[;{}<>]/.test(v), `theme.fonts.${k}: a font list like "Georgia, serif"`); }
  req(typeof th.particles === 'boolean', 'theme.particles must be true or false');
  req(typeof th.sky === 'boolean', 'theme.sky must be true or false');
  // Words must be readable on what they sit on (WCAG contrast 4.5 to 1): the story's text on the page, on buttons and
  // cards, and on the accent; dim text on the page at 3 to 1.
  const C = th.colors || {}; const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const hex = (v) => /^#[0-9a-fA-F]{6}$/.test(v || '');
  for (const [fg, bg, min] of [['text', 'ink', 4.5], ['text', 'panel', 4.5], ['text', 'surface', 4.5], ['text', 'surfaceHi', 4.5], ['onAccent', 'accent', 4.5], ['dim', 'ink', 3], ['accent', 'ink', 3]]) {
    if (hex(C[fg]) && hex(C[bg])) { const r = ratio(C[fg], C[bg]); req(r >= min, `theme.colors: ${fg} on ${bg} is hard to read (contrast ${r.toFixed(1)} to 1; it needs ${min})`); }
  }
  req(Number.isInteger(cfg.rules.maxIdle) && cfg.rules.maxIdle >= 1, 'rules.maxIdle: how many screens in a row may have nothing to do (3 is the rule)');
  req(cfg.rules.games === undefined || cfg.rules.games === 'strict' || cfg.rules.games === 'advice', 'rules.games: "strict" (the small-game rules M2 and M3 fail the check) or "advice" (they warn)');
  const pl = cfg.plain || {};
  req(Number.isInteger(pl.maxSentenceWords) && pl.maxSentenceWords >= 8 && pl.maxSentenceWords <= 40, 'plain.maxSentenceWords: a whole number from 8 to 40');
  req(Array.isArray(pl.allow) && pl.allow.every((w) => typeof w === 'string' && /^[\p{L}’'-]+$/u.test(w)), 'plain.allow: a list of single words (the story\'s own, which are not hard for its readers)');
  req(typeof pl.strict === 'boolean', 'plain.strict must be true or false');

  // ── Agents, the chain, and who holds a run ──
  const a = cfg.agents || {}, c = cfg.chain || {}, r = cfg.runs || {};
  req(typeof a.enabled === 'boolean' && typeof a.outside === 'boolean', 'agents.enabled and agents.outside must be true or false');
  req(Array.isArray(a.seats), 'agents.seats must be a list');
  for (const s of a.seats || []) req(MODES.includes(s), `agents.seats: "${s}" is not one of ${MODES.join(', ')}`);
  req(Array.isArray(a.crew), 'agents.crew must be a list of { id, name }');
  const slotIds = new Set();
  for (const s of a.crew || []) {
    if (!s || !/^[a-z0-9_-]{1,40}$/.test(s.id || '')) { p.push('agents.crew: each slot needs an id (lowercase letters, digits, - and _)'); continue; }
    req(!slotIds.has(s.id), `agents.crew: slot "${s.id}" is listed twice`); slotIds.add(s.id);
    req(typeof s.name === 'string' && s.name.trim(), `agents.crew: slot "${s.id}" needs the character's name`);
  }
  if ((a.seats || []).includes('crew')) req(slotIds.size > 0, 'agents.seats offers "crew" but agents.crew declares no character slot');
  if (a.seats && a.seats.length && !a.enabled) p.push('agents.seats lists seats but agents.enabled is false: switch agents on, or empty the list');
  if (a.outside && !a.enabled) p.push('agents.outside needs agents.enabled');
  req(a.inPage === undefined || typeof a.inPage === 'boolean', 'agents.inPage must be true or false');
  if (a.inPage && !(a.enabled && a.outside)) p.push('agents.inPage (the in-page test agent) needs agents.enabled and agents.outside: it sits through the same door');
  req(typeof c.enabled === 'boolean' && typeof c.perChoice === 'boolean' && typeof c.anchor === 'boolean', 'chain.enabled, chain.perChoice and chain.anchor must be true or false');
  req(NETWORKS.includes(c.network), `chain.network must be one of ${NETWORKS.join(', ')} (mainnet is refused)`);
  if (c.enabled) req(c.network !== 'none', 'chain.enabled needs a network ("preprod")');
  if ((c.perChoice || c.anchor) && !c.enabled) p.push('chain.perChoice and chain.anchor need chain.enabled');
  if (c.enabled && !c.perChoice && !c.anchor) p.push('chain.enabled with nothing to write: set chain.perChoice, chain.anchor, or both');
  req(['browser', 'worker'].includes(r.authority), 'runs.authority must be "browser" or "worker"');
  // A run that an agent or the chain touches is held and re-played by the Worker, never taken on the browser's word.
  if (a.enabled && r.authority !== 'worker') p.push('agents need runs held by the Worker (runs.authority "worker"): a run an agent plays is never trusted from the browser');
  if (c.enabled && r.authority !== 'worker') p.push('the chain needs runs held by the Worker (runs.authority "worker"): a run on a chain is never trusted from the browser');
  // Runs held by the Worker (2026-11-15): a run an agent sits in is handed to the preview's Worker and re-played there
  // (worker/agents.js). The browser keeps its own copy. The live Worker never holds runs.
  if (c.enabled) p.push(NOT_BUILT.chain);

  // ── The kids edition: one switch, enforced here and at build time (lib/build.mjs leaves the seat's code out of the
  // bundle and the Worker serves files only). Nothing an agent could reach is turned on, and nothing runs on a clock.
  req(EDITIONS.includes(cfg.edition), `edition: "${cfg.edition}" is not one of ${EDITIONS.join(', ')}`);
  if (cfg.edition === 'kids') {
    const no = (cond, why) => { if (cond) p.push(`edition "kids": ${why}`); };
    no(a.enabled || a.outside || (a.seats || []).length || (a.crew || []).length, 'there is no agent seat in the kids edition (agents.enabled, agents.outside, agents.seats and agents.crew stay off and empty)');
    no(c.enabled || c.perChoice || c.anchor || c.network !== 'none', 'there is no chain in the kids edition (chain stays off, network "none")');
    no(r.authority !== 'browser', 'a kids run lives only in the browser it is played in (runs.authority "browser")');
    no(cfg.features && cfg.features.demo, 'demo mode is off in the kids edition (its pill and notes lead away from the story)');
    const clocked = ((cfg.content && cfg.content.minigames) || []).filter((g) => KIDS_NO_GAMES.includes(g));
    no(clocked.length, `no small game against the clock (${clocked.join(', ')}): take ${clocked.length === 1 ? 'it' : 'them'} out of content.minigames`);
  }

  // ── Chapters ──
  const ids = new Set();
  req(Array.isArray(cfg.chapters) && cfg.chapters.length > 0, 'chapters: at least one');
  const crewUsed = new Set();
  for (const ch of cfg.chapters || []) {
    req(/^ch\d+$/.test(ch.id || ''), `chapter id "${ch.id}" must look like ch1`);
    req(!ids.has(ch.id), `chapter ${ch.id} listed twice`); ids.add(ch.id);
    req(['preview', 'live'].includes(ch.release), `chapter ${ch.id}: release must be "preview" or "live"`);
    if (ch.release === 'live' && cfg.chapters.slice(0, cfg.chapters.indexOf(ch)).some((x) => x.release !== 'live')) p.push(`chapter ${ch.id} is live but an earlier chapter is not`);
    const metaPath = join(root, ch.dir || '', 'chapter.json');
    if (!existsSync(metaPath)) { p.push(`chapter ${ch.id}: ${ch.dir}/chapter.json is missing`); continue; }
    let meta; try { meta = JSON.parse(readFileSync(metaPath, 'utf8')); } catch (e) { p.push(`chapter ${ch.id}: chapter.json is not valid JSON (${e.message})`); continue; }
    req(meta.id === ch.id, `chapter ${ch.id}: chapter.json says id "${meta.id}"`);
    req(existsSync(join(root, ch.dir, meta.story || '')), `chapter ${ch.id}: story file "${meta.story}" is missing`);
    req(Array.isArray(meta.scenes) && meta.scenes.length > 0, `chapter ${ch.id}: chapter.json needs its scenes`);
    req(Array.isArray(meta.points), `chapter ${ch.id}: chapter.json needs its choice points ("points": [])`);
    const scenes = new Set((meta.scenes || []).map((s) => s.id));
    const pids = new Set();
    for (const pt of meta.points || []) {
      req(!pids.has(pt.id), `chapter ${ch.id}: point "${pt.id}" listed twice`); pids.add(pt.id);
      req(scenes.has(pt.scene), `chapter ${ch.id}: point "${pt.id}" is in scene "${pt.scene}", which is not in its scenes`);
      req(['choice', 'interaction'].includes(pt.kind), `chapter ${ch.id}: point "${pt.id}" kind must be "choice" or "interaction"`);
      if (pt.demo !== undefined) req(typeof pt.demo === 'string' && pt.demo.trim() && pt.demo.length <= 140, `chapter ${ch.id}: point "${pt.id}" "demo" is its own demo note: one line, 140 characters at most`);
      if (pt.verb !== undefined) req(typeof pt.verb === 'string' && /^[\p{L}][\p{L} '’-]{1,29}$/u.test(pt.verb), `chapter ${ch.id}: point "${pt.id}" "verb" is what the character does there, in a word or three ("hold on"): the small game is picked from it`);
      if (pt.crew !== undefined) { req(slotIds.has(pt.crew), `chapter ${ch.id}: point "${pt.id}" names crew slot "${pt.crew}", which agents.crew does not declare`); crewUsed.add(pt.crew); }
    }
    for (const b of meta.beats || []) req(b && typeof b.id === 'string' && typeof b.anchor === 'string' && b.anchor.trim().length >= 3, `chapter ${ch.id}: each beat needs an id and an anchor (words that appear on every road)`);
    for (const rd2 of meta.reads || []) {
      req(rd2 && typeof rd2.value === 'string', `chapter ${ch.id}: each entry in "reads" names the value it reads`);
      // A payoff note's own words (demo mode, rule D3): one line, or one per value it can have ({ "hands": "..." }).
      const po = rd2 && rd2.payoff;
      if (po !== undefined) req((typeof po === 'string' && po.trim() && po.length <= 160) || (po && typeof po === 'object' && !Array.isArray(po) && Object.values(po).every((x) => typeof x === 'string' && x.trim() && x.length <= 160)), `chapter ${ch.id}: reads "${rd2.value}" "payoff": one line (160 characters at most), or one per value`);
    }
  }
  for (const s of slotIds) if (!crewUsed.has(s)) p.push(`agents.crew: slot "${s}" is declared but no choice point names it (chapter.json points[] "crew")`);
  const cont = cfg.content || {};
  for (const k of ['shared', 'archive', 'art']) req(cont[k] && existsSync(join(root, cont[k])), `content.${k}: "${cont[k]}" is missing`);
  for (const g of cont.minigames || []) req(!!MINIGAMES[g], `mini-game "${g}" is not one the engine has (${Object.keys(MINIGAMES).join(', ')})`);
  // Narration (0.0.20; engine/ui/narration.js, lib/narrate.mjs): the voices it may be recorded in, the one the game
  // reads with ('' until one is chosen), and the screens of the sample page.
  const nr = cfg.narration;
  if (nr !== undefined && nr !== null) {
    req(typeof nr === 'object' && !Array.isArray(nr), 'narration: an object ({ "voices": {...}, "voice": "<id>" })');
    const vs = (nr && nr.voices) || {};
    req(typeof vs === 'object' && !Array.isArray(vs) && Object.keys(vs).length > 0, 'narration.voices: at least one voice ({ "<id>": { "label", "engine": "kokoro", "voice", "speed" } })');
    for (const [id, v] of Object.entries(vs)) {
      req(/^[a-z0-9][a-z0-9-]{0,19}$/.test(id), `narration.voices: "${id}" is not an id (lowercase letters, digits and -, 20 at most)`);
      req(v && typeof v.label === 'string' && v.label.trim() && v.label.length <= 60, `narration.voices.${id}.label: a few plain words for the reader ("an older man, low and slow"), 60 characters at most`);
      req(v && v.engine === 'kokoro', `narration.voices.${id}.engine: "kokoro" (the only voice engine the recorder knows)`);
      req(v && typeof v.voice === 'string' && /^[a-z]{2}_[a-z]+$/.test(v.voice), `narration.voices.${id}.voice: the engine's own voice name, e.g. "af_heart"`);
      if (v && v.speed !== undefined) req(typeof v.speed === 'number' && v.speed >= 0.7 && v.speed <= 1.3, `narration.voices.${id}.speed: from 0.7 to 1.3`);
    }
    if (nr && nr.voice !== undefined && nr.voice !== '') req(!!vs[nr.voice], `narration.voice: "${nr.voice}" is not one of narration.voices`);
    if (nr && nr.roads !== undefined) req(Number.isInteger(nr.roads) && nr.roads >= 1 && nr.roads <= 100000, 'narration.roads: how many random roads the recorder walks, a whole number from 1 to 100000 (400 if left out)');
    if (nr && nr.samples !== undefined) {
      const sm = nr.samples || {};
      req(Array.isArray(sm.screens) && sm.screens.length > 0 && sm.screens.length <= 6 && sm.screens.every((x) => /^\d+[·. ]\d+[·. ]\d+$/.test(String(x))), 'narration.samples.screens: 1 to 6 screen IDs (1·1·1)');
      if (sm.voices !== undefined) req(Array.isArray(sm.voices) && sm.voices.every((x) => !!vs[x]), 'narration.samples.voices: ids from narration.voices');
    }
  }
  return p;
}

export function loadConfig(root) {
  const cfg = readConfig(root);
  const problems = checkConfig(cfg, root);
  if (problems.length) { const e = new Error(`${CONFIG_FILE}:\n  ${problems.join('\n  ')}`); e.problems = problems; throw e; }
  return cfg;
}
