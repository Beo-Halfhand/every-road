// The kids edition's promises, proven on the story as built (docs/KIDS.md). Runs only for "edition": "kids".
//
//   K1  no agent      no agent page, no llms.txt, none of the seat's code in the game (its marks are looked for in
//                     the bundle), and the Worker serves files only: asked at the agent door, it answers 404.
//   K2  no clock      no choice on any road the walk took has a countdown, a press-and-hold or a keep-hold, and no
//                     small game keeps seconds of its own.
//   K3  the cast      every value a pick fills is one the story declares; every card's picture is in the art list.
//   K4  the stickers  every "stickers:" tag the walk met reads cleanly and names a picked value or a card.
//   K7  every tap answers   every card has a sound the page can make; every value a pick fills is used later, in the
//                     words or on the picture (the browser group taps everything on every screen)
//   K8  delight, not compulsion   nothing in the words, the config or the page asks for a streak, a return, a prize,
//                     a score or a notification
//   (K9, easy undo, is proved in the browser group: a Back on every screen, and a pick can be made again)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { valueNames } from '../../engine/core/story.js';
import { createGame } from '../../engine/core/engine.js';
import { parseStickers, cardsOf, cardFor } from '../../engine/core/stickers.js';
import { SFX } from '../../engine/ui/audio.js';
import { result } from './result.mjs';

// What only the seat's code has in it: if any is in a kids bundle, the seat came along.
export const SEAT_MARKS = ['agent/v1', 'awNewCode', 'x-agent-key', 'agentDoor'];

export async function checkKids({ root, contents, config, walked }) {
  const problems = [], notes = [];
  const dist = join(root, 'dist');
  // K1
  for (const f of ['agent/index.html', 'llms.txt']) if (existsSync(join(dist, f))) problems.push(`K1: the build has ${f}: a kids build has no agent page`);
  const bundles = ['game.js', 'map/map.js'].filter((f) => existsSync(join(dist, f)));
  for (const f of bundles) { const js = readFileSync(join(dist, f), 'utf8'); const hit = SEAT_MARKS.filter((m) => js.includes(m)); if (hit.length) problems.push(`K1: ${f} has the agent seat's code in it (${hit.join(', ')})`); }
  const html = existsSync(join(dist, 'index.html')) ? readFileSync(join(dist, 'index.html'), 'utf8') : '';
  if (/agentDoor|Agents start here|rel="help" href="agent\//.test(html)) problems.push('K1: the title screen points an agent to a door');
  try {
    const { writeWranglerConfig } = await import('../release.mjs');
    const w = JSON.parse(readFileSync(writeWranglerConfig(root, config, 'preview'), 'utf8'));
    const entry = readFileSync(w.main, 'utf8');
    if (!/worker\/files\.js/.test(entry) || /agents|heldRun/i.test(entry)) problems.push('K1: the Worker entry is not the files-only Worker (worker/files.js)');
    if (w.durable_objects || (w.assets.run_worker_first || []).some((p) => /agent/.test(p))) problems.push('K1: the Worker settings still give agents a route or held runs');
    const { createFilesWorker } = await import('../../worker/files.js');
    const env = { ASSETS: { fetch: async (req) => { const p = new URL(req.url).pathname; return new Response(p === '/' ? 'page' : 'not found', { status: p === '/' ? 200 : 404 }); } } };
    const wk = createFilesWorker(); const codes = [];
    for (const [m, p] of [['POST', '/agent/v1/pair'], ['GET', '/agent/v1/runs/r_x/observe'], ['GET', '/agent/'], ['GET', '/llms.txt']]) codes.push(`${m} ${p} ${(await wk.fetch(new Request(`https://kids.example${p}`, { method: m, ...(m === 'POST' ? { body: '{}' } : {}) }), env)).status}`);
    if (codes.some((c) => !/ 404$/.test(c))) problems.push(`K1: the Worker answered at the agent door: ${codes.join('; ')}`);
    else notes.push(`K1: no agent page, no llms.txt, no seat code in ${bundles.join(' or ')}; the Worker is files-only and answers 404 at the door (${codes.map((c) => c.replace(/ 404$/, '')).join(', ')})`);
  } catch (e) { problems.push(`K1: the Worker could not be looked at: ${e.message}`); }
  // K2
  const clocked = (walked.asks || []).filter((a) => a.timed > 0 || a.hold > 0 || a.grip > 0);
  for (const a of clocked) problems.push(`K2: ${a.ch} ${a.id} "${a.ask}" is against the clock (timed ${a.timed}, hold ${a.hold}, grip ${a.grip}): a kids story has no clock`);
  for (const c of contents.chapters) for (const [pt, g] of Object.entries((c.meta && c.meta.games) || {})) if (g && Number(g.seconds) > 0) problems.push(`K2: ${c.id} "${pt}" keeps ${g.seconds} seconds of its own: a kids story has no clock`);
  if (!clocked.length) notes.push(`K2: ${(walked.asks || []).length} choice points on every road, none against the clock`);
  // K3
  const declared = new Set(contents.chapters.flatMap((c) => valueNames(c.json)));
  const cards = cardsOf(contents.chapters);
  let picks = 0;
  for (const c of contents.chapters) for (const [pt, g] of Object.entries((c.meta && c.meta.games) || {})) {
    if (!g || !Array.isArray(g.cards)) continue; picks++;
    for (const v of g.vars || []) if (!declared.has(v)) problems.push(`K3: ${c.id} "${pt}" fills "${v}", which the story does not declare (VAR ${v} = "")`);
  }
  const artFile = join(root, config.content.art); const items = existsSync(artFile) ? (JSON.parse(readFileSync(artFile, 'utf8')).items || {}) : {};
  for (const card of Object.values(cards)) if (!items[card.art]) problems.push(`K3: card "${card.id}" shows "${card.art}", which is not in the art list (every-road art pack)`);
  if (picks) notes.push(`K3: ${picks} pick${picks === 1 ? '' : 's'}, ${Object.keys(cards).length} cards, every value declared and every picture listed`);
  // K4
  const seen = new Set(); let tags = 0;
  for (const run of walked.runs || []) for (const C of Object.values(run.chapters || {})) for (const t of C.tags || []) if (t.stickers !== undefined && !seen.has(String(t.stickers))) {
    seen.add(String(t.stickers)); tags++;
    const { list, problems: pp } = parseStickers(t.stickers);
    for (const p of pp) problems.push(`K4: stickers: ${p}`);
    for (const s of list) if (!declared.has(s.who) && !cards[s.who]) problems.push(`K4: stickers: "${s.who}" is neither a story value nor a card`);
  }
  if (tags) notes.push(`K4: ${tags} different sticker scenes, all read cleanly`);
  // K7: a sound for every card; each pick used later
  const soundsFile = join(root, (config.content && config.content.shared) || 'content/shared', 'sounds.json');
  const sounds = existsSync(soundsFile) ? JSON.parse(readFileSync(soundsFile, 'utf8')) : {};
  const known = new Set([...Object.keys(sounds.cues || {}), ...SFX]);
  for (const card of Object.values(cards)) {
    if (!card.sound) problems.push(`K7: card "${card.id}" has no "sound": every card answers a tap with a sound (a recorded cue or a built-in one)`);
    else if (!known.has(card.sound)) problems.push(`K7: card "${card.id}" has the sound "${card.sound}", which is neither a recorded cue in sounds.json nor a built-in sound`);
  }
  const ink = contents.chapters.map((c) => { const f = join(root, 'content', c.id, 'story.ink'); return existsSync(f) ? readFileSync(f, 'utf8') : ''; }).join('\n');
  const reads = (v) => (ink.match(new RegExp(`\\{${v}(_[a-z]+)?\\}|\\{${v}_[a-z]+[^}]*\\}|\\b${v}\\b at |\\{${v}\\b`, 'g')) || []).length;
  for (const c of contents.chapters) for (const [pt, g] of Object.entries((c.meta && c.meta.games) || {})) for (const v of (g && g.vars) || []) if (ink && reads(v) < 2) problems.push(`K7: ${c.id} "${pt}" fills "${v}", but the story hardly uses it (${reads(v)} time): what a child picks must show up later, in the words and on the picture`);
  if (picks) notes.push(`K7: ${Object.keys(cards).length} cards, each with a sound the page can make; every pick is used later in the story`);
  // K8: nothing that nags. Looked for in everything a child can read or the config can ask for.
  const NAG = /\b(streaks?|daily|every day|tomorrow|come back (?:tomorrow|later|soon)|don.t miss|hurry|limited time|rewards?|prizes?|bonus(?:es)?|unlock(?:s|ed)?|coins?|score|level up|extra lives|lives left|lose a life|game over|badges?|achievements?|collect them all|notifications?|subscribe|sign up|log ?in|buy|purchase)\b/i;
  const strings = []; const pull = (x, path) => { if (typeof x === 'string') strings.push([path, x]); else if (Array.isArray(x)) x.forEach((v, i) => pull(v, `${path}[${i}]`)); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) pull(v, `${path}.${k}`); };
  for (const c of contents.chapters) { pull(c.meta, c.id); }
  pull({ title: config.title, credit: config.credit, theme: undefined, description: config.description }, 'config');
  for (const [path, str] of strings) if (!/(^|\.)(art|sound|id|kind|night|noun|bg|point|scene|file|src|alt|anchor|note)$/.test(path) && NAG.test(str)) problems.push(`K8: "${str.slice(0, 60)}" (${path}) asks for something a picture book should not (a streak, a return, a prize, a score, a notification)`);
  if (ink) { const t = ink.replace(/\/\/.*$/gm, ''); const m = t.match(NAG); if (m) problems.push(`K8: the story says "${m[0]}": a picture book never asks for a streak, a return, a prize or a score`); }
  const gameJs = bundles.map((f) => readFileSync(join(dist, f), 'utf8')).join('\n');
  if (/Notification\.requestPermission|serviceWorker\.register|navigator\.share|setInterval\([^)]*\)\s*,\s*(?:24|3600)/.test(gameJs)) problems.push('K8: the game asks for notifications or a background worker');
  notes.push('K8: nothing in the words, the config or the page asks for a streak, a return, a prize, a score or a notification');
  if (picks) { const f = followPicks({ contents, config }); problems.push(...f.problems); notes.push(`K7: every place with a spread of casts on three roads (${f.plays} plays, ${f.screens} screens): the words, the pictures and the characters follow what was picked, and nothing else`); }
  return result('kids', { problems, notes });
}
// (for tests) the files a build put in dist/, to show nothing agent-shaped is among them
// The words follow the picks (K7: what a child chose shows up later, and nothing else does). Every place with a spread of
// casts on a few roads is played through the engine; on every screen, the words must not use another place's own words,
// nor name an animal that was not picked, and the characters on the picture must be the ones picked. "Own words" come
// from the cards themselves: a place's words that no other place's card uses; an animal's name, kind and noises that no
// other animal's card uses.
const wordsOf = (t) => String(t || '').toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];
const FIELDS_SKIP = new Set(['id', 'art', 'sound', 'night']);
// Everyday words a card's sentence may carry ("Even the waves went quiet.") are nobody's own.
const EVERYDAY = new Set('even went quiet soft little the and with for all still from that this into over under around very just upon where what when then there their they them were been have has had was its our your out off too also about after before again always never only other some such than these those while who whom whose will would'.split(' '));
function ownWords(cards) {
  const per = new Map(cards.map((c) => [c.id, new Set(Object.entries(c).filter(([k, v]) => !FIELDS_SKIP.has(k) && typeof v === 'string').flatMap(([, v]) => wordsOf(v)))]));
  const out = new Map();
  for (const [id, set] of per) out.set(id, new Set([...set].filter((w) => w.length > 2 && !EVERYDAY.has(w) && ![...per].some(([o, os]) => o !== id && os.has(w)))));
  return out;
}
export function followPicks({ contents, config }, { roads = 3, casts = 8 } = {}) {
  const problems = []; let plays = 0, screens = 0;
  const games = contents.chapters.flatMap((c) => Object.entries((c.meta && c.meta.games) || {}).filter(([, g]) => g && Array.isArray(g.cards)).map(([pt, g]) => ({ ch: c.id, pt, g })));
  const placeGame = games.find((x) => x.g.cards.every((c) => /^bg\./.test(c.art || ''))), friendsGame = games.find((x) => x !== placeGame && x.g.cards.every((c) => /^sticker\./.test(c.art || '')));
  if (!placeGame || !friendsGame) return { problems, plays, screens };
  const placeOwn = ownWords(placeGame.g.cards), friendOwn = ownWords(friendsGame.g.cards), allCards = cardsOf(contents.chapters);
  const seen = new Set();
  for (const place of placeGame.g.cards) for (let ci = 0; ci < casts; ci++) for (let r = 0; r < roads; r++) {
    const n = friendsGame.g.cards.length, need = friendsGame.g.pick || 1;
    const cast = Array.from({ length: need }, (_, j) => friendsGame.g.cards[(ci + j * 3) % n].id).filter((id, i, a) => a.indexOf(id) === i);
    if (cast.length !== need) continue;
    const g = createGame({ contents, config, clock: () => 0, newId: () => 'r_kids', enforcePace: false }); plays++;
    let k = 0, picked = false;
    for (let guard = 0; guard < 600; guard++) {
      const acts = g.actions(); if (!acts.length) break; const o = g.observe();
      if (o.type === 'gap') { g.act({ type: 'advance' }); continue; }
      const here = `${place.id} with ${cast.join(', ')} (road ${r}) at ${o.type === 'line' || o.type === 'choice' ? (o.point || o.tags && o.tags.scene || '') : o.type}`;
      if (o.type === 'line' || o.type === 'choice' || o.type === 'end') {
        screens++;
        const text = [o.text, o.ask, ...(o.choices || []).map((c) => c.text)].join(' ');
        const ws = new Set(wordsOf(text));
        const key = `${place.id}|${[...ws].join(' ')}`;
        if (!seen.has(key)) {
          seen.add(key);
          for (const [pid, own] of placeOwn) if (pid !== place.id) for (const w of own) if (ws.has(w) && !placeOwn.get(place.id).has(w)) problems.push(`K7: ${here}: the words use "${w}", which belongs to ${pid}, in ${place.id}: "${text.slice(0, 70)}"`);
          for (const [aid, own] of friendOwn) if (!cast.includes(aid)) for (const w of own) if (ws.has(w)) problems.push(`K7: ${here}: the words name "${w}" (${aid}), who was not picked: "${text.slice(0, 70)}"`);
        }
        if (picked && o.tags && typeof o.tags.bg === 'string' && o.tags.bg !== place.id) problems.push(`K7: ${here}: the picture is ${o.tags.bg}, the place picked is ${place.id}`);
        if (o.tags && o.tags.stickers) {
          const vars = g.state().vars;
          for (const sp of parseStickers(o.tags.stickers).list) { const card = cardFor(sp.who, vars, allCards); if (card && ![...cast].includes(card.id)) problems.push(`K7: ${here}: a sticker shows ${card.id}, who was not picked`); }
        }
      }
      if (o.type === 'end') break;
      if (o.type === 'choice') {
        const plays_ = acts.filter((a) => a.type === 'play' && a.input);
        if (plays_.length) { const ids = o.game && o.game.cards && o.game.cards.some((c) => placeGame.g.cards.some((p) => p.id === c.id)) ? [place.id] : cast; g.act({ type: 'play', input: { kind: 'cast', ids } }, { by: 'script' }); picked = picked || ids[0] === place.id; continue; }
        const open = g.listChoices().filter((c) => !c.hidden); g.act({ type: 'choose', id: open[(k++ + r) % open.length].id }, { by: 'script' }); continue;
      }
      g.act({ type: 'advance' });
    }
  }
  return { problems: [...new Set(problems)], plays, screens };
}
export const distFiles = (root) => { const out = []; const walk = (d, p = '') => { for (const f of readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) walk(join(d, f.name), `${p}${f.name}/`); else out.push(`${p}${f.name}`); } }; walk(join(root, 'dist')); return out; };
