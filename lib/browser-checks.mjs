// every-road check --browser: the slow checks, in a real browser (Playwright's Chromium), against the preview build.
// Each holds a rule from the default UX rules (rules/UX-RULES.md); the rule's number is in the check's name.
//
//   reading time (R1)     a countdown never runs out before the reader has had time to read
//   text stays put (R4)   while a choice is up, the text above it keeps its size and contrast
//   every moment against the clock (R9 R10 R11)   every press-and-hold and the first countdown of each chapter, with
//                         real input (a finger through the browser's own touch pipeline with the CPU slowed 4x, the
//                         mouse, the keyboard), read the way people read: slow, fast (tapping the words), skimming,
//                         arriving from two screens back. The button is up while the words come, the countdown starts
//                         once, a tap on the words touches nothing else, the meter moves at once, the option is taken
//   continue (R5, R6)     only the panel and Continue move the story on; Continue is a big target
//   first choice (R8)     the first choice comes inside 30 seconds at typewriter pace
//   saves (S1, S3, S6)    reload resumes on the same screen; three named slots; clearing one takes two presses;
//                         Start over asks first
//   side trip (S2)        a finished chapter replays without touching the saved run
//   narrator card (W5)    a change of narrator opens on a card that names them
//   choice map (W4)       Continue and Back at its foot, each at least 44 px; chapters not reached are locked
//   fit (L1)              no word split mid-word, no clipped text, no sideways scroll, at nine widths
//   small games (M4 M5)   each newer small game the story has (keep hold, the die, three stones, trace, gather),
//                         played with real input (a finger through the browser's touch pipeline, the mouse, the
//                         keyboard): what is started finishes; a tap on the words resets nothing; nothing can be
//                         done twice; a full-screen game opens only on the reader's own press; the result is the
//                         one the story's data says; nothing in them splits a word or runs off the screen
//   no clock before its targets (R13)  every game on the picture that keeps a clock, as it comes and with its picture
//                         held back 6 s: the clock does not move, nor its lead count, until the picture is in and its
//                         things are drawn; a round-up's lit marker is wide, dark-edged and on screen, on every picture
//                         it is played on; a countdown under a passage starts with its options up
//   text holds still (R12)  every choice that is not against the clock, at phone widths, with the words coming at each text speed: the
//                         choice's room is held under the words from before the first of them, so the passage, the
//                         panel and the picture's edge do not move by a pixel while the words come or when the choice
//                         shows; the typewriter keeps its own pace (the numbers in engine/core/reading.js)
//   pages scroll (L5)     the game page never scrolls; every other page (the choice map, What changed, make/, the
//                         audition) scrolls to its last line under a real finger and a real wheel, at three widths
//   overlap (L3)          nothing drawn on top of anything else, at five screen sizes on several roads
//   carry notices (W7)    where a story turns them on: the notice after a choice that carries fits, covers nothing
//                         and goes by itself, at nine widths
//   demo mode (D1 to D5)  where a story turns it on: the pill on the title, a line, a choice, a narrator's chapter and
//                         the end cards at nine widths, covering nothing; the note at a choice that carries and at the
//                         first small game at nine widths, above the question, covering nothing, and its × (a real
//                         tap) hides it without moving an option; the payoff note above its paragraph from the first
//                         moment; Your roads and Now make yours; one of each note reached by a reader playing through;
//                         the player's setting hides them all, and the device remembers
//   page errors           none, anywhere
//
// The states are real saves made by the engine (the same door as everything else), put into the page before the
// game starts. Pictures of every state go into build/browser/.
import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { buildSite } from './build.mjs';
import { serveDir, launch, sleep, fingerFor, engineOf } from './browser.mjs';
import { scanPage } from './fitscan.mjs';
import { reachOnPage } from './reach.mjs';
import { overlapsOnPage } from './overlap.mjs';
import { result } from './checks/result.mjs';
import { createGame } from '../engine/core/engine.js';
import { povCard, mainOf } from '../engine/core/pov.js';
import { keysFor, prefs } from '../engine/ports/store.js';
import { carryLine, gameLine, payoffNote, roadsFor } from '../engine/core/demo.js';
import { typeMs, charsPerSecond } from '../engine/core/reading.js';
import { bandFor } from '../engine/minigames/common.js';
import { MINIGAMES } from '../engine/minigames/index.js';
import { localDoor } from './browser.mjs';
import { LIVE } from '../engine/agents/door.js';
import { narrationOf, manifestPath } from '../engine/core/narr-key.js';

export const WIDTHS = [320, 375, 390, 414, 768, 1024, 1280, 1440, 1920];
export const SIZES = [
  { name: 'small phone', width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true, road: 'last' },
  { name: 'phone, bars showing', width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true, road: 11 },
  { name: 'phone', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true, road: 'first' },
  { name: 'small desktop', width: 1040, height: 600, deviceScaleFactor: 1, road: 12 },
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, road: 'first' },
];
const PHONE = SIZES[2], DESKTOP = SIZES[4];
// L6: the windows a sheet must fit, both ways round: small and big phones, a tablet, a desktop and half a desktop screen.
export const SHEET_SIZES = [[360, 740], [740, 360], [390, 844], [844, 390], [430, 932], [932, 430], [768, 1024], [1024, 768], [1024, 1366], [1366, 1024], [1440, 900], [1440, 1800], [800, 700]].map(([width, height]) => ({ width, height, deviceScaleFactor: 1, isMobile: Math.min(width, height) < 500, hasTouch: Math.min(width, height) < 500 }));
const vpFor = (w) => (w < 700 ? { width: w, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { width: w, height: 900, deviceScaleFactor: 1 });
const words = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
const uniq = (a) => [...new Set(a)];

// ── States: saves the engine makes, one per screen worth measuring ──
// A save holds the log and how many screens of the chapter have been shown; Continue shows the next one. So to come
// back on a given screen the count stops one short of it; for a question, two short (its screen, then the question).
const saveAt = (g, o) => { const c = g.cursor(); const back = o.type === 'end' ? 0 : o.type === 'choice' ? 2 : 1; return { schema: 1, run: JSON.parse(JSON.stringify(g.run())), cursor: { ...c, beats: Math.max(0, c.beats - back) } }; };
export function makeStates(contents, config) {
  let seed = 20261113; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const playUntil = (road, look) => {
    const g = createGame({ contents, config, enforcePace: false, clock: () => 1, newId: () => 'r_browser000000000000' });
    for (let guard = 0; guard < 9000; guard++) {
      const acts = g.actions(); const o = g.observe();
      if (o.type !== 'gap' && look(o, g)) return saveAt(g, o);
      if (!acts.length) break;
      if (o.type === 'choice') {
        const plays = acts.filter((a) => a.type === 'play'); if (plays.length && !acts.some((a) => a.type === 'choose')) { g.act(plays[0], { by: 'script' }); continue; }
        const all = g.listChoices(); const open = all.filter((c) => !c.hidden);
        const c = road === 'first' ? (open[0] || all[0]) : road === 'last' ? (open[open.length - 1] || all[0]) : all[Math.floor(rnd() * all.length)];
        g.act({ type: 'choose', id: c.id }, { by: 'script' }); continue;
      }
      g.act({ type: 'advance' });
    }
    return null;
  };
  const states = {}, best = {}, clocks = {}, stills = {}, gamesAt = {}, fieldsAt = {}, ringsAt = {}; let lastLine = 0;
  for (let i = 0; i < 160; i++) playUntil(null, (o, g) => {
    const ch = o.chapter; if (!ch) return false;
    const keep = (name, score) => { const k = `${ch}-${name}`; if (!best[k] || score > best[k].score) best[k] = { score, save: saveAt(g, o) }; };
    if (o.type === 'line') { lastLine = words(o.text); keep('long', lastLine); }
    const full = !!(o.type === 'choice' && o.game && MINIGAMES[o.game.id] && MINIGAMES[o.game.id].fullscreen);   // its clock starts on its own press
    if (o.type === 'choice' && !full && (o.hold > 0 || o.timed > 0) && !clocks[`${ch}-${o.point}`]) clocks[`${ch}-${o.point}`] = { save: saveAt(g, o), hold: o.hold > 0, grip: o.grip > 0 };
    if (o.type === 'choice' && o.game && ['grip', 'dice', 'runes', 'trace', 'gather', 'layers', 'whistle', 'tug', 'lift'].includes(o.game.id) && !gamesAt[o.game.id]) gamesAt[o.game.id] = { save: saveAt(g, o), chapter: ch, point: o.point, ask: o.ask, game: o.game, timed: o.timed || 0, grip: o.grip || 0, all: g.listChoices().map((c) => ({ id: c.id, hidden: !!c.hidden })), bg: g.bg ? g.bg() : '' };
    if (o.type === 'choice' && o.game && o.game.id === 'gather' && o.game.targets && g.bg && o.game.targets[g.bg()] && !fieldsAt[g.bg()]) fieldsAt[g.bg()] = { save: saveAt(g, o), chapter: ch, point: o.point, game: o.game, bg: g.bg(), all: g.listChoices().map((c) => ({ id: c.id, hidden: !!c.hidden })) };
    if (o.type === 'choice' && o.game && ['hold', 'grip'].includes(o.game.id) && Array.isArray(o.game.ring) && !ringsAt[o.game.id]) ringsAt[o.game.id] = { save: saveAt(g, o), chapter: ch, point: o.point, game: o.game, timed: o.timed || 0, hold: o.hold || 0, grip: o.grip || 0, all: g.listChoices().map((c) => ({ id: c.id, hidden: !!c.hidden })) };
    if (o.type === 'line' && o.find && !gamesAt.find) gamesAt.find = { save: saveAt(g, o), chapter: ch, find: o.find, spots: (o.spots || []).filter((x) => x.need).map((x) => x.id) };
    if (o.type === 'choice' && !(o.hold > 0 || o.timed > 0) && (!stills[`${ch}-${o.point}`] || lastLine > stills[`${ch}-${o.point}`].words)) stills[`${ch}-${o.point}`] = { save: saveAt(g, o), words: lastLine };
    if (o.type === 'choice' && !o.game) {
      const opts = (o.choices || []).filter((c) => !c.hidden);
      keep('choice-wide', opts.reduce((a, c) => a + c.text.length, 0) + (o.ask || '').length);
      keep('choice-tall', lastLine * 6 + (o.ask || '').length + opts.reduce((a, c) => a + 60 + c.text.length, 0));
    }
    return false;
  });
  const main = mainOf(config);
  contents.chapters.forEach((c, i) => {
    states[`${c.id}-first`] = { save: playUntil('first', (o) => o.type === 'line' && o.chapter === c.id) };
    for (const k of ['long', 'choice-wide', 'choice-tall']) if (best[`${c.id}-${k}`]) states[`${c.id}-${k}`] = { save: best[`${c.id}-${k}`].save, choice: k.startsWith('choice') };
    states[`${c.id}-end`] = { save: playUntil('first', (o) => o.type === 'end' && o.chapter === c.id), end: true };
    states[`${c.id}-end-far`] = { save: playUntil('last', (o) => o.type === 'end' && o.chapter === c.id), end: true };
    if (i > 0 && povCard(contents.chapters, c.id, main)) states[`${c.id}-card`] = { save: states[`${contents.chapters[i - 1].id}-end`].save, card: true, next: true };
  });
  const fullG = (o) => !!(o.game && MINIGAMES[o.game.id] && MINIGAMES[o.game.id].fullscreen);
  const timed = playUntil('first', (o) => o.type === 'choice' && !!o.timed && !o.hold && !o.grip && !fullG(o)) || playUntil('first', (o) => o.type === 'choice' && !!o.timed && !o.grip && !fullG(o));
  if (timed) states.timed = { save: timed, choice: true };
  // The first moment against the clock in each chapter, on the story's first road, and a save two screens before it.
  const first = {};
  for (const c of contents.chapters) {
    const g0 = { cur: null };
    const save = playUntil('first', (o, g) => { if (o.chapter === c.id && o.type === 'choice' && (o.hold > 0 || o.timed > 0) && !o.grip && !fullG(o)) { g0.cur = { point: o.point, arrive: (() => { const s2 = saveAt(g, o); return { ...s2, cursor: { ...s2.cursor, beats: Math.max(0, s2.cursor.beats - 2) } }; })() }; return true; } return false; });
    if (save && g0.cur) { first[`${c.id}-${g0.cur.point}`] = g0.cur.arrive; if (!clocks[`${c.id}-${g0.cur.point}`]) clocks[`${c.id}-${g0.cur.point}`] = { save, hold: false }; }
  }
  for (const [k, v] of Object.entries(clocks)) states[`clock-${k}`] = { save: v.save, choice: true, clock: true, hold: v.hold, grip: !!v.grip, first: !!first[k], arrive: first[k] || null };
  for (const [k, v] of Object.entries(states)) if (!v.save) delete states[k];
  // Every choice that is not against the clock (a plain one, a die, three stones, the button that opens a full-screen
  // game), on the road that puts the most words above it: for R12. Kept off
  // the list the other checks walk.
  Object.defineProperty(states, 'stills', { value: stills, enumerable: false });
  // The first of each newer small game (grip, dice, runes, trace, gather, layers), for the small-games check.
  Object.defineProperty(states, 'games', { value: gamesAt, enumerable: false });
  // A round-up played on a picture: one save for each picture it is played on (R13: its markers must show on every one).
  Object.defineProperty(states, 'fields', { value: fieldsAt, enumerable: false });
  // A press-and-hold and a keep-hold whose chapter gives them a place on the picture ("ring"): the picture answers them.
  Object.defineProperty(states, 'rings', { value: ringsAt, enumerable: false });
  return states;
}

// ── In the page ──
const settledFn = () => document.getElementById('more').classList.contains('on') || document.getElementById('app').dataset.mode !== 'line' || !!(document.getElementById('findline') && !document.getElementById('findline').hidden);
async function seed(ctx, game, save, { fast = true } = {}) {
  const p = prefs(game);
  await ctx.addInitScript(({ key, save: sv, muted, fastKey, fast: f }) => {
    try { if (sv && !sessionStorage.getItem('er-seeded')) { localStorage.setItem(key, JSON.stringify(sv)); sessionStorage.setItem('er-seeded', '1'); } localStorage.setItem(muted, 'true'); if (f) localStorage.setItem(fastKey, 'true'); } catch (e) {}
  }, { key: keysFor(game, 1).run, save, muted: p('muted'), fastKey: p('test-fast-reading'), fast });
}
async function open(browser, vp, game, base, state, { path = '/', fast = true, motion = 'reduce', init = null, begin = true, slow = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor || 1, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, reducedMotion: motion });
  if (init) await ctx.addInitScript(init);
  if (state) await seed(ctx, game, state.save, { fast });
  else await seed(ctx, game, null, { fast });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url().replace(base, '')}`); });
  // slow: { match: <RegExp>, ms }: requests that match are held back this long (a picture on a slow line)
  if (slow) await page.route(slow.match, async (route) => { await sleep(slow.ms); await route.continue().catch(() => {}); });
  await page.goto(base + path, { waitUntil: 'load' });
  if (path === '/' && state && !begin) { await page.waitForFunction(() => !document.getElementById('begin').disabled, null, { timeout: 8000 }).catch(() => {}); await sleep(300); }
  else if (path === '/' && state) {
    await page.waitForFunction(() => !document.getElementById('begin').disabled, null, { timeout: 8000 }).catch(() => {});
    for (let i = 0; i < 12 && (await mode(page)) === 'gate'; i++) { await page.locator('#begin').click().catch(() => {}); await sleep(250); }
    if (state.next) { await page.locator('#nextChapter').click(); await sleep(500); }
    else if (!state.end) {
      if (!(await page.evaluate(settledFn))) { await tapPanel(page); await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {}); }
      if (state.choice) { await toMode(page, 'choice'); await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {}); }
    }
    await sleep(500);
  } else await sleep(400);
  return { ctx, page, errors };
}
const mode = (page) => page.evaluate(() => document.getElementById('app') ? document.getElementById('app').dataset.mode : 'page');
// A tap on the words. On a find (spots that must be found before reading on) it first touches every glint, as a
// reader would: a find has no timer and no Continue until they are all found.
const findAll = (page) => page.evaluate(() => { const o = window.everyRoad && window.everyRoad.observe(); if (!(o && o.find)) return false; document.querySelectorAll('.spot.need:not(.found)').forEach((b) => b.click()); return true; }).catch(() => false);
const tapPanel = async (page) => { if (await findAll(page)) await sleep(300); return page.locator('#panel').click({ position: { x: 40, y: 30 }, timeout: 5000 }).catch(() => {}); };
async function toMode(page, want, { limit = 80 } = {}) {
  for (let i = 0; i < limit; i++) {
    const m = await mode(page); if (m === want) return true;
    if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(200); continue; }
    if (m === 'end') return false;
    if (!(await page.evaluate(settledFn))) { await tapPanel(page); await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {}); continue; }
    await tapPanel(page); await sleep(150);
  }
  return (await mode(page)) === want;
}
// Plays from where the page stands to the end of the current chapter, taking the first (or last) open option.
async function playToEnd(page, road = 'first') {
  for (let i = 0; i < 400; i++) {
    const m = await mode(page);
    if (m === 'end') return true;
    if (m === 'choice') { const all = await page.evaluate(() => window.everyRoad.listChoices().map((c) => ({ id: c.id, hidden: !!c.hidden }))); const open = all.filter((c) => !c.hidden); const id = (road === 'last' ? open[open.length - 1] || all[0] : open[0] || all[0]).id; await page.evaluate((x) => window.everyRoad.choose(x), id); await sleep(150); continue; }
    if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(200); continue; }
    if (!(await page.evaluate(settledFn))) await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {});
    await tapPanel(page); await sleep(90);
  }
  return false;
}

// ── The checks ──
// only: a list of group names, to run part of the suite while working on one thing (the result is marked partial; a
// release needs the whole run). Groups, in order: reading, clock, continue, pages, sound, carry, demo, games, still, scroll, fit, overlap.
// A desktop window at about half width (a playtester plays in a pane beside their notes): the phone layout, with a mouse.
const HALF = { name: 'half-width', width: 800, height: 900, deviceScaleFactor: 1 };
export const BROWSER_GROUPS = ['reading', 'clock', 'continue', 'pages', 'sound', 'carry', 'demo', 'games', 'dev', 'seat', 'narration', 'kids', 'still', 'scroll', 'fit', 'screens', 'overlap'];
// engine: 'chromium' (the default) or 'webkit' (the Safari engine: the stand-in for an iPhone; see lib/browser.mjs
// fingerFor for what a finger is there). Its pictures go into build/browser-webkit/.
export async function runBrowserChecks(root, { log = () => {}, engine = process.env.EVERY_ROAD_BROWSER || 'chromium', out = join(root, engine === 'webkit' ? 'build/browser-webkit' : 'build/browser'), quick = false, only = null } = {}) {
  if (only) { const bad = only.filter((k) => !BROWSER_GROUPS.includes(k)); if (bad.length) throw new Error(`check --browser --only: no group called ${bad.join(', ')} (the groups: ${BROWSER_GROUPS.join(', ')})`); }
  const run = (k) => !only || only.includes(k);
  const { data, dist, devAllowed } = await buildSite(root);
  const contents = { chapters: data.chapters }, config = data.config, GAME = config.game;
  rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
  const states = makeStates(contents, config);
  const door = await localDoor(data);   // the together seat's door, in memory, as the Worker serves it
  const server = await serveDir(dist, 0, { api: door }); const base = server.base;
  const browser = await launch({ engine });
  const results = []; const allErrors = [];
  const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) }).catch(() => {});
  const t0 = Date.now();
  // No check plays out loud (lib/browser.mjs, SILENT): every page this browser opens must be under the lock, in
  // either engine, before a single check runs. A page's sound still runs and is measured; the speakers get nothing.
  {
    const c = await browser.newContext(); const pg = await c.newPage();
    await pg.goto(base + '/', { waitUntil: 'load' });
    const silent = await pg.evaluate(() => !!window.__EVERY_ROAD_SILENT__ && !!(window.AudioNode && AudioNode.prototype.__erSilent));
    await c.close();
    if (!silent) { await browser.close(); server.close(); throw new Error(`the ${engine} pages are not silenced (lib/browser.mjs SILENT): no browser check may run where it could play to the speakers`); }
  }
  try {
    // R1, R4: reading time before a countdown; the text above a choice keeps its size and contrast.
    if (!run('reading')) { /* not asked for */ } else if (states.timed) {
      const P = [], N = [];
      for (const vp of [PHONE, DESKTOP]) {
        const { ctx, page, errors } = await open(browser, vp, GAME, base, { save: states.timed.save }, { fast: false });
        const lineStyle = await page.evaluate(() => { const t = getComputedStyle(document.getElementById('text')); return { size: t.fontSize, color: t.color, opacity: t.opacity }; });
        await tapPanel(page);
        await page.waitForFunction(() => document.getElementById('app').dataset.mode === 'choice', null, { timeout: 20000 }).catch(() => {});
        const shown = Date.now();
        await page.waitForSelector('.choices.ready', { timeout: 3000 }).catch(() => {}); await sleep(400);
        const tm = await page.evaluate(() => window.everyRoad.timing());
        const choiceStyle = await page.evaluate(() => { const t = getComputedStyle(document.getElementById('text')); return { size: t.fontSize, color: t.color, opacity: t.opacity }; });
        const bar = () => page.evaluate(() => Number((getComputedStyle(document.getElementById('timerbar')).transform.match(/matrix\(([-\d.]+)/) || [0, 1])[1]));
        if (!tm) { P.push(`${vp.name}: no countdown was running at the timed choice`); await ctx.close(); continue; }
        await sleep(Math.max(0, tm.startsIn - 500)); const stillFull = await bar(); const stillHere = (await mode(page)) === 'choice';
        await page.waitForFunction(() => Number((getComputedStyle(document.getElementById('timerbar')).transform.match(/matrix\(([-\d.]+)/) || [0, 1])[1]) < 0.97, null, { timeout: tm.wait + 4000 }).catch(() => {});
        const startedAfter = Date.now() - shown;
        await page.waitForSelector('#timer.urgent', { timeout: tm.wait + 3000 }).catch(() => {}); const urgentAfter = Date.now() - shown; const atWindow = await bar();
        await shot(page, `reading-time-${vp.name}`);
        await page.waitForFunction(() => document.getElementById('app').dataset.mode !== 'choice', null, { timeout: tm.ms + 6000 }).catch(() => {});
        const fellAfter = Date.now() - shown;
        const ok = tm.wait >= 2000 && stillFull === 1 && stillHere && Math.abs(startedAfter - tm.lead) < 1600 && Math.abs(urgentAfter - tm.wait) < 1600 && atWindow > 0.35 && atWindow < 0.65 && fellAfter >= tm.wait + tm.ms - 600;
        (ok ? N : P).push(`${vp.name}: reading time ${(tm.wait / 1000).toFixed(1)} s; bar still for ${(tm.lead / 1000).toFixed(1)} s (moved after ${(startedAfter / 1000).toFixed(1)} s); urgent after ${(urgentAfter / 1000).toFixed(1)} s with ${atWindow.toFixed(2)} of the bar left; fell after ${(fellAfter / 1000).toFixed(1)} s (window ${tm.ms} ms)`);
        const same = choiceStyle.size === lineStyle.size && choiceStyle.color === lineStyle.color && choiceStyle.opacity === lineStyle.opacity;
        results.push(result(`text stays put (R4) ${vp.name}`, { problems: same ? [] : [`while reading: ${lineStyle.size} ${lineStyle.color} ${lineStyle.opacity}; with the choice up: ${choiceStyle.size} ${choiceStyle.color} ${choiceStyle.opacity}`], notes: same ? [`${lineStyle.size}, ${lineStyle.color}, both times`] : [] }));
        allErrors.push(...errors); await ctx.close();
      }
      results.unshift(result('reading time (R1)', { problems: P, notes: N }));
    } else results.push(result('reading time (R1)', { notes: ['no countdown in this story: nothing to measure'] }));

    // R9, R10, R11: every moment against the clock, played with REAL input, the way people read. Nothing here goes
    // through the window.everyRoad seam or a dispatched event: a finger goes through the browser's own touch pipeline
    // (touchStart ... touchEnd), the mouse and keys are Playwright's. The phone's CPU is slowed 4x. Motion is on (the words
    // come at typewriter pace), as most players have it.
    // Readers: slow (reads at 220 words a minute, never taps the words), fast (taps the words 1.2 s into the reveal,
    // then presses at once), skim (taps the words, reads on 2 s, presses), early (finger down the moment the screen
    // starts), late (too little time left to fill it), short (late, and let go short of full), space (the keyboard,
    // focus elsewhere), arrive (the first moment of each chapter: two screens earlier, tapping through like a reader).
    // A case passes when: the button is on screen within 600 ms of its passage starting; the countdown starts once
    // (its start never moves, the bar never refills); a tap on the words finishes them and touches nothing else; the
    // meter moves within 150 ms of a press; and the held (or tapped) option is taken. A plain tap that is down when
    // time runs out lands too.
    if (run('clock')) {
      const P = [], N = [];
      const clockStates = Object.entries(states).filter(([, v]) => v.clock && !v.grip);   // a grip is held to the end, not filled or tapped: the small-games check plays it
      const holdStates = clockStates.filter(([, v]) => v.hold).slice(0, quick ? 1 : 6);
      const firstStates = clockStates.filter(([, v]) => v.first && v.arrive);
      const tapStates = clockStates.filter(([, v]) => !v.hold && v.first);
      const INSTRUMENT = () => {
        const p = window.__p = { lines: [], choices: [], starts: [], barUp: 0, lastBar: null, downAt: 0, movedAt: 0, picks: 0 };
        const go = () => {
          const text = document.getElementById('text'), ch = document.getElementById('choices'), app = document.getElementById('app');
          if (!text || !ch) return setTimeout(go, 20);
          new MutationObserver(() => { const t = performance.now(); if (!p.lines.length || t - p.lines[p.lines.length - 1] > 120) p.lines.push(t); }).observe(text, { childList: true });
          new MutationObserver(() => { if (ch.children.length) p.choices.push(performance.now()); }).observe(ch, { childList: true });
          const bar = document.getElementById('timerbar');
          const tick = () => {
            const er = window.everyRoad; const m = app.dataset.mode;
            const t = er && er.timing && er.timing(); if (t && !p.starts.includes(t.startedAt)) p.starts.push(t.startedAt);
            const b = Number((/scaleX\(([\d.]+)\)/.exec(bar.style.transform || '') || [0, 1])[1]);
            if (m === 'choice' && t) { if (p.lastBar !== null && b > p.lastBar + 0.02) p.barUp++; p.lastBar = b; } else if (m !== 'choice') p.lastBar = null;
            const h = er && er.holding && er.holding(); if (h && h.held > 0 && p.downAt && !p.movedAt) p.movedAt = performance.now();
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        };
        window.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest && e.target.closest('.choice.hold') && !window.__p.downAt) window.__p.downAt = performance.now(); }, true);
        window.addEventListener('keydown', (e) => { if (e.key === ' ' && window.everyRoad && window.everyRoad.holding && window.everyRoad.holding() && !window.__p.downAt) window.__p.downAt = performance.now(); }, true);
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
      };
      const hands = async (ctx, page, vp) => {
        if (vp.hasTouch) { const f = await fingerFor(ctx, page, { slow: 4 }); return { kind: 'touch', down: f.down, up: f.up }; }   // a finger, with the phone's CPU slowed 4x (Chromium)
        return { kind: 'mouse', down: async (pt) => { await page.mouse.move(pt.x, pt.y); await page.mouse.down(); }, up: () => page.mouse.up() };
      };
      const centre = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return b ? { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) } : null; };
      const tapWords = async (page, hand) => { const b = await page.locator('#text').boundingBox(); if (!b) return; const pt = { x: Math.round(b.x + Math.min(40, b.width / 3)), y: Math.round(b.y + Math.min(14, b.height / 3)) }; await hand.down(pt); await sleep(60); await hand.up(); };
      const lastPick = (page) => page.evaluate(() => { const c = window.everyRoad.getState().choices; return c[c.length - 1] || ''; });
      const gone = (page, ms) => page.waitForFunction(() => document.getElementById('app').dataset.mode !== 'choice', null, { timeout: ms }).then(() => true, () => false);
      const atClock = (page, ms = 25000) => page.waitForFunction(() => document.getElementById('app').dataset.mode === 'choice' && document.querySelector('#choices .choice'), null, { timeout: ms, polling: 16 });
      const onScreen = (page) => page.evaluate(() => { const b = document.querySelector('#choices .choice'); if (!b) return false; const r = b.getBoundingClientRect(), pr = document.getElementById('panel').getBoundingClientRect(); const cy = r.top + r.height / 2; return r.width > 0 && cy > Math.max(0, pr.top) && cy < Math.min(innerHeight, pr.bottom); });
      const caseFor = async (key, state, vp, how) => {
        const tag = `${key} · ${vp.name} · ${how}`;
        const save = how === 'arrive' ? state.arrive : state.save;
        const { ctx, page, errors } = await open(browser, vp, GAME, base, { save }, { fast: false, init: INSTRUMENT, begin: false, motion: 'no-preference' });
        try {
          const hand = await hands(ctx, page, vp);
          if (how === 'early') {   // the finger goes down the moment the button is there
            await page.locator('#begin').click();
            await atClock(page, 25000);
          } else {
            await page.locator('#begin').click();
            if (how === 'arrive') {   // tap through like a reader: finish the words, then Continue, until the moment comes
              for (let i = 0; i < 40; i++) {
                if (await page.evaluate(() => document.getElementById('app').dataset.mode === 'choice' && !!document.querySelector('#choices .choice'))) break;
                if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(300); continue; }
                await sleep(450); await tapWords(page, hand);
              }
            }
            await atClock(page);
          }
          const choicesAt = await page.evaluate(() => window.__p.choices[window.__p.choices.length - 1]);
          const lineAt = await page.evaluate((c) => Math.max(...window.__p.lines.filter((t) => t <= c + 5)), choicesAt);
          const lag = Math.round(choicesAt - lineAt), seen = await onScreen(page);
          if (lag > 600 || !seen) P.push(`${tag}: the option${seen ? '' : ' was not on screen, and it'} came ${lag} ms after its passage started (600 at most: it should be up while the words come)`);
          const info = await page.evaluate(() => ({ h: window.everyRoad.holding(), all: window.everyRoad.listChoices(), sinceLine: 0 }));
          const isHold = !!info.h; const want = isHold ? info.h.id : info.all.find((c) => !c.hidden).id; const fallback = (info.all.find((c) => c.hidden) || {}).id || '';
          const sel = isHold ? '.choice.hold' : '#choices .choice';
          const at = await centre(page, sel); if (!at) { P.push(`${tag}: the button has no place on screen`); return; }
          // the reader
          const sinceStart = async () => page.evaluate((l) => performance.now() - l, lineAt);
          const waitTo = async (ms) => { const d = ms - await sinceStart(); if (d > 0) await sleep(d); };
          if (how === 'fast' || how === 'skim' || how === 'space') {
            await waitTo(1200);
            const before = await page.evaluate(() => ({ s: window.__p.starts.slice(), h: window.everyRoad.holding() }));
            if (how !== 'space') {
              await tapWords(page, hand); await sleep(150);
              const after = await page.evaluate(() => ({ typing: window.everyRoad.typing(), m: document.getElementById('app').dataset.mode, s: window.__p.starts.slice(), h: window.everyRoad.holding() }));
              if (after.typing) P.push(`${tag}: a tap on the words did not finish them`);
              if (after.m !== 'choice') P.push(`${tag}: a tap on the words moved the story on (${after.m})`);
              if (after.h && after.h.held > 0) P.push(`${tag}: a tap on the words pressed the hold`);
              if (after.s.length > Math.max(1, before.s.length)) P.push(`${tag}: a tap on the words started the countdown again`);
            }
            if (how === 'skim') await sleep(2000);
          }
          if (how === 'slow') { const tm = await page.evaluate(() => window.everyRoad.timing()); await sleep(Math.max(0, (tm ? tm.windowIn : 3000) - 2000)); }
          if (how === 'late' || how === 'short') { await page.waitForFunction(() => !!window.everyRoad.timing(), null, { timeout: 5000 }); const tm = await page.evaluate(() => window.everyRoad.timing()); await sleep(Math.max(0, tm.windowIn + tm.ms - Math.min(1000, (info.h ? info.h.need : 1000) * 0.5))); }
          if ((await mode(page)) !== 'choice') { P.push(`${tag}: the countdown ran out before the press`); return; }
          const t0 = Date.now();
          if (!isHold) {   // a timed choice: tap the option. Options take a tap 0.38 s after they appear (a Continue tap
            // meant for the words must not land on one); a hold takes a press at once.
            await page.waitForSelector('.choices.ready', { timeout: 3000 }).catch(() => {}); await sleep(120);
            await hand.down(at); await sleep(70); await hand.up();
            const done = await gone(page, 3000); const got = done ? await lastPick(page) : '';
            (got === want ? N : P).push(`${tag} (${hand.kind}): up after ${lag} ms; tapped "${want}", took "${got}"`);
          } else {
            if (how === 'space') await page.keyboard.down('Space'); else await hand.down(at);
            if (how === 'short') {
              await sleep(Math.min(1000, info.h.need * 0.5) + 250);
              const over = await page.evaluate(() => ({ m: document.getElementById('app').dataset.mode, tm: window.everyRoad.timing() }));
              if (over.m !== 'choice' || !over.tm || !over.tm.over) { P.push(`${tag}: the countdown did not wait for a press that was under way`); return; }
              await hand.up();
              const got = (await gone(page, 2500)) ? await lastPick(page) : '';
              (got === fallback ? N : P).push(`${tag}: let go short of full after time was up; took "${got}"${got === fallback ? ' (the fallback)' : `, expected the fallback "${fallback}"`}`);
            } else {
              const done = await gone(page, info.h.need + 5000); const took = Date.now() - t0;
              if (how === 'space') await page.keyboard.up('Space'); else await hand.up();
              const pp = await page.evaluate(() => ({ downAt: window.__p.downAt, movedAt: window.__p.movedAt }));
              const moved = pp.downAt && pp.movedAt ? Math.round(pp.movedAt - pp.downAt) : null;
              const got = done ? await lastPick(page) : '';
              const ok = got === want && moved !== null && moved <= 150;
              (ok ? N : P).push(`${tag} (${how === 'space' ? 'Space' : hand.kind}): up ${lag} ms into the passage; the meter moved ${moved === null ? 'never' : `${moved} ms`} after the press; ${got ? `"${got}" taken after ${took} ms` : 'nothing taken'} (needs ${info.h.need})${got && got !== want ? `, expected "${want}"` : ''}`);
              if (!ok) await shot(page, `press-${key}-${vp.name}-${how}`);
            }
          }
          const p = await page.evaluate(() => ({ starts: window.__p.starts.length, barUp: window.__p.barUp }));
          if (p.starts > 1) P.push(`${tag}: the countdown started ${p.starts} times on one screen`);
          if (p.barUp) P.push(`${tag}: the countdown bar filled up again (${p.barUp} times)`);
        } catch (e) { P.push(`${tag}: ${String(e.message).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      };
      for (const [name, state] of holdStates) {
        const key = name.replace(/^clock-/, '');
        for (const how of quick ? ['slow', 'fast', 'early'] : ['slow', 'fast', 'skim', 'early', 'late', 'short']) await caseFor(key, state, PHONE, how);
        for (const how of quick ? ['slow', 'space'] : ['slow', 'fast', 'late', 'short', 'space']) await caseFor(key, state, DESKTOP, how);
      }
      for (const [name, state] of firstStates) { const key = name.replace(/^clock-/, ''); for (const vp of quick ? [PHONE] : [PHONE, DESKTOP]) await caseFor(key, state, vp, 'arrive'); }
      for (const [name, state] of tapStates) { const key = name.replace(/^clock-/, ''); for (const vp of quick ? [PHONE] : [PHONE, DESKTOP]) await caseFor(key, state, vp, 'fast'); }
      // A plain tap is taken on the way up. A finger that is down on an option when time runs out still lands.
      for (const [name, state] of tapStates.slice(0, 1)) {
        for (const vp of quick ? [PHONE] : [PHONE, DESKTOP]) {
          const { ctx, page, errors } = await open(browser, vp, GAME, base, { save: state.save }, { fast: false, init: INSTRUMENT, motion: 'no-preference' });
          try {
            const hand = await hands(ctx, page, vp);
            await page.waitForFunction(() => document.getElementById('app').dataset.mode === 'choice' && !!window.everyRoad.timing(), null, { timeout: 25000 });
            const info = await page.evaluate(() => ({ tm: window.everyRoad.timing(), all: window.everyRoad.listChoices() }));
            const want = info.all.find((c) => !c.hidden).id; const at = await centre(page, '#choices .choice');
            await sleep(Math.max(0, info.tm.windowIn + info.tm.ms - 600));
            await hand.down(at); await sleep(1400); const still = await mode(page); await hand.up();
            const got = (await gone(page, 2500)) ? await lastPick(page) : '';
            (still === 'choice' && got === want ? N : P).push(`${name.replace(/^clock-/, '')} · ${vp.name} · tap held over the end (${hand.kind}): finger down 0.6 s before time ran out, up 0.8 s after; ${still === 'choice' ? '' : 'the fallback was taken under the finger; '}took "${got}"${got === want ? '' : `, expected "${want}"`}`);
          } catch (e) { P.push(`${name} tap held over the end · ${vp.name}: ${String(e.message).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
      }
      if (!clockStates.length) N.unshift('no countdown or press-and-hold in this story (a grip, if it has one, is played by the small-games check)');
      results.push(result('every moment against the clock, real input (R9 R10 R11)', { problems: P, notes: N }));
      // ── Settings on a countdown (0.0.33, from a sister game): mute and Settings are up top-right while the clock runs,
      // and while Settings is open the countdown stands still (its deadline too): kept open longer than the time left,
      // the choice is still there when it closes, and the clock goes on from where it was ──
      if (states.timed) {
        const P2 = [], N2 = [];
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, states.timed, { fast: true });
        try {
          await page.waitForFunction(() => { const t = window.everyRoad.timing(); return t && t.endsIn > 0; }, null, { timeout: 8000 }).catch(() => {});
          const t0 = await page.evaluate(() => window.everyRoad.timing());
          const vis = await page.evaluate(() => ['settingsBtn', 'muteBtn'].map((id) => { const b = document.getElementById(id); if (!b) return `${id} missing`; const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).display === 'none') return `${id} hidden`; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && (t === b || b.contains(t)) ? '' : `${id} covered by ${t ? t.id || t.className : 'nothing'}`; }).filter(Boolean));
          if (!t0) P2.push('no countdown came up on the timed screen');
          else if (vis.length) P2.push(`on a countdown: ${vis.join(', ')} (mute and Settings are on every screen)`);
          else {
            const screen0 = await page.evaluate(() => window.everyRoad.screen());
            await page.locator('#settingsBtn').click(); await sleep(150);
            const p1 = await page.evaluate(() => ({ t: window.everyRoad.timing(), paused: window.everyRoad.clocksPaused() }));
            const holdOpen = Math.max(2500, t0.endsIn + 1200); await sleep(holdOpen);
            const still = await page.evaluate(() => ({ mode: document.getElementById('app').dataset.mode, screen: window.everyRoad.screen() }));
            await page.locator('#setClose').click(); await sleep(250);
            const t2 = await page.evaluate(() => ({ t: window.everyRoad.timing(), paused: window.everyRoad.clocksPaused() }));
            if (!p1.paused || !(p1.t && p1.t.paused)) P2.push('Settings opened on a countdown and its clock did not stop');
            if (still.mode !== 'choice' || still.screen !== screen0) P2.push(`with Settings open for ${holdOpen} ms (the countdown had ${t0.endsIn} ms left) the choice ran out: ${still.mode} on ${still.screen}`);
            if (t2.paused || !t2.t || t2.t.paused) P2.push('the countdown did not go on after Settings closed');
            else if (t2.t.endsIn < t0.endsIn - 1500) P2.push(`after Settings the countdown had ${t2.t.endsIn} ms left (it had ${t0.endsIn}: time ran while it was open)`);
            else N2.push(`a countdown with ${t0.endsIn} ms left stood still through ${holdOpen} ms of Settings and went on with ${t2.t.endsIn} ms left`);
            // and it still runs out on its own after that
            await page.waitForFunction(() => document.getElementById('app').dataset.mode !== 'choice', null, { timeout: t0.endsIn + 6000 }).catch(() => P2.push('after Settings closed the countdown never ran out'));
          }
        } catch (e) { P2.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        results.push(result('Settings on a countdown: up top, and the clock stands still while it is open', { problems: P2, notes: N2 }));
      }
    }

    // R5, R6, R8, S6: Continue, a tap on the art, the first choice, reload.
    // ── Peek and the window moved (0.0.33, from a sister game) ── Peek: held (the eye, a still press on the picture,
    // Space), the window fades and comes back on letting go; a Space press is still Continue; Enter on a top-bar button is
    // that button's. The window (a wide screen with a mouse): its top 18 px are a handle, a drag moves it and is never
    // Continue, Recenter puts it back, a new scene puts it back; a press lower down or on a button is never a grab. ──
    if (run('continue') && config.edition !== 'kids') {
      const P = [], N = [];
      for (const vp of [PHONE, DESKTOP]) {
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: true });
        try {
          await page.locator('#begin').click(); await sleep(500);
          for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
          await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {});
          const op = () => page.evaluate(() => Number(getComputedStyle(document.getElementById('panel')).opacity));
          const pk = () => page.evaluate(() => window.everyRoad.peek());
          const eye = await page.locator('#peekBtn').boundingBox();
          if (!eye) { P.push(`${vp.name}: no Peek button in the top bar`); continue; }
          // the eye, held (a mouse or a finger: the same pointer events)
          await page.mouse.move(eye.x + eye.width / 2, eye.y + eye.height / 2); await page.mouse.down(); await sleep(350);
          const during = { ...(await pk()), op: await op() }; await page.mouse.up(); await sleep(350);
          const after = { ...(await pk()), op: await op() };
          if (!during.on || during.op > 0.05) P.push(`${vp.name}: holding the eye did not fade the window (peek ${during.on}, opacity ${during.op})`);
          if (after.on || after.op < 0.95) P.push(`${vp.name}: letting go of the eye did not bring the window back (peek ${after.on}, opacity ${after.op})`);
          // Space held: Peek, not Continue; a Space press: Continue
          const s0 = await page.evaluate(() => window.everyRoad.screen());
          await page.locator('#panel').focus().catch(() => {}); await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
          await page.keyboard.down(' '); await sleep(450); const sp = await pk(); await page.keyboard.up(' '); await sleep(400);
          const s1 = await page.evaluate(() => window.everyRoad.screen());
          if (!sp.on) P.push(`${vp.name}: Space held did not Peek`);
          if (s1 !== s0) P.push(`${vp.name}: Space held for Peek also moved the story on (${s0} -> ${s1})`);
          if ((await mode(page)) === 'line') { await page.keyboard.press(' '); await sleep(500); const s2 = await page.evaluate(() => window.everyRoad.screen()); const t2 = await page.evaluate(() => !!window.everyRoad.typing()); if (s2 === s1 && !t2) N.push(`${vp.name}: (a Space press stayed on ${s1}: the words were still coming in, or a find)`); }
          // Enter on Settings opens Settings, and does not move the story on
          const s3 = await page.evaluate(() => window.everyRoad.screen());
          await page.locator('#settingsBtn').focus(); await page.keyboard.press('Enter'); await sleep(300);
          const opened = await page.evaluate(() => !document.getElementById('settings').hidden); const s4 = await page.evaluate(() => window.everyRoad.screen());
          if (!opened) P.push(`${vp.name}: Enter on the Settings button did not open Settings`);
          if (s4 !== s3) P.push(`${vp.name}: Enter on the Settings button moved the story on (${s3} -> ${s4})`);
          await page.keyboard.press('Escape'); await sleep(250);
          // a still press on the picture, held: Peek (a finger on a phone; the mouse on a desktop). While a press-and-hold,
          // a game or a ring has the picture, the press is that thing's and never Peek; then on to a screen with none.
          const ptOf = () => page.evaluate(() => { const st = document.getElementById('stage').getBoundingClientRect(); const pn = document.getElementById('panel').getBoundingClientRect(); const ys = [st.top + 120, st.top + st.height * 0.3]; for (const y of ys) for (const x of [st.left + st.width * 0.25, st.left + st.width * 0.5, st.left + 40]) { const e = document.elementFromPoint(x, y); if (e && !e.closest('button, a, .spot, #panel, .tools, #pov, .demopill, .devbar') && y < pn.top - 10) return { x, y }; } return null; });
          const why = (q) => page.evaluate((q) => { const e = document.elementFromPoint(q.x, q.y); const h = window.everyRoad.holding(); return ` (mode ${document.getElementById('app').dataset.mode}, on ${e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') : 'nothing'}${h ? `, a hold on screen${h.pic ? ' (the picture\'s)' : ''}` : ''}${window.everyRoad.full() ? ', a game open' : ''}${document.getElementById('iring') ? ', a ring up' : ''})`; }, q);
          const stillPress = async (q) => {
            if (vp.hasTouch) { const f = await fingerFor(ctx, page); await f.down(q); await sleep(600); const h = await pk(); await f.up(); await sleep(300); return { during: h, after: await pk() }; }
            await page.mouse.move(q.x, q.y); await page.mouse.down(); await sleep(600); const h = await pk(); await page.mouse.up(); await sleep(300); return { during: h, after: await pk() };
          };
          const taken = () => page.evaluate(() => { const h = window.everyRoad.holding(); return h ? (h.pic ? 'pic' : 'hold') : window.everyRoad.full() ? 'game' : document.getElementById('iring') ? 'ring' : ''; });
          let tk = await taken(), wasTaken = '';
          for (let i = 0; i < 10 && tk; i++) {
            if (!wasTaken && tk !== 'pic' && tk !== 'game') { const q = await ptOf(); if (q) { const r = await stillPress(q); wasTaken = tk; if (r.during.on) P.push(`${vp.name}: a still press on the picture was Peek while a ${tk === 'hold' ? 'press-and-hold' : tk} had the screen${await why(q)}`); else N.push(`${vp.name}: with a ${tk === 'hold' ? 'press-and-hold' : tk} on screen a still press on the picture was not Peek`); } }
            const m = await mode(page);
            if (m === 'choice') await page.evaluate(() => { const c = window.everyRoad.listChoices().filter((x) => !x.hidden)[0]; if (c) window.everyRoad.choose(c.id); });
            else if (m === 'line') await tapPanel(page); else break;
            await sleep(400); await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {}); tk = await taken();
          }
          const pt = tk ? null : await ptOf();
          if (tk) N.push(`${vp.name}: every screen tried had a ${tk} on the picture, so a still press for Peek was not tried`);
          if (pt) {
            const r = await stillPress(pt);
            if (!r.during.on) P.push(`${vp.name}: a still ${vp.hasTouch ? 'finger' : 'press'} on the picture did not Peek${await why(pt)}`);
            if (r.after.on) P.push(`${vp.name}: ${vp.hasTouch ? 'lifting the finger off' : 'letting go on'} the picture did not end Peek`);
          }
          if (vp === DESKTOP) {
            const o0 = await page.evaluate(() => window.everyRoad.panelOff());
            if (!o0.desk) P.push('desktop: the wide-screen window is not draggable here (no fine pointer?)');
            else {
              const r = await page.locator('#panel').boundingBox(); const s5 = await page.evaluate(() => window.everyRoad.screen());
              // a press lower down in the window (on its words) and dragged: never a grab
              await page.mouse.move(r.x + 60, r.y + 60); await page.mouse.down(); await page.mouse.move(r.x + 160, r.y + 20, { steps: 6 }); await page.mouse.up(); await sleep(300);
              const o1 = await page.evaluate(() => window.everyRoad.panelOff());
              if (o1.x || o1.y) P.push(`desktop: a press on the window's words, dragged, moved the window (${o1.x}, ${o1.y}): only its top edge is a handle`);
              await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {}); await sleep(300);   // (that press was a tap on the words: Continue)
              // a press with no place (from a script or assistive tech: clientX/Y 0) is never a grab
              await page.evaluate(() => { const p = document.getElementById('panel'); const ev = (n, x, y) => p.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y })); ev('pointerdown', 0, 0); ev('pointermove', 300, 300); ev('pointerup', 300, 300); }); await sleep(200);
              { const z = await page.evaluate(() => window.everyRoad.panelOff()); if (z.x || z.y) P.push(`desktop: a press with no place (0, 0) grabbed the window (${z.x}, ${z.y})`); }
              const sA = await page.evaluate(() => window.everyRoad.screen()); const rH = await page.locator('#panel').boundingBox();
              // the handle: its top edge, dragged up and left
              await page.mouse.move(rH.x + rH.width / 2, rH.y + 6); await page.mouse.down(); await page.mouse.move(rH.x + rH.width / 2 - 200, rH.y - 120, { steps: 10 }); await page.mouse.up(); await sleep(350);
              const o2 = await page.evaluate(() => window.everyRoad.panelOff()); const sB = await page.evaluate(() => window.everyRoad.screen());
              if (!(o2.x < -150 && o2.y < -80)) P.push(`desktop: dragging the window's top edge did not move it (${o2.x}, ${o2.y})`);
              if (sB !== sA) P.push(`desktop: the drag also moved the story on (${sA} -> ${sB})`);
              if (!o2.recenter) P.push('desktop: no Recenter once the window was moved');
              const r2 = await page.locator('#panel').boundingBox();
              if (r2 && Math.abs(r2.x - (rH.x + o2.x)) > 4) P.push(`desktop: the moved window is drawn at x ${Math.round(r2.x)}, not ${Math.round(rH.x + o2.x)} (its centring was lost)`);
              await page.locator('#recenterBtn').click(); await sleep(450);
              const o3 = await page.evaluate(() => window.everyRoad.panelOff()); const r3 = await page.locator('#panel').boundingBox();
              if (o3.x || o3.y || o3.recenter || (r3 && Math.abs(r3.x - rH.x) > 2)) P.push(`desktop: Recenter did not put the window back (${o3.x}, ${o3.y}, x ${r3 && Math.round(r3.x)} vs ${Math.round(rH.x)})`);
              else N.push(`desktop: the window's top edge dragged it (${o2.x}, ${o2.y}) without moving the story on; a press on its words never grabbed it; Recenter put it back`);
              void s5;
            }
          }
          if (vp === PHONE) {   // the narrator's badge (0.0.33): a picture, a mark shown whole, or an initial; never an empty circle
            const people = [...new Set(contents.chapters.map((c) => (c.meta && typeof c.meta.pov === 'string' && c.meta.pov.trim()) || '').filter(Boolean))];
            const bs = await page.evaluate((ws) => ws.map((w) => ({ who: w, ...window.everyRoad.badge(w) })), [...people, 'Quill Nobody']);
            for (const b of bs) if (!b.url && !b.initial) P.push(`the narrator's badge for ${b.who} is an empty circle (no picture, no initial)`);
            const nobody = bs[bs.length - 1]; if (nobody.initial !== 'Q') P.push(`a narrator with no picture got "${nobody.initial}" in the badge, not their initial`);
            if (!P.some((x) => /badge/.test(x))) N.push(`the narrator's badges: ${bs.map((b) => `${b.who} ${b.url ? (b.mark ? 'mark' : 'picture') : `"${b.initial}"`}`).join(', ')}`);
          }
          if (!P.some((x) => x.startsWith(vp.name))) N.push(`${vp.name}: Peek held on the eye${pt ? ', a still press on the picture' : ''} and Space faded the window and brought it back; Space held never moved the story on; Enter on Settings opened Settings`);
        } catch (e) { P.push(`${vp.name}: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      results.push(result('Peek and the window moved', { problems: P, notes: N }));
    }
    for (const vp of run('continue') ? [PHONE, DESKTOP] : []) {
      const P = [], N = [];
      const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: false, motion: 'no-preference' });
      await page.locator('#begin').click(); const tBegin = Date.now(); await sleep(400);
      await page.waitForFunction(settledFn, null, { timeout: 20000 }).catch(() => {});
      const more = await page.evaluate(() => { const m = document.getElementById('more'), p = document.getElementById('panel'); const r = m.getBoundingClientRect(), pr = p.getBoundingClientRect(); return { tag: m.tagName, h: r.height, w: r.width, pw: pr.width - parseFloat(getComputedStyle(p).paddingLeft) - parseFloat(getComputedStyle(p).paddingRight), visible: m.classList.contains('on') }; });
      const minH = vp.isMobile ? 56 : 44;
      if (more.tag !== 'BUTTON' || more.h < minH || (vp.isMobile && more.w < more.pw - 2)) P.push(`Continue is ${more.tag}, ${Math.round(more.h)} px tall and ${Math.round(more.w)} of ${Math.round(more.pw)} px wide (want a button at least ${minH} px tall${vp.isMobile ? ', as wide as the panel' : ''})`);
      else N.push(`Continue: a button ${Math.round(more.h)} px tall, ${Math.round(more.w)} px wide`);
      const text0 = await page.locator('#text').innerText();
      const st = await page.locator('#stage').boundingBox();
      if (st) { await page.mouse.click(st.x + st.width / 2, st.y + Math.min(60, st.height / 3)); await sleep(500); }
      const text1 = await page.locator('#text').innerText();
      if (text1 !== text0) P.push('a tap on the art moved the story on'); else N.push('a tap on the art does not move the story on');
      // the first choice at typewriter pace: wait for each screen to finish, then press Continue
      for (let i = 0; i < 40 && (await mode(page)) !== 'choice'; i++) {
        if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(200); continue; }
        await page.waitForFunction(settledFn, null, { timeout: 20000 }).catch(() => {});
        if ((await mode(page)) === 'line') { await page.locator('#more').click().catch(() => {}); await sleep(120); }
      }
      const firstMs = Date.now() - tBegin;
      if ((await mode(page)) !== 'choice' || firstMs > 30000) P.push(`the first choice came after ${(firstMs / 1000).toFixed(1)} s at typewriter pace (rule: inside 30 s)`); else N.push(`first choice after ${(firstMs / 1000).toFixed(1)} s at typewriter pace`);
      // reload resumes on the same screen
      await page.waitForSelector('.choices.ready', { timeout: 15000 }).catch(() => {});
      const ask = await page.locator('#ask').innerText().catch(() => '');
      await page.reload({ waitUntil: 'load' }); await sleep(400);
      const label = await page.locator('#begin').innerText();
      await page.locator('#begin').click(); await sleep(600); await toMode(page, 'choice', { limit: 6 });
      const ask2 = await page.locator('#ask').innerText().catch(() => '');
      if (!/continue/i.test(label) || ask2 !== ask) P.push(`reload: the title screen said "${label}" and came back to "${ask2}" (was "${ask}")`); else N.push(`reload: "Continue" brings back "${ask}"`);
      results.push(result(`continue, art, first choice, reload (R5 R6 R8 S6) ${vp.name}`, { problems: P, notes: N }));
      allErrors.push(...errors); await ctx.close();
    }

    // S1, S2, S3, W5, W4: a run through the first chapter, Start over, a side trip, slots, the next chapter, the map.
    for (const vp of run('pages') ? [PHONE, DESKTOP] : []) {
      const { ctx, page, errors } = await open(browser, vp, GAME, base, null);
      const runOf = (n) => page.evaluate((k) => localStorage.getItem(k), keysFor(GAME, n).run);
      const lastOf = (n) => page.evaluate((k) => localStorage.getItem(k), keysFor(GAME, n).last);
      // a new player: Chapter 1 to play, the rest locked; nothing to start over
      const fresh = { begin: await page.locator('#begin').innerText(), restart: await page.locator('#restart').isVisible() };
      await page.locator('#chaptersBtn').click(); await sleep(250);
      const st0 = await page.locator('#chapters .chstate').allInnerTexts();
      await page.locator('#listClose').click(); await sleep(150);
      const chOk = /tap to begin/i.test(fresh.begin) && !fresh.restart && st0.join('|') === ['Next', ...Array(st0.length - 1).fill('Locked')].join('|');
      results.push(result(`chapters (W2) ${vp.name}`, { problems: chOk ? [] : [`a new player saw "${fresh.begin}", Start over ${fresh.restart ? 'offered' : 'hidden'}, chapters ${st0.join(' | ')}`], notes: chOk ? [`a new player: ${st0.join(' | ')}; no Start over`] : [] }));
      // Chapter 1 played through
      await page.locator('#begin').click(); await sleep(500);
      const ended = await playToEnd(page);
      const end = { recap: (await page.locator('#recap').innerText().catch(() => '')), map: await page.locator('#mapLink').isVisible(), next: await page.locator('#nextChapter').isVisible() };
      await shot(page, `end-ch1-${vp.name}`);
      // Start over asks; Keep my run keeps it
      await page.reload({ waitUntil: 'load' }); await sleep(300);
      const real = await lastOf(1) || await runOf(1);
      const S1 = [];
      if (await page.locator('#restart').isVisible()) {
        await page.locator('#restart').click(); await sleep(250);
        const offers = await page.locator('#startOver button').allInnerTexts();
        await page.locator('#soKeep').click(); await sleep(200);
        const kept = (await lastOf(1) || await runOf(1)) === real;
        if (!offers.some((t) => /replay a chapter/i.test(t)) || !offers.some((t) => /clear/i.test(t)) || !kept) S1.push(`Start over offered ${offers.join(' | ')}; the run was ${kept ? 'kept' : 'NOT kept'} after Keep my run`);
      } else S1.push('no Start over on the title screen after a finished chapter');
      results.push(result(`start over asks (S1) ${vp.name}`, { problems: ended ? S1 : ['did not reach the end of Chapter 1'], notes: S1.length ? [] : ['it asks, offers a side trip and a clear, and Keep my run keeps the run'] }));
      // a side trip through Chapter 1: nothing of it is stored
      const S2 = [];
      await page.locator('#chaptersBtn').click(); await sleep(250);
      await page.locator('#chapters .chgo[data-ch="ch1"]').click(); await sleep(250);
      const note = await page.locator('#notice').innerText().catch(() => '');
      await page.locator('#noticeGo').click(); await sleep(800);
      const inSide = { side: await page.evaluate(() => window.everyRoad.side()), tag: await page.locator('#sidetag').isVisible() };
      await playToEnd(page, 'last');
      const back = await page.locator('#backRun').isVisible();
      const after = await lastOf(1) || await runOf(1);
      if (!/stays exactly as it is/.test(note) || !inSide.side || !inSide.tag || !back || after !== real) S2.push(`note "${note.slice(0, 60)}"; side ${inSide.side}; tag ${inSide.tag}; Back to your run ${back}; saved run ${after === real ? 'unchanged' : 'CHANGED'}`);
      results.push(result(`side trip (S2) ${vp.name}`, { problems: S2, notes: S2.length ? [] : ['a note first, the side-trip tag while it plays, Back to your run at its end, the saved run unchanged'] }));
      await page.locator('#backRun').click(); await sleep(600);
      // save slots: a second run beside the first, named; clearing it takes a second press (from the title screen)
      const S3 = [];
      try {
        await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
        await page.locator('#slotBtn').click(); await sleep(250);
        const rows = await page.locator('#saves .slotrow').count();
        await page.locator('#saves .slotrow[data-slot="2"] .slotname').fill('Experiment'); await page.locator('#saves .slotrow[data-slot="2"] .slotname').press('Enter'); await sleep(100);
        await page.locator('#saves .slotrow[data-slot="2"] .chgo').first().click(); await sleep(400);
        if ((await mode(page)) === 'gate') { await page.locator('#begin').click(); await sleep(500); }
        const s2 = await page.evaluate(() => window.everyRoad.slot());
        await toMode(page, 'choice', { limit: 20 });
        await page.waitForSelector('.choices.ready', { timeout: 5000 }).catch(() => {});
        await page.evaluate(() => window.everyRoad.choose(window.everyRoad.listChoices()[0].id)); await sleep(300);
        const one = await lastOf(1) || await runOf(1);
        await page.locator('#settingsBtn').click(); await sleep(200); const slotName = await page.locator('#setSlotName').innerText();
        await page.locator('#setClose').click(); await sleep(150);
        await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
        await page.locator('#slotBtn').click(); await sleep(250);
        await page.locator('#saves .slotrow[data-slot="1"] .chgo').first().click(); await sleep(400);
        const back1 = await page.evaluate(() => window.everyRoad.slot());
        const sum1 = await page.locator('#slotSum').innerText();
        await page.locator('#slotBtn').click(); await sleep(250);
        const clear = page.locator('#saves .slotrow[data-slot="2"] .chgo.warn');
        const hasClear = await clear.count();
        if (hasClear) { await clear.click(); await sleep(100); }
        const still = await runOf(2); if (hasClear) { await clear.click(); await sleep(300); }
        const gone = !(await runOf(2));
        if (rows !== 3 || s2 !== 2 || slotName !== 'Experiment' || back1 !== 1 || one !== (await lastOf(1) || await runOf(1)) || !hasClear || !still || !gone) S3.push(`${rows} slots; slot 2 "${slotName}" playing ${s2}; back in slot ${back1} ("${sum1}"); clear took two presses: ${!!(hasClear && still && gone)}`);
      } catch (e) { S3.push(`stopped: ${String(e.message).split('\n')[0]}`); }
      results.push(result(`save slots (S3) ${vp.name}`, { problems: S3, notes: S3.length ? [] : ['three slots; a second run named "Experiment" beside the first; back to the first where it was; clearing takes a second, named press'] }));
      // the next chapter: its narrator card, then its map
      if (contents.chapters.length > 1) {
        if (await page.locator('#listClose').count()) await page.locator('#listClose').click().catch(() => {});
        await page.goto(base + '/', { waitUntil: 'load' }); await sleep(300);
        await page.locator('#begin').click(); await sleep(700);
        if ((await mode(page)) === 'end' && (await page.locator('#nextChapter').isVisible())) { await page.locator('#nextChapter').click(); await sleep(500); }
        const card = povCard(contents.chapters, contents.chapters[1].id, mainOf(config));
        if (card) {
          const shown = await page.locator('#povcard').isVisible(); const name = await page.locator('#povcardName').innerText().catch(() => '');
          const typed = (await page.locator('#text').innerText()).trim();
          await shot(page, `narrator-card-${vp.name}`);
          const want = new RegExp(card.name, 'i');
          results.push(result(`narrator card (W5) ${vp.name}`, { problems: shown && want.test(name) && !typed ? [] : [`card ${shown ? 'shown' : 'NOT shown'}, name "${name}", text typed under it: "${typed.slice(0, 40)}"`], notes: shown ? [`Chapter 2 opens on a card naming ${name}, held until a tap`] : [] }));
          await page.mouse.click(20, 20); await sleep(300);
        }
        await playToEnd(page);
        const href = await page.locator('#mapLink').getAttribute('href');
        await page.goto(`${base}/${href}`); await sleep(600);
        const W4 = [];
        const foot = await page.evaluate(() => { const n = document.getElementById('mapNext'), b = document.getElementById('mapBack'); return { next: n && !n.hidden ? n.innerText : '', back: b ? b.innerText : '', nh: n ? n.getBoundingClientRect().height : 0, bh: b ? b.getBoundingClientRect().height : 0, taken: document.querySelectorAll('.map-opt.taken').length }; });
        if (!foot.back || foot.bh < 44 || foot.taken < 1) W4.push(`at the end of Chapter 2: Back "${foot.back}" ${Math.round(foot.bh)} px; ${foot.taken} picks lit`);
        await page.goto(`${base}/map/?run=local&ch=ch1`); await sleep(500);
        const f1 = await page.evaluate(() => { const n = document.getElementById('mapNext'); return { next: n && !n.hidden ? n.innerText : '', nh: n && !n.hidden ? n.getBoundingClientRect().height : 0 }; });
        if (contents.chapters.length > 2 && !/Continue to Chapter/.test(f1.next)) W4.push('no Continue on an earlier chapter\'s map');
        await shot(page, `map-${vp.name}`);
        // locks: a fresh run in Chapter 1 sees every later chapter locked on the map
        const { ctx: c2, page: p2 } = await open(browser, vp, GAME, base, { save: states[`${contents.chapters[0].id}-first`].save });
        await p2.goto(`${base}/map/?run=local&ch=${contents.chapters[1].id}`); await sleep(500);
        const locked = await p2.locator('.map-locked').innerText().catch(() => ''); const rowsShown = await p2.locator('.map-row, .map-opt').count();
        if (!/Unlocks after Chapter 1/.test(locked) || rowsShown) W4.push(`a run still in Chapter 1 sees Chapter 2's map as "${locked}" with ${rowsShown} rows`);
        await c2.close();
        results.push(result(`choice map (W4) ${vp.name}`, { problems: W4, notes: W4.length ? [] : [`Back to the story ${Math.round(foot.bh)} px; ${foot.taken} picks lit; Chapter 2 locked for a run in Chapter 1`] }));
      }
      allErrors.push(...errors); await ctx.close();
    }

    // Sound: no recording is fetched before the first tap; a scene whose kind has a recorded bed plays it; with sound
    // off, nothing is fetched at all.
    if (run('sound') && data.system.sounds && Object.keys(data.system.sounds.beds || {}).length) {
      const P = [], N = []; const sounds = data.system.sounds;
      const kindOf = (o) => (o.tags && o.tags.fx ? [].concat(o.tags.fx).find((k) => (sounds.kinds || {})[k] && sounds.kinds[k].length) : null);
      let want = null; const g = createGame({ contents, config, enforcePace: false });
      for (let i = 0; i < 400 && !want; i++) { const o = g.observe(); if (o.type === 'line' && kindOf(o)) { want = { kind: kindOf(o), chapter: o.chapter }; break; } const acts = g.actions(); if (!acts.length) break; if (o.type === 'choice') { g.act({ type: 'choose', id: g.listChoices().find((c) => !c.hidden).id }, { by: 'script' }); continue; } g.act({ type: 'advance' }); }
      if (!want || want.chapter !== contents.chapters[0].id) N.push('no scene in Chapter 1 has a recorded bed: only the request rule was checked');
      for (const muted of [false, true]) {
        const ctx = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
        await ctx.addInitScript(({ k, m, f }) => { try { localStorage.setItem(k, JSON.stringify(m)); localStorage.setItem(f, 'true'); } catch (e) {} }, { k: prefs(GAME)('muted'), m: muted, f: prefs(GAME)('test-fast-reading') });
        const page = await ctx.newPage(); const reqs = []; page.on('request', (r) => { if (/\/sound\//.test(r.url())) reqs.push(r.url()); });
        await page.goto(base + '/', { waitUntil: 'load' }); await sleep(800);
        const before = reqs.length;
        await page.locator('#begin').click(); await sleep(4000);
        const st = await page.evaluate(() => window.everyRoad.sound());
        if (!muted) {
          if (before) P.push(`${before} recording(s) fetched before the first tap`);
          if (want && want.chapter === contents.chapters[0].id) {
            const beds = sounds.kinds[want.kind];
            if (st.kind !== want.kind || !beds.every((b) => st.playing.includes(b))) P.push(`the first scene's kind "${want.kind}" should play ${beds.join(', ')}; playing: ${st.playing.join(', ') || 'nothing'} (kind "${st.kind}")`);
            else N.push(`fx:${want.kind} plays the recorded bed${beds.length > 1 ? 's' : ''} ${beds.join(', ')}; nothing fetched before the first tap`);
          }
        } else if (reqs.length) P.push(`with sound off, ${reqs.length} recording(s) were fetched`); else N.push('with sound off, no recording is fetched');
        await ctx.close();
      }
      // Mood layers (A7) and a bed change mid-scene (A8): the first screen that names each, reached by a tap from the
      // screen before it, as a reader would. Every layer the mood names plays at its level (a level-0 layer keeps
      // running, unbroken), and the bed change plays its kind's beds.
      for (const tagName of ['mood', 'bed']) {
        let at = null; const g2 = createGame({ contents, config, enforcePace: false });
        for (let i = 0; i < 600 && !at; i++) {
          const o = g2.observe();
          if (o.type === 'line' && o.tags && typeof o.tags[tagName] === 'string' && !['off', 'back'].includes(o.tags[tagName])) { const sv = saveAt(g2, o); at = { name: o.tags[tagName], save: { ...sv, cursor: { ...sv.cursor, beats: Math.max(0, sv.cursor.beats - 1) } }, text: o.text }; break; }
          const acts = g2.actions(); if (!acts.length) break;
          if (o.type === 'choice') { const c = g2.listChoices().find((x) => !x.hidden) || g2.listChoices()[0]; g2.act({ type: 'choose', id: c.id }); continue; }
          g2.act({ type: 'advance' });
        }
        if (!at) continue;
        const ctx = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
        await seed(ctx, GAME, at.save, { fast: true }); await ctx.addInitScript((k) => { try { localStorage.setItem(k, 'false'); } catch (e) {} }, prefs(GAME)('muted'));
        const page = await ctx.newPage();
        await page.goto(base + '/', { waitUntil: 'load' }); await sleep(600); await page.locator('#begin').click(); await sleep(900);
        if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(400); }
        for (let i = 0; i < 6 && !(await page.locator('#text').innerText()).includes(at.text.slice(0, 24).replace(/[¶◆^@]/g, '')); i++) { await tapPanel(page); await sleep(400); }
        await sleep(4500);   // the fade
        const st = await page.evaluate(() => window.everyRoad.sound());
        if (tagName === 'mood') {
          const m = sounds.moods[at.name]; const lv = m.levels || m; const k = (sounds.kindGain && sounds.kindGain[st.bed || st.kind]) || 1;
          const bad = Object.entries(lv).filter(([n, x]) => !st.playing.includes(n) || Math.abs((st.levels[n] || 0) - Math.max(0, sounds.beds[n].gain * k * x)) > 0.01);
          if (st.mood !== at.name || bad.length) P.push(`mood:${at.name}: mood "${st.mood}"; ${bad.map(([n, x]) => `${n} should run at ${(sounds.beds[n].gain * k * x).toFixed(2)}, is ${st.playing.includes(n) ? (st.levels[n] || 0).toFixed(2) : 'not running'}`).join('; ')}`);
          else N.push(`mood:${at.name}: ${Object.entries(lv).map(([n, x]) => `${n} at ${x}`).join(', ')} (a layer at 0 keeps running), over a ${m.fade || sounds.moodFade || 3} s crossfade`);
        } else {
          const beds = (sounds.kinds || {})[at.name] || [];
          if (st.bed !== at.name || !beds.every((b) => st.playing.includes(b))) P.push(`bed:${at.name}: bed "${st.bed}", playing ${st.playing.join(', ') || 'nothing'}; it should play ${beds.join(', ')}`);
          else N.push(`bed:${at.name} mid-scene plays ${beds.join(', ') || 'its kind'} (bed:back returns to the scene's own)`);
        }
        await ctx.close();
      }
      results.push(result('sound beds (A4 A7 A8)', { problems: P, notes: N }));
    }
    if (run('sound')) {
      // The reader's own sound (A10, A11): nothing before the first tap (no audio context, no file fetched, even on a
      // page that goes into the story by itself); the mute button turns it off in one tap and the device keeps that;
      // the volume is kept too; a scene's stirs wait for sound to be on.
      {
        const P = [], N = []; const sounds = data.system.sounds || {};
        const ctx = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
        await ctx.addInitScript((f) => { try { localStorage.setItem(f, 'true'); } catch (e) {} }, prefs(GAME)('test-fast-reading'));
        const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
        const reqs = []; page.on('request', (r) => { if (/\/sound\//.test(r.url())) reqs.push(r.url()); });
        const snd = () => page.evaluate(() => window.everyRoad.sound());
        try {
          await page.goto(base + '/', { waitUntil: 'load' }); await sleep(900);
          const s0 = await snd();
          if (s0.ctx !== 'none' || s0.unlocked) P.push(`before any tap there is already an audio context (${s0.ctx})`);
          if (reqs.length) P.push(`${reqs.length} sound file(s) fetched before any tap`);
          const mute = page.locator('#muteBtn');
          await page.locator('#begin').click(); await sleep(1500);
          const s1 = await snd();
          if (s1.ctx === 'none' || !s1.unlocked) P.push(`after the first tap there is no audio context (${s1.ctx})`);
          const box = await mute.boundingBox();
          if (!box) P.push('there is no mute button on the story screen');
          else {
            if (box.width < 34 || box.height < 34) P.push(`the mute button is ${Math.round(box.width)}×${Math.round(box.height)} px (36 is the size of the buttons beside it)`);
            if ((await mute.getAttribute('aria-pressed')) !== 'false' || !/Sound is on/.test((await mute.getAttribute('aria-label')) || '')) P.push('the mute button does not say sound is on');
            const kind = s1.bed || s1.kind, listed = ((sounds.stirs || {})[kind] || []).length;
            if (listed && s1.stirs.waiting !== listed) P.push(`"${kind}" lists ${listed} stir(s); ${s1.stirs.waiting} are waiting their turn with sound on`);
            await mute.click(); await sleep(300); const s2 = await snd();
            if (!s2.muted || (await mute.getAttribute('aria-pressed')) !== 'true') P.push('a tap on the mute button did not turn the sound off');
            if (s2.stirs.waiting) P.push(`with sound off, ${s2.stirs.waiting} stir(s) are still waiting to play`);
            await page.locator('#settingsBtn').click(); await sleep(250);
            if ((await page.locator('#setSound button[data-v="off"]').getAttribute('aria-pressed')) !== 'true') P.push('Settings does not show Sound: Off after the mute button was pressed');
            if (!(await page.locator('#setVolume').count())) P.push('Settings has no Volume row');
            else { await page.locator('#setVolume button[data-v="0.4"]').click(); await sleep(150); if (Math.abs((await snd()).volume - 0.4) > 0.01) P.push('Volume: Quiet did not set the level'); }
            await page.locator('#setClose').click(); await sleep(150);
            // a reload: both are kept, and it is still silent
            const before = reqs.length; await page.reload({ waitUntil: 'load' }); await sleep(700);
            if ((await mute.getAttribute('aria-pressed')) !== 'true') P.push('after a reload the mute button no longer shows sound off');
            await page.locator('#begin').click(); await sleep(1500); const s3 = await snd();
            if (!s3.muted) P.push('after a reload the sound is back on: mute did not persist');
            if (Math.abs(s3.volume - 0.4) > 0.01) P.push(`after a reload the volume is ${s3.volume}, not the 0.4 that was set`);
            if (reqs.length > before) P.push(`after a reload with sound off, ${reqs.length - before} sound file(s) were fetched`);
            await page.locator('#settingsBtn').click(); await sleep(200);
            if ((await page.locator('#setVolume button[data-v="0.4"]').getAttribute('aria-pressed')) !== 'true') P.push('after a reload Settings does not show Volume: Quiet');
            await page.locator('#setClose').click(); await sleep(150);
            // on again, in one tap: the scene's sound comes in, and its stirs start waiting
            await mute.click(); await sleep(1200); const s4 = await snd();
            if (s4.muted || (await mute.getAttribute('aria-pressed')) !== 'false') P.push('a second tap on the mute button did not turn the sound back on');
            if (listed && s4.stirs.waiting !== listed) P.push(`with sound back on, ${s4.stirs.waiting} of ${listed} stir(s) are waiting`);
            const first = Math.min(...((sounds.stirs || {})[kind] || []).map((x) => (Number.isFinite(x.first) ? x.first : x.every[0])));
            let heard = false; if (listed && first <= 12) { heard = !!(await page.waitForFunction(() => window.everyRoad.sound().stirs.done > 0, null, { timeout: (first + 4) * 1000 }).catch(() => null)); if (!heard) P.push(`"${kind}": its first stir is due ${first} s in, and none had played ${first + 4} s in`); }
            if (!P.length) N.push(`no audio context and no sound file before the first tap; the mute button (${Math.round(box.width)}×${Math.round(box.height)} px) turned the sound off in one tap, Settings showed it, and a reload kept it and Volume: Quiet (0.4); with sound off nothing was fetched and no stir waited; on again in one tap${listed ? `, ${listed} stir(s) under "${kind}" waiting${heard ? `, the first played within ${first + 4} s` : ''}` : ''}`);
          }
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        // A page that goes into the story by itself (back from the choice map: ?go=story) has had no tap: still no sound.
        const saved = states[`${contents.chapters[0].id}-long`] || states[`${contents.chapters[0].id}-first`];
        if (saved) {
          const ctx2 = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
          await ctx2.addInitScript(({ key, sv, f }) => { try { localStorage.setItem(key, JSON.stringify(sv)); localStorage.setItem(f, 'true'); } catch (e) {} }, { key: keysFor(GAME, 1).run, sv: saved.save, f: prefs(GAME)('test-fast-reading') });
          const pg = await ctx2.newPage(); const rq = []; pg.on('request', (r) => { if (/\/sound\//.test(r.url())) rq.push(r.url()); });
          try {
            await pg.goto(base + '/?go=story', { waitUntil: 'load' }); await sleep(1600);
            const m = await mode(pg); const a = await pg.evaluate(() => window.everyRoad.sound());
            if (m === 'gate') N.push('(?go=story did not go into the story on this build: the no-tap case was not reached)');
            else {
              if (a.ctx !== 'none' || a.unlocked || rq.length) P.push(`a page that went into the story by itself, with no tap, has an audio context (${a.ctx}) or fetched sound (${rq.length} file(s))`);
              await pg.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(900); const b = await pg.evaluate(() => window.everyRoad.sound());
              if (b.ctx === 'none' || !b.unlocked) P.push('after the first tap on a page that went in by itself, the sound did not start');
              else N.push('a page that goes into the story by itself (?go=story) makes no sound and fetches none until the first tap; then its scene\'s sound starts');
            }
          } catch (e) { P.push(`the ?go=story part failed: ${String(e.message || e).split('\n')[0]}`); } finally { await ctx2.close(); }
        }
        results.push(result('the reader\'s sound: first tap, mute, volume (A10 A11)', { problems: P, notes: N }));
      }
      // Weather and light (A9): one road played through, and at every screen that changes the sky the layer shows that
      // state: rain where it rains (and none where it does not), the glow, the morning light. The layer takes no tap and
      // never leaves the stage. Lightning is one soft flash at a time. With motion reduced: no rain, no flash, the tint
      // and the light still there.
      {
        const P = [], N = []; const { SKY } = await import('../engine/core/sky.js');
        const wants = []; { const g = createGame({ contents, config, enforcePace: false }); for (let i = 0; i < 2000; i++) { const o = g.observe(); if (o.type === 'end') { if (!g.actions().length) break; g.act({ type: 'advance' }); continue; } if (o.type === 'line' && o.tags && typeof o.tags.sky === 'string') wants.push(o.tags.sky); if (o.type === 'choice') { const acts = g.actions(); const plays = acts.filter((a) => a.type === 'play'); if (plays.length && !acts.some((a) => a.type === 'choose')) g.act(plays[0], { by: 'script' }); else g.act({ type: 'choose', id: (g.listChoices().find((c) => !c.hidden) || g.listChoices()[0]).id }, { by: 'script' }); continue; } g.act({ type: 'advance' }); } }
        if (!wants.length) N.push('no screen in this story names a sky: nothing over its pictures');
        else for (const motion of ['no-preference', 'reduce']) {
          const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, motion, begin: false });
          try {
            await page.locator('#begin').click(); await sleep(500);
            const seen = []; let last = 'off', flashed = 0, checked = 0;
            for (let guard = 0; guard < 900; guard++) {
              const m = await mode(page);
              if (m === 'end') { if (!(await page.locator('#nextChapter').isVisible().catch(() => false))) break; await page.locator('#nextChapter').click(); await sleep(350); continue; }
              if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(150); continue; }
              const now = (await page.evaluate(() => window.everyRoad.sky())).name;
              if (now !== last) {
                last = now; seen.push(now); const want = SKY[now] || {};
                if (motion === 'reduce' && checked >= 4 && !want.bolts) { /* enough looked at closely with motion reduced */ }
                else {
                  checked++; await sleep(motion === 'reduce' ? 500 : 2600);
                  const st = await page.evaluate(() => window.everyRoad.sky()); const at = await page.evaluate(() => window.everyRoad.screen());
                  const lay = await page.evaluate(() => { const k = document.querySelector('.sky'), stg = document.getElementById('stage') || document.querySelector('.stage'); if (!k || !stg) return null; const a = k.getBoundingClientRect(), b = stg.getBoundingClientRect(); return { inside: a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1, taps: getComputedStyle(k).pointerEvents, kids: [...k.children].every((c) => getComputedStyle(c).pointerEvents === 'none') }; });
                  if (!lay) P.push(`${at}: sky:${now} and there is no weather layer in the stage`);
                  else if (!lay.inside || lay.taps !== 'none' || !lay.kids) P.push(`${at}: the weather layer ${lay.inside ? '' : 'runs outside the picture; '}${lay.taps !== 'none' || !lay.kids ? 'can take a tap' : ''}`);
                  if (motion === 'reduce') {
                    if (st.rain > 0 || st.drops > 0 || st.raining) P.push(`${at}: sky:${now} with motion reduced still draws rain (${st.drops} drops)`);
                    if ((want.tint || [0, 0, 0, 0])[3] > 0 && !(st.tint > 0)) P.push(`${at}: sky:${now} with motion reduced lost its tint (the hour should still show)`);
                    if (want.bolts) { await page.evaluate(() => window.everyRoad.skyFlash()); await sleep(80); if (await page.evaluate(() => { const f = document.querySelector('.sky-flash'); return !!f && (f.classList.contains('go') || Number(getComputedStyle(f).opacity) > 0.01); })) P.push(`${at}: sky:${now} flashed with motion reduced`); }
                  } else {
                    if ((want.rain || 0) > 0 && !(st.rain >= want.rain * 0.6 && st.drops > 0)) P.push(`${at}: sky:${now} should rain at ${want.rain}; after 2.6 s it is at ${st.rain} with ${st.drops} drops`);
                    if (!(want.rain > 0) && st.wants) P.push(`${at}: sky:${now} has no rain, and the layer wants ${st.wants}`);
                    if (!!want.glow !== !!st.glow) P.push(`${at}: sky:${now}: the glow is ${st.glow ? 'on' : 'off'}`);
                    if ((want.dawn || 0) > 0 && !(st.dawn > 0)) P.push(`${at}: sky:${now}: no morning light`);
                    if (Math.abs(((want.tint || [0, 0, 0, 0])[3]) - st.tint) > 0.02) P.push(`${at}: sky:${now}: the tint is ${st.tint}, not ${(want.tint || [0, 0, 0, 0])[3]}`);
                    if (want.bolts && !flashed) {   // lightning: one soft flash on demand; then no more than one more in the next three seconds
                      const f0 = st.flashes; await page.evaluate(() => window.everyRoad.skyFlash()); await sleep(60);
                      const lit = await page.evaluate(() => { const f = document.querySelector('.sky-flash'); return { go: f.classList.contains('go'), peak: Number(getComputedStyle(f).getPropertyValue('--f')) }; });
                      await sleep(3000); const f1 = (await page.evaluate(() => window.everyRoad.sky())).flashes; flashed = 1;
                      if (!lit.go) P.push(`${at}: sky:${now}: lightning made no flash`);
                      else if (!(lit.peak > 0 && lit.peak <= 0.5)) P.push(`${at}: sky:${now}: the flash peaks at ${lit.peak} (a soft flash: 0.5 at most)`);
                      if (f1 - f0 > 2) P.push(`${at}: sky:${now}: ${f1 - f0} flashes in three seconds (one at a time, seconds apart)`);
                    }
                  }
                }
              }
              if (m === 'choice') { await page.evaluate(() => { const c = window.everyRoad.listChoices(); window.everyRoad.choose((c.find((x) => !x.hidden) || c[0]).id); }); await sleep(130); continue; }
              if (await findAll(page)) await sleep(200);
              await page.locator('#panel').click({ position: { x: 40, y: 30 }, timeout: 4000 }).catch(() => {}); await sleep(45);
            }
            const missing = [...new Set(wants)].filter((w) => !seen.includes(w));
            if (missing.length) P.push(`${motion === 'reduce' ? 'motion reduced: ' : ''}the story names ${missing.join(', ')}, and the layer never showed ${missing.length > 1 ? 'them' : 'it'}`);
            else if (motion === 'reduce') N.push(`with motion reduced: no rain and no flash anywhere; the tint and the light still there (${seen.filter((x) => x !== 'off').length} states passed through)`);
            else N.push(`one road played through: ${seen.filter((x) => x !== 'off').join(' → ')}; each on its screen, eased in, inside the picture, taking no tap${flashed ? '; lightning was one soft flash' : ''}`);
          } catch (e) { P.push(`the check itself failed (${motion}): ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
        results.push(result('weather and light (A9)', { problems: P, notes: N }));
      }
    }

    // Carried lines (0.0.30): in a chapter that reads earlier choices, a line whose words come from one has a light mark
    // and a small "from Chapter N" once its words are out; a tap says which choice put it there; a plain line has none.
    if (run('carry') && contents.chapters.some((c) => c.carried && c.carried.length)) {
      const P = [], N = [];
      const c2 = contents.chapters.find((c) => c.carried && c.carried.length); const n2 = contents.chapters.indexOf(c2) + 1;
      for (const vp of [PHONE, DESKTOP]) {
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: true, path: '/' });
        try {
          await page.locator('#begin').click().catch(() => {}); await sleep(700);
          for (let k = 1; k < n2; k++) { await playToEnd(page); await page.locator('#nextChapter').click().catch(() => {}); await sleep(900); }
          for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(300); }
          let found = null, noted = '';
          for (let i = 0; i < 30 && !found; i++) {
            await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {});
            if (!noted) noted = await page.evaluate(() => { const n = document.querySelector('#text .demonote'); return n ? n.textContent.slice(0, 60) : ''; });
            found = await page.evaluate(() => { const c = document.querySelector('#text .para.carried'); if (!c) return null; const b = c.querySelector('.from'); return { text: (c.querySelector('span') || c).textContent.slice(0, 60), from: b ? b.textContent : '', shown: b ? getComputedStyle(b).opacity : '0', plain: document.querySelectorAll('#text .para:not(.carried) .from').length }; });
            if (!found) { if (await page.evaluate(() => document.getElementById('app').dataset.mode) === 'choice') { const c = await page.evaluate(() => window.everyRoad.listChoices().filter((x) => !x.hidden)[0]); if (c) await page.evaluate((id) => window.everyRoad.choose(id), c.id); } else await tapPanel(page); await sleep(400); }
          }
          if (!found) {
            // A line with its own payoff note (demo mode, or a payoff: tag) is marked by that note: no second mark, by design.
            if (noted) { N.push(`${vp.name}: Chapter ${n2}'s carried line has its own payoff note ("${noted}…"), so no second mark`); continue; }
            P.push(`${vp.name}: no carried line was marked in Chapter ${n2}'s first screens`); continue;
          }
          if (!/^from Chapter \d+$/.test(found.from) || Number(found.shown) < 0.9) P.push(`${vp.name}: the carried line "${found.text}" shows "${found.from}" (opacity ${found.shown})`);
          if (found.plain) P.push(`${vp.name}: a plain line has a "from" button`);
          await page.locator('#text .para.carried .from').first().click(); await sleep(300);
          const why = await page.evaluate(() => { const w = document.querySelector('#text .para.carried .from-why'); return w && !w.hidden ? w.textContent : ''; });
          if (!/^Your Chapter \d+/.test(why)) P.push(`${vp.name}: a tap on "from Chapter" says "${why}"`);
          if (!P.length) N.push(`${vp.name}: "${found.text}…" is marked "${found.from}"; a tap says "${why.slice(0, 90)}"`);
          await shot(page, `carried-${vp.name}`);
        } catch (e) { P.push(`${vp.name}: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      results.push(result('carried lines are marked', { problems: P, notes: N }));
    }

    // W7: carry notices. At each of the nine widths, a real tap on a choice that a later chapter reads: the notice
    // comes up, says its line, fits (nothing cut off), covers no words, no button, no narrator's corner, stays on
    // the screen, and goes by itself.
    if (run('carry') && config.features.carryNotices) {
      const P = [], N = [];
      let at = null; const g3 = createGame({ contents, config, enforcePace: false });
      const later = (ch) => { const i = contents.chapters.findIndex((c) => c.id === ch); return contents.chapters.slice(i + 1).flatMap((c) => (c.meta.reads || []).map((r) => (typeof r === 'string' ? { value: r, from: '' } : r))); };
      for (let i = 0; i < 800 && !at; i++) {
        const o = g3.observe(); const acts = g3.actions(); if (!acts.length) break;
        if (o.type === 'choice') {
          const all = g3.listChoices(); const c = all.find((x) => !x.hidden) || all[0];
          if (!o.timed && !o.hold && !o.game) {
            const probe = createGame({ contents, config, enforcePace: false, run: g3.run(), cursor: g3.cursor() });
            const res = probe.act({ type: 'choose', id: c.id }); const ev = res.events.find((e) => e.point);
            const vals = new Set((ev.effects || []).map((e) => e.set || e.add));
            if (later(g3.chapter()).some((r) => r.from === `${g3.chapter()}:${o.point}` || vals.has(r.value))) { at = { save: saveAt(g3, o), id: c.id, ch: g3.chapter(), point: o.point }; break; }
          }
          g3.act(c.hidden ? { type: 'wait' } : { type: 'choose', id: c.id }); continue;
        }
        g3.act({ type: 'advance' });
      }
      if (!at) N.push('no plain choice that a later chapter reads: nothing to show a notice for');
      else {
        const pt = (contents.chapters.find((c) => c.id === at.ch).meta.points || []).find((p) => p.id === at.point) || {};
        const want = typeof pt.notice === 'string' ? pt.notice : (pt.notice && pt.notice[at.id]) || config.carryNotice.line;
        const fits = [];
        for (const w of WIDTHS) {
          const vp = vpFor(w);
          const { ctx, page, errors } = await open(browser, vp, GAME, base, { save: at.save, choice: true }, { fast: true });
          try {
            const b = await page.locator(`#choices .choice[data-id="${at.id}"]`).boundingBox();
            if (vp.hasTouch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
            await sleep(700);
            const r = await page.evaluate(() => {
              const n = document.getElementById('carryNotice'); if (!n || n.hidden) return { shown: false, why: n ? n.dataset.skipped || '' : 'no notice' };
              const nr = n.getBoundingClientRect(); const rect = (el) => (el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null);
              const hit = (a) => a && nr.left < a.right - 1 && nr.right > a.left + 1 && nr.top < a.bottom - 1 && nr.bottom > a.top + 1;
              const over = [['the text panel', rect(document.getElementById('panel'))], ['the Settings button', rect(document.querySelector('.tools'))], ['the narrator\'s corner', rect(document.getElementById('pov'))], ['the dev bar', rect(document.querySelector('.devbar'))], ['the portrait', document.getElementById('portrait').classList.contains('on') ? rect(document.getElementById('portrait')) : null]].filter(([, a]) => hit(a)).map(([k]) => k);
              return { shown: true, text: n.textContent, over, clipped: n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1, off: nr.left < 0 || nr.top < 0 || nr.right > innerWidth || nr.bottom > innerHeight, h: Math.round(nr.height), wpx: Math.round(nr.width) };
            });
            if (!r.shown) P.push(`${w} px: no notice (${r.why || 'not shown'})`);
            else {
              if (r.text !== want) P.push(`${w} px: the notice says "${r.text}", not "${want}"`);
              if (r.over.length) P.push(`${w} px: the notice covers ${r.over.join(', ')}`);
              if (r.clipped || r.off) P.push(`${w} px: the notice is ${r.clipped ? 'cut off' : 'off the screen'}`);
              if (!r.over.length && !r.clipped && !r.off) fits.push(`${w}: ${r.wpx}x${r.h}`);
            }
            if (w === 390) {
              await shot(page, 'carry-notice-phone');
              await sleep(config.carryNotice.seconds * 1000 + 800);
              const still = await page.evaluate(() => { const n = document.getElementById('carryNotice'); return !!(n && !n.hidden); });
              if (still) P.push(`the notice was still up ${config.carryNotice.seconds + 0.8} s later`); else N.push(`it goes by itself after ${config.carryNotice.seconds} s`);
            }
          } catch (e) { P.push(`${w} px: ${String(e.message).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
        if (fits.length) N.unshift(`"${want}" after ${at.ch}:${at.point} → ${at.id}; clear of the words, the buttons and the corners at ${fits.length} of ${WIDTHS.length} widths (${fits.join(', ')} px)`);
      }
      results.push(result('carry notices (W7)', { problems: P, notes: N }));
    }

    // D1 to D5: demo mode, where the story turns it on.
    if (run('demo') && config.features.demo) {
      const P = [], N = [];
      const first = contents.chapters[0].id, last = contents.chapters[contents.chapters.length - 1].id;
      const povCh = contents.chapters.find((c, i) => i > 0 && states[`${c.id}-card`]);
      // Where the notes are: the first choice a later chapter reads, the first small game, the first payoff screen.
      const find = (look) => { const g = createGame({ contents, config, enforcePace: false }); for (let i = 0; i < 4000; i++) { const o = g.observe(); if (o.type !== 'gap') { const hit = look(o, g); if (hit) return hit; } const acts = g.actions(); if (!acts.length) return null; if (o.type === 'choice') { const plays = acts.filter((a) => a.type === 'play'); if (plays.length && !acts.some((a) => a.type === 'choose')) { g.act(plays[0], { by: 'script' }); continue; } const all = g.listChoices(); const c = all.find((x) => !x.hidden) || all[0]; g.act(c.hidden ? { type: 'wait' } : { type: 'choose', id: c.id }, { by: 'script' }); continue; } g.act({ type: 'advance' }); } return null; };
      const carryAt = find((o, g) => o.type === 'choice' && !o.timed && !o.game && carryLine(contents, o.chapter, o.point) ? { save: saveAt(g, o), want: carryLine(contents, o.chapter, o.point), id: (o.choices[0] || {}).id, where: `${o.chapter}:${o.point}` } : null);
      const gameAt = find((o, g) => o.type === 'choice' && o.game && gameLine(o.game.id) ? { save: saveAt(g, o), want: gameLine(o.game.id, (((contents.chapters.find((c) => c.id === o.chapter) || { meta: {} }).meta.points || []).find((p) => p.id === o.point) || {}).verb || '', true), where: `${o.chapter}:${o.point} (${o.game.id})` } : null);
      const payAt = find((o, g) => { if (o.type !== 'line' || typeof o.tags.payoff !== 'string') return null; const v = o.tags.payoff.split(',')[0].trim(); return { save: saveAt(g, o), want: payoffNote(contents, data.recaps, o.chapter, v, g.state().vars), where: `${o.chapter} payoff:${v}` }; });   // the screen's first note
      const pillJobs = [['title screen', null], ['a line', states[`${first}-first`]], ['a choice', states[`${first}-choice-tall`] || states[`${first}-choice-wide`]], ...(povCh ? [[`${povCh.id}, told by someone else`, states[`${povCh.id}-first`]]] : []), ['an end card', states[`${first}-end`]], ['the last end card', states[`${last}-end`]]].filter(([, st]) => st !== undefined);
      // D1: the pill, at nine widths, in each state: there, on the screen, not cut off, covering nothing.
      const jobs = []; for (const [name, st] of pillJobs) for (const w of WIDTHS) jobs.push({ name, st, w });
      let k = 0; let pillOk = 0;
      const pillWorker = async () => {
        while (k < jobs.length) {
          const j = jobs[k++];
          const { ctx, page, errors } = await open(browser, vpFor(j.w), GAME, base, j.st);
          try {
            if (j.st && j.st.end) await sleep(300);
            const r = await page.evaluate(() => { const a = document.getElementById('demoPill'); if (!a || a.hidden || !a.getClientRects().length) return { shown: false }; const b = a.getBoundingClientRect(); return { shown: true, href: a.getAttribute('href'), off: b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight, clipped: a.scrollWidth > a.clientWidth + 1 }; });
            const hits = (await page.evaluate(overlapsOnPage, [])).hits.filter((h) => /demoPill/.test(h.key));
            const what = `${j.name} @ ${j.w}`;
            if (!r.shown) P.push(`${what}: no pill`);
            else if (r.href !== config.demo.make) P.push(`${what}: the pill goes to ${r.href}, not ${config.demo.make}`);
            else if (r.off || r.clipped) P.push(`${what}: the pill is ${r.off ? 'off the screen' : 'cut off'}`);
            else if (hits.length) P.push(`${what}: ${hits.map((h) => `${h.top} over ${h.under}`).join('; ')}`);
            else pillOk++;
            if (j.w === 390 && j.name === 'title screen') { const intro = await page.locator('#demoIntro').innerText().catch(() => ''); if (intro !== config.demo.intro) P.push(`title screen: the intro says "${intro}"`); else N.push(`the title screen says "${intro}"`); }
          } catch (e) { P.push(`${j.name} @ ${j.w}: ${String(e.message).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
      };
      await Promise.all([pillWorker(), pillWorker(), pillWorker()]);
      N.push(`the pill: ${pillOk} of ${jobs.length} screens clear (${pillJobs.map(([n]) => n).join(', ')}; ${WIDTHS.length} widths each)`);
      // D2: a note at a choice, at nine widths: its words, above the question, inside the panel, not cut off, covering
      // nothing; a real tap on its × hides it, keeps its room (no option moves) and does nothing else.
      const noteAt = async (at, kind, tapX) => {
        if (!at) { N.push(`no ${kind} in this story: nothing to show a ${kind} note for`); return; }
        let fine = 0;
        for (const w of WIDTHS) {
          const vp = vpFor(w);
          const { ctx, page, errors } = await open(browser, vp, GAME, base, { save: at.save, choice: true });
          try {
            const r = await page.evaluate(() => {
              const n = document.getElementById('demoNote'); if (!n || n.hidden || !n.getClientRects().length) return { shown: false };
              const b = n.getBoundingClientRect(), ask = document.getElementById('ask').getBoundingClientRect(), pn = document.getElementById('panel').getBoundingClientRect();
              const t = document.getElementById('demoNoteText');
              return { shown: true, text: t.innerText.replace(/\s*\n\s*/g, ' ').trim(), above: b.bottom <= ask.top + 1, inside: b.left >= pn.left - 1 && b.right <= pn.right + 1, clipped: t.scrollWidth > t.clientWidth + 1 };
            });
            const hits = (await page.evaluate(overlapsOnPage, [])).hits.filter((h) => /demoNote|demonote/.test(h.key));
            const what = `${kind} note (${at.where}) @ ${w}`;
            if (!r.shown) { P.push(`${what}: no note`); continue; }
            const wantText = at.want;
            if (!r.text.includes(wantText)) P.push(`${what}: it says "${r.text}", not "${wantText}"`);
            if (!r.above) P.push(`${what}: not above the question`);
            if (!r.inside || r.clipped) P.push(`${what}: ${!r.inside ? 'outside the panel' : 'cut off'}`);
            if (hits.length) P.push(`${what}: ${hits.map((h) => `${h.top} over ${h.under}`).join('; ')}`);
            if (tapX) {
              await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
              const before = await page.evaluate(() => [...document.querySelectorAll('#choices .choice')].map((b) => { const x = b.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)].join(','); }).join(' '));
              const x = await page.locator('#demoNoteX').boundingBox();
              if (vp.hasTouch) await page.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2); else await page.mouse.click(x.x + x.width / 2, x.y + x.height / 2);
              await sleep(400);
              const after = await page.evaluate(() => ({ mode: document.getElementById('app').dataset.mode, gone: (() => { const n = document.getElementById('demoNote'); return !n.getClientRects().length || getComputedStyle(n).visibility === 'hidden'; })(), room: document.getElementById('demoNote').getBoundingClientRect().height, opts: [...document.querySelectorAll('#choices .choice')].map((b) => { const x = b.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.top), Math.round(x.width), Math.round(x.height)].join(','); }).join(' ') }));
              if (!after.gone) P.push(`${what}: its × did not hide it`);
              if (after.mode !== 'choice') P.push(`${what}: a tap on its × moved the story on (${after.mode})`);
              if (after.opts !== before) P.push(`${what}: the options moved when it was hidden (${before} → ${after.opts})`);
              if (after.gone && after.mode === 'choice' && after.opts === before && r.above && r.inside && !hits.length && !r.clipped && r.text.includes(wantText)) fine++;
              if (w === 390) await shot(page, `demo-${kind.replace(/\W+/g, '-')}-phone`);
            } else if (r.above && r.inside && !r.clipped && !hits.length && r.text.includes(wantText)) fine++;
          } catch (e) { P.push(`${kind} note @ ${w}: ${String(e.message).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
        N.push(`the ${kind} note at ${at.where}: "${at.want}"; right at ${fine} of ${WIDTHS.length} widths${tapX ? ', its × (a real tap) hides it and no option moves' : ''}`);
      };
      await noteAt(carryAt, 'carry', true);
      await noteAt(gameAt, 'small game', false);
      // D3: the payoff note, from the first moment of its screen (the words still coming), above its paragraph.
      if (!payAt) N.push('no "# payoff:<value>" screen in this story yet: nothing to show a payoff note for');
      else {
        let fine = 0;
        for (const w of WIDTHS) {
          const { ctx, page, errors } = await open(browser, vpFor(w), GAME, base, { save: payAt.save }, { fast: w !== 390, begin: w !== 390, motion: w === 390 ? 'no-preference' : 'reduce' });
          try {
            if (w === 390) {   // at typewriter pace: looked at the moment its words start (after a narrator's card, if one opens the chapter)
              await page.locator('#begin').click(); await page.waitForFunction(() => document.getElementById('app').dataset.mode === 'line', null, { timeout: 8000 }).catch(() => {}); await sleep(200);
              if (await page.locator('#povcard:not([hidden])').count()) await page.mouse.click(20, 20);
              await sleep(60);
            }
            // A screen may carry more than one payoff (# payoff:first,mare): the note looked at is the one for this value.
            const want = `${payAt.want.kicker} ${payAt.want.text}`;
            const r = await page.evaluate((want) => {
              const all = [...document.querySelectorAll('#text .demonote')].filter((x) => x.getClientRects().length);
              const txt = (x) => x.querySelector('.demonote-lines').innerText.replace(/\s*\n\s*/g, ' ').trim();
              const n = all.find((x) => txt(x).toLowerCase() === want.toLowerCase()) || all[0]; if (!n) return { shown: false, typing: window.everyRoad.typing() };
              const next = n.nextElementSibling; const b = n.getBoundingClientRect(), pn = document.getElementById('panel').getBoundingClientRect();
              return { shown: true, typing: window.everyRoad.typing(), text: txt(n), above: !next || b.bottom <= next.getBoundingClientRect().top + 1, inside: b.left >= pn.left - 1 && b.right <= pn.right + 1 };
            }, want);
            const hits = (await page.evaluate(overlapsOnPage, [])).hits.filter((h) => /demonote/.test(h.key));
            const what = `payoff note (${payAt.where}) @ ${w}`;
            if (!r.shown) P.push(`${what}: no note${r.typing ? ' while the words came' : ''}`);
            else {
              if (r.text.toLowerCase() !== want.toLowerCase()) P.push(`${what}: it says "${r.text}", not "${want}"`);
              if (!r.above || !r.inside) P.push(`${what}: ${!r.above ? 'not above its paragraph' : 'outside the panel'}`);
              if (hits.length) P.push(`${what}: ${hits.map((h) => `${h.top} over ${h.under}`).join('; ')}`);
              if (w === 390) { if (!r.typing) P.push(`${what}: the words had finished before it could be looked at (not a first-moment test)`); else N.push('the payoff note is there while the words are still coming'); await shot(page, 'demo-payoff-phone'); }
              if (r.text.toLowerCase() === want.toLowerCase() && r.above && r.inside && !hits.length) fine++;
            }
          } catch (e) { P.push(`payoff note @ ${w}: ${String(e.message).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
        N.push(`the payoff note at ${payAt.where}: "${payAt.want.kicker}: ${payAt.want.text}"; right at ${fine} of ${WIDTHS.length} widths`);
      }
      // D4: the end cards: Your roads on a chapter whose choices carry; Now make yours on the last only.
      for (const c of contents.chapters) {
        const st = states[`${c.id}-end`]; if (!st) continue;
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, st);
        try {
          await sleep(300);
          const vars = createGame({ contents, config, enforcePace: false, run: st.save.run, cursor: st.save.cursor }).state().vars;
          const want = roadsFor(contents, data.recaps, c.id, vars).filter((r) => r.kind === 'made').length;
          const r = await page.evaluate(() => ({ roads: !document.getElementById('demoRoads').hidden, rows: document.querySelectorAll('#demoRoadsList li.made').length, make: !document.getElementById('demoMake').hidden, href: document.getElementById('demoMakeLink').getAttribute('href') }));
          const isLast = c.id === last;
          if (want && (!r.roads || r.rows !== want)) P.push(`${c.id} end card: Your roads shows ${r.roads ? r.rows : 'nothing'}, it should show ${want} carr${want === 1 ? 'y' : 'ies'}`);
          if (r.make !== isLast) P.push(`${c.id} end card: Now make yours is ${r.make ? 'there' : 'missing'}${isLast ? '' : ' (it belongs on the last chapter\'s only)'}`);
          if (isLast && r.href !== config.demo.make) P.push(`${c.id} end card: Now make yours goes to ${r.href}`);
          if ((!want || (r.roads && r.rows === want)) && r.make === isLast) N.push(`${c.id} end card: ${want ? `Your roads, ${want} carr${want === 1 ? 'y' : 'ies'}` : 'no carries made here'}${isLast ? '; Now make yours' : ''}`);
          if (c.id === first) await shot(page, 'demo-end-phone');
        } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // A reader playing through from the title, tapping the words, on the story's first road: one of each note.
      {
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null);
        try {
          await page.locator('#begin').click(); await sleep(400);
          const met = new Set();
          for (let i = 0; i < 500; i++) {
            if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(200); continue; }
            const m = await mode(page);
            const d = await page.evaluate(() => window.everyRoad.demo());
            if (d && d.note && !d.note.gone) met.add('choice note');
            if (await page.locator('#text .demonote').count()) met.add('payoff note');
            if (m === 'end') { if (!(await page.locator('#demoRoads').isHidden())) met.add('Your roads'); if (!(await page.locator('#demoMake').isHidden())) met.add('Now make yours'); if (await page.locator('#nextChapter').isVisible()) { await page.locator('#nextChapter').click(); await sleep(400); continue; } break; }
            if (m === 'choice') { const all = await page.evaluate(() => window.everyRoad.listChoices().map((c) => ({ id: c.id, hidden: !!c.hidden }))); const c = all.find((x) => !x.hidden) || all[0]; await page.evaluate((x) => window.everyRoad.choose(x), c.id); await sleep(150); continue; }
            if (!(await page.evaluate(settledFn))) { await tapPanel(page); await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {}); }
            await tapPanel(page); await sleep(80);
          }
          const seen = await page.evaluate(() => window.everyRoad.demo().seen);
          const kinds = uniq(seen.map((x) => x.split(':')[0]));
          const wantKinds = [...(carryAt ? ['carry'] : []), ...(gameAt ? ['game'] : []), ...(payAt ? ['payoff'] : [])];   // a story with one chapter has no carry to note
          const missing = wantKinds.filter((x) => !kinds.includes(x));
          if (missing.length) P.push(`a reader playing through never met a ${missing.join(' or ')} note`);
          else N.push(`a reader playing through met ${seen.length} notes (${kinds.join(', ')}) and ${[...met].filter((x) => /Your|Now/.test(x)).join(' and ') || 'no end-card cards'}`);
        } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // D5: the player's setting. Hide in Settings (a real tap): the note on screen goes; after a reload none comes back,
      // and the end cards carry no demo cards. The pill stays.
      if (carryAt) {
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, { save: carryAt.save, choice: true }, { fast: true });
        try {
          const tap = async (sel) => { const b = await page.locator(sel).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await sleep(250); };
          await tap('#settingsBtn'); await tap('#setDemo button[data-v="off"]'); await tap('#setClose');
          const now = await page.evaluate(() => getComputedStyle(document.getElementById('demoNote')).visibility === 'hidden' || document.getElementById('demoNote').hidden);
          await page.evaluate((k) => localStorage.removeItem(k), prefs(GAME)('demo-seen'));
          await page.reload({ waitUntil: 'load' }); await sleep(300);
          for (let i = 0; i < 12 && (await mode(page)) === 'gate'; i++) { await page.locator('#begin').click().catch(() => {}); await sleep(250); }
          await toMode(page, 'choice'); await sleep(400);
          const after = await page.evaluate(() => ({ note: !document.getElementById('demoNote').hidden, pill: !document.getElementById('demoPill').hidden, notes: window.everyRoad.demo().notes }));
          if (!now) P.push('Settings → Demo notes → Hide left the note on screen');
          if (after.note || after.notes) P.push('after a reload the note came back: the setting was not remembered');
          if (!after.pill) P.push('hiding the notes hid the pill too');
          if (now && !after.note && !after.notes && after.pill) N.push('Settings → Demo notes → Hide takes the note off at once and keeps it off after a reload; the pill stays');
        } finally { allErrors.push(...errors); await ctx.close(); }
        const st = states[`${first}-end`];
        if (st) {
          const o2 = await open(browser, PHONE, GAME, base, st, { init: `try { localStorage.setItem(${JSON.stringify(prefs(GAME)('demo-notes'))}, '"off"'); } catch (e) {}` });
          const cards = await o2.page.evaluate(() => !document.getElementById('demoRoads').hidden || !document.getElementById('demoMake').hidden);
          if (cards) P.push('with the notes hidden, an end card still shows the demo cards'); else N.push('with the notes hidden, the end cards show none of the demo cards');
          allErrors.push(...o2.errors); await o2.ctx.close();
        }
      }
      results.push(result('demo mode (D1 to D5)', { problems: P, notes: N }));
    }

    // M4, M5: the newer small games, each played for real.
    if (run('games')) {
      const P = [], N = [];
      const G = states.games || {};
      const kinds = Object.keys(G);
      if (!kinds.length) N.push('none of the newer small games (keep hold, the die, three stones, trace, gather) in this story');
      const SMALL = { name: 'small phone', width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
      const metaOf = (st) => ((contents.chapters.find((c) => c.id === st.chapter) || { meta: {} }).meta.games || {})[st.point] || {};
      const speed = `try { localStorage.setItem(${JSON.stringify(prefs(GAME)('speed'))}, '"fast"'); } catch (e) {}`;
      const enter = async (st, vp, { slow = null, motion = 'no-preference' } = {}) => {
        const o = await open(browser, vp, GAME, base, { save: st.save }, { fast: false, motion, begin: false, init: speed, slow });
        await o.page.locator('#begin').click();
        for (let i = 0; i < 6 && (await o.page.locator('#povcard:not([hidden])').count()); i++) { await o.page.mouse.click(20, 20); await sleep(250); }
        if (vp.hasTouch) o.hand = await fingerFor(o.ctx, o.page);
        else { o.hand = { kind: 'the mouse', real: true, down: async (pt) => { await o.page.mouse.move(pt.x, pt.y); await o.page.mouse.down(); }, move: (pt) => o.page.mouse.move(pt.x, pt.y), up: () => o.page.mouse.up() }; o.hand.tap = async (pt) => { await o.hand.down(pt); await sleep(70); await o.hand.up(); }; }
        return o;
      };
      const centre = async (page, sel) => { const b = await page.locator(sel).first().boundingBox(); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; };
      const ready = (page, ms = 30000) => page.waitForSelector('.choices.ready', { timeout: ms }).then(() => true, () => false);
      // Moved on: off the choice, or on to another question (the next screen may put its own clock up from its first word).
      const gone = (page, ms) => page.evaluate(() => (window.everyRoad.observe() || {}).point).then((pt0) => page.waitForFunction((p0) => { const m = document.getElementById('app').dataset.mode; const o = window.everyRoad.observe() || {}; return (m !== 'choice' && m !== 'busy') || (m === 'choice' && o.type === 'choice' && o.point !== p0); }, pt0, { timeout: ms }).then(() => true, () => false));
      const picks = (page) => page.evaluate(() => window.everyRoad.getState().choices.slice());
      const timingUp = (page) => page.waitForFunction(() => !!window.everyRoad.timing(), null, { timeout: 8000 }).catch(() => {});   // the countdown arms a moment after the button shows
      const vars = (page) => page.evaluate(() => window.everyRoad.getState());
      const tapWords = async (o) => { const b = await o.page.locator('#text').boundingBox(); if (b) await o.hand.tap({ x: b.x + Math.min(40, b.width / 3), y: b.y + Math.min(14, b.height / 3) }); };
      const fit = async (o, at) => { const r = await o.page.evaluate(scanPage, { minToken: 30 }); for (const h of r.hits) P.push(`${at}: ${h.kind} at ${h.selector}${h.detail ? ` ${h.detail}` : ''}`); return r.hits.length; };
      const close = async (o) => { allErrors.push(...o.errors); await o.ctx.close(); };
      const done = [];

      // Keep hold.
      if (G.grip) {
        const st = G.grip, kept = st.all.find((c) => !c.hidden).id, lost = st.all.find((c) => c.hidden).id, slack = st.grip * 1000;
        // (a) down from the first moment, while the words come; a tap of the keyboard on the words changes nothing; held to the end
        for (const vp of [PHONE, DESKTOP]) {
          const o = await enter(st, vp); const at = `keep hold (${st.chapter}:${st.point}) · ${vp.name}`;
          try {
            await o.page.waitForSelector('.choice.grip', { timeout: 20000 });
            const early = await o.page.evaluate(() => window.everyRoad.typing());
            const pt = await centre(o.page, '.choice.grip'); const t0 = Date.now();
            if (vp.hasTouch) await o.hand.down(pt); else await o.page.keyboard.down('Space');
            await sleep(500); await timingUp(o.page); const tm = await o.page.evaluate(() => window.everyRoad.timing()); const h0 = await o.page.evaluate(() => window.everyRoad.holding());
            if (!h0 || !h0.grip || !h0.down) P.push(`${at}: the press was not taken as a grip (${JSON.stringify(h0)})`);
            const ended = await gone(o.page, 60000); const took = Date.now() - t0;
            if (vp.hasTouch) await o.hand.up(); else await o.page.keyboard.up('Space');
            const got = (await picks(o.page)).pop();
            if (!ended) P.push(`${at}: held from the start, and the moment never ended`);
            else if (got !== kept) P.push(`${at}: held from the first moment to the end, and "${got}" was taken, not "${kept}"`);
            else if (tm && Math.abs(took + 500 - (tm.wait + tm.ms)) > 1500) P.push(`${at}: held all the way, it ended after ${(took / 1000).toFixed(1)} s; the reading time and the pull come to ${((tm.wait + tm.ms) / 1000).toFixed(1)} s`);
            else N.push(`${at}: ${vp.hasTouch ? 'a finger' : 'Space'} down ${early ? 'while the words were still coming' : 'as the button showed'}, held ${(took / 1000).toFixed(1)} s to the end of the pull: "${kept}"`);
          } finally { await close(o); }
        }
        // (b) never pressed: a tap on the words restarts nothing; the grip only runs down once the pull begins; then the fallback
        {
          const o = await enter(st, PHONE); const at = `keep hold (${st.chapter}:${st.point}) · phone · never pressed`;
          try {
            await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); await timingUp(o.page); await sleep(150);
            const a = await o.page.evaluate(() => window.everyRoad.timing()); await tapWords(o); await sleep(300); await tapWords(o); await sleep(200);
            const b = await o.page.evaluate(() => window.everyRoad.timing()); const hb = await o.page.evaluate(() => window.everyRoad.holding());
            if (!a || !b || a.startedAt !== b.startedAt) P.push(`${at}: a tap on the words restarted the countdown`);
            if (hb && hb.held < hb.need - 5 && b && b.windowIn > 300) P.push(`${at}: the grip ran down during the reading time, before the pull began (${hb.held} of ${hb.need} ms left with ${b.windowIn} ms of reading still to go)`);
            const t1 = Date.now(); const ended = await gone(o.page, (b ? b.windowIn : 20000) + slack + 6000); const after = Date.now() - t1;
            const got = (await picks(o.page)).pop();
            if (!ended || got !== lost) P.push(`${at}: with no press at all, "${got}" was taken${ended ? '' : ' (the moment never ended)'}; the fallback is "${lost}"`);
            else if (b && Math.abs(after - (b.windowIn + slack)) > 1400) P.push(`${at}: it let go ${(after / 1000).toFixed(1)} s later; the reading time left and the grip's slack come to ${((b.windowIn + slack) / 1000).toFixed(1)} s`);
            else N.push(`${at}: two taps on the words restarted nothing; the grip was full until the pull began, ran out ${(slack / 1000).toFixed(1)} s into it, and "${lost}" was taken`);
          } finally { await close(o); }
        }
        // (c) let go for a moment in the pull, and caught again: still kept
        {
          const o = await enter(st, PHONE); const at = `keep hold (${st.chapter}:${st.point}) · phone · let go and caught again`;
          try {
            await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); const pt = await centre(o.page, '.choice.grip');
            await o.hand.down(pt); await timingUp(o.page);
            const tm = await o.page.evaluate(() => window.everyRoad.timing());
            await sleep(Math.max(0, tm.windowIn) + 500); await o.hand.up(); await sleep(Math.round(slack * 0.4));
            const mid = await o.page.evaluate(() => window.everyRoad.holding());
            await o.hand.down(pt); const ended = await gone(o.page, tm.ms + 8000); await o.hand.up();
            const got = (await picks(o.page)).pop();
            if (!mid || mid.held >= mid.need) P.push(`${at}: letting go in the pull did not run the grip down`);
            if (!ended || got !== kept) P.push(`${at}: let go for ${(slack * 0.4 / 1000).toFixed(1)} s of a ${(slack / 1000).toFixed(1)} s slack and caught it again, and "${got}" was taken, not "${kept}"`);
            else N.push(`${at}: let go for ${(slack * 0.4 / 1000).toFixed(1)} s in the pull (the grip ran down to ${mid ? Math.round((mid.held / mid.need) * 100) : '?'}%), caught again, held to the end: "${kept}"`);
          } finally { await close(o); }
        }
        done.push('keep hold');
      }

      // The die.
      if (G.dice) {
        const st = G.dice, data = metaOf(st), sides = st.game.sides || 6, shows = st.game.faces || sides, per = shows / sides; const faces = [];
        // what the engine itself throws from this saved run: the face the reader must see (a d12 shows one of a roll's two faces)
        const thrown = (() => { try { const g = createGame({ contents, config, enforcePace: false, run: st.save.run, cursor: st.save.cursor }); for (let i = 0; i < 12 && g.observe().type !== 'choice'; i++) g.act({ type: 'advance' }); const a = g.actions().find((x) => x.type === 'play'); const r = g.act(a, { by: 'script' }); const ev = [...((r && r.events) || g.run().events)].reverse().find((e) => e.data && Number.isInteger(e.data.face)); return ev ? (ev.data.shown || ev.data.face) : 0; } catch (e) { return 0; } })();
        for (const vp of [PHONE, DESKTOP]) {
          const o = await enter(st, vp); const at = `the die (${st.chapter}:${st.point}) · ${vp.name}`;
          try {
            if (!(await ready(o.page))) { P.push(`${at}: the die never came up`); continue; }
            const seen = JSON.stringify(await o.page.evaluate(() => window.everyRoad.observe()));
            if ((data.bands || []).some((b) => seen.includes(`"${b.id}"`))) P.push(`${at}: what a person sees before the throw names an outcome (${seen.slice(0, 120)})`);
            const before = (await picks(o.page)).length; const pt = await centre(o.page, '.choice.die');
            if (vp.hasTouch) { await o.hand.down(pt); await sleep(30); await o.hand.move({ x: pt.x + 8, y: pt.y - 26 }); await sleep(30); await o.hand.move({ x: pt.x + 14, y: pt.y - 52 }); await o.hand.up(); }
            else await o.page.keyboard.press('1');
            await sleep(250);
            const mid = await o.page.evaluate(() => ({ mode: document.getElementById('app').dataset.mode, thrown: !!document.querySelector('.choice.die.thrown, .choice.die.landed') }));
            if (!mid.thrown) P.push(`${at}: ${vp.hasTouch ? 'a flick' : 'the 1 key'} did not throw the die`);
            // while it tumbles: throw again, and tap the words. Neither may do anything.
            if (vp.hasTouch) { await o.hand.tap(pt); await tapWords(o); } else { await o.page.keyboard.press('1'); await o.page.keyboard.press('Enter'); }
            await o.page.waitForSelector('.choice.die.landed', { timeout: 6000 }).catch(() => {});
            const shown = Number(await o.page.evaluate(() => (document.querySelector('.die-cube') || { dataset: {} }).dataset.face || 0)), face = Math.ceil(shown / per);
            // the d12: the number carved on the face toward the reader, the five round it, and the words under it
            const d12 = await o.page.evaluate(() => { const c = document.querySelector('.die-cube.d12die'); if (!c) return null; const r = c.querySelector('svg').getBoundingClientRect(); return { front: (c.querySelector('.d12-num') || {}).textContent || '', near: [...c.querySelectorAll('.d12-near')].map((t) => t.textContent), size: Math.round(r.width), label: (document.querySelector('.choice.die .die-label') || {}).textContent || '', hint: (document.querySelector('.choice.die small') || {}).textContent || '' }; }).catch(() => null);
            // A die with six sides is a real cube: the face turned toward the reader is the one that was thrown.
            const cubeNow = await o.page.evaluate(() => { const body = document.querySelector('.die-cube.real .die-3d'); if (!body) return null; const M = new DOMMatrix(getComputedStyle(body).transform); let best = null; for (const f of body.querySelectorAll('.die-face')) { const z = M.multiply(new DOMMatrix(getComputedStyle(f).transform)).m33; if (!best || z > best.z) best = { z, pips: f.querySelectorAll('.pip.on').length }; } return { faces: body.querySelectorAll('.die-face').length, front: best ? best.pips : 0, facing: best ? Math.round(best.z * 100) / 100 : 0, size: Math.round(body.getBoundingClientRect().width) }; }).catch(() => null);
            await shot(o.page, `game-die-${vp.name}`);
            const ended = await gone(o.page, 8000); const all = await picks(o.page); const v = await vars(o.page);
            const total = face + (data.add && Number.isInteger(v[data.add]) ? v[data.add] : 0), want = (bandFor(data.bands, total) || {}).id;
            if (shows === 12) {
              const num = (t) => Number(String(t).replace('.', ''));
              if (!d12) P.push(`${at}: a die that shows twelve faces is not drawn as a d12`);
              else if (num(d12.front) !== shown) P.push(`${at}: the d12 landed on ${shown}; the face toward the reader says "${d12.front}"`);
              else if (!thrown) P.push(`${at}: the check could not throw this run's die itself, so it cannot say the face shown is the face thrown`);
              else if (shown !== thrown) P.push(`${at}: the engine threw ${thrown} from this run; the die shows ${shown}`);
              else if (d12.near.length !== 5 || d12.near.some((n) => num(n) === shown || num(n) === 13 - shown)) P.push(`${at}: the faces round the ${shown} are ${d12.near.join(', ')}: not a real d12`);
              else if (d12.label !== `Rolled ${shown}` || d12.hint !== 'out of 12') P.push(`${at}: the words under the die say "${d12.label}" / "${d12.hint}"; they should say "Rolled ${shown}" / "out of 12"`);
              else if (d12.size < 64) P.push(`${at}: the d12 is ${d12.size} px across: too small to read on a phone`);
              else N.push(`${at}: a d12, ${d12.size} px across, landed on ${shown} (the engine's throw from this run: ${thrown}), neighbours ${d12.near.join(' ')}, "${d12.label}" / "${d12.hint}"; a ${shown} is a ${face} of the story's ${sides}`);
            } else if (sides === 6 && !cubeNow) P.push(`${at}: a six-sided die is not drawn as a cube with faces`);
            else if (cubeNow && (cubeNow.faces !== 6 || cubeNow.front !== face || cubeNow.facing < 0.85)) P.push(`${at}: the die was thrown as a ${face}; the face turned to the reader has ${cubeNow.front} pips (${cubeNow.faces} faces, facing ${cubeNow.facing})`);
            else if (cubeNow && cubeNow.size < 44) P.push(`${at}: the die is ${cubeNow.size} px across: too small to read on a phone`);
            else if (cubeNow) N.push(`${at}: a cube with six pipped faces, ${cubeNow.size} px across; it landed with its ${face} toward the reader`);
            if (!(shown >= 1 && shown <= shows)) P.push(`${at}: the die landed on "${shown}"; it has ${shows} sides`);
            if (all.length !== before + 1) P.push(`${at}: one throw made ${all.length - before} picks (a second press during the tumble counted)`);
            if (!ended) P.push(`${at}: the die landed and the story never moved on`);
            else if (all[all.length - 1] !== want) P.push(`${at}: a ${face} is "${want}" by the story's bands, and "${all[all.length - 1]}" was taken`);
            if (data.flag && v[data.flag] !== face) P.push(`${at}: the story's "${data.flag}" is ${v[data.flag]}; the die showed ${face}`);
            faces.push(shown);
          } finally { await close(o); }
        }
        // the same run throws the same number: the die is the engine's, from the run and the moment
        if (faces.length === 2 && faces[0] !== faces[1]) P.push(`the die (${st.chapter}:${st.point}): the same saved run threw a ${faces[0]} on the phone and a ${faces[1]} on the desktop: a throw must come out the same when a run is played again`);
        else if (faces.length === 2) N.push(`the die (${st.chapter}:${st.point}): thrown by a flick on the phone and by the 1 key on the desktop; a second press and a tap on the words during the tumble did nothing; it landed on ${faces[0]} both times (the same saved run), and the story took the option its bands give that number`);
        done.push('the die');
      }

      // Three stones.
      if (G.runes) {
        const st = G.runes, data = metaOf(st), ids = st.all.map((c) => c.id); const want = ids.find((id) => id !== data.glint) || ids[0];
        for (const vp of [PHONE, DESKTOP]) {
          const o = await enter(st, vp); const at = `three stones (${st.chapter}:${st.point}) · ${vp.name}`;
          try {
            if (!(await ready(o.page))) { P.push(`${at}: the stones never came up`); continue; }
            const pre = await o.page.evaluate(() => ({ n: document.querySelectorAll('.choice.stone').length, glint: [...document.querySelectorAll('.choice.stone.glint')].map((b) => b.dataset.id), faces: [...document.querySelectorAll('.stone-face')].map((f) => f.textContent).join(''), seen: JSON.stringify(window.everyRoad.observe()) }));
            if (pre.n !== 3) P.push(`${at}: ${pre.n} stones on screen, not three`);
            if (pre.glint.join() !== (data.glint || '')) P.push(`${at}: the stone that glints is "${pre.glint.join()}"; the story says "${data.glint || 'none'}"`);
            if (pre.faces || Object.values(data.faces || {}).some((f) => pre.seen.includes(f))) P.push(`${at}: what is under the stones can be seen before one is taken`);
            if (vp.hasTouch) await o.hand.tap(await centre(o.page, `.choice.stone[data-id="${want}"]`)); else await o.page.keyboard.press(String(ids.indexOf(want) + 1));
            await sleep(250);
            const other = ids.find((id) => id !== want); if (vp.hasTouch) await o.hand.tap(await centre(o.page, `.choice.stone[data-id="${other}"]`)); else await o.page.keyboard.press(String(ids.indexOf(other) + 1));   // a second pick during the turn
            await o.page.waitForFunction(() => document.querySelectorAll('.choice.stone.turned').length === 3, null, { timeout: 5000 }).catch(() => {});
            const post = await o.page.evaluate(() => ({ turned: [...document.querySelectorAll('.choice.stone.turned')].map((b) => [b.dataset.id, b.querySelector('.stone-face').textContent]), chosen: [...document.querySelectorAll('.choice.stone.chosen')].map((b) => b.dataset.id) }));
            await shot(o.page, `game-stones-${vp.name}`); await fit(o, `${at}, turned`);
            if (post.turned.length !== 3) P.push(`${at}: ${post.turned.length} of the three stones turned`);
            for (const [id, f] of post.turned) if (f !== (data.faces || {})[id]) P.push(`${at}: under "${id}" the screen shows "${f}"; the story says "${(data.faces || {})[id]}"`);
            if (post.chosen.join() !== want) P.push(`${at}: the stone marked as taken is "${post.chosen.join()}", not "${want}"`);
            const ended = await gone(o.page, 8000); const got = (await picks(o.page)).pop();
            if (!ended || got !== want) P.push(`${at}: "${want}" was taken${ended ? '' : ' and the story never moved on'}; the story has "${got}"`);
            else N.push(`${at}: three face down, "${data.glint}" glinting, nothing to be seen under them; "${want}" taken by ${vp.hasTouch ? 'a tap' : `the ${ids.indexOf(want) + 1} key`}, all three turned (${post.turned.map((x) => x[1]).join(', ')}); a second pick during the turn did nothing`);
          } finally { await close(o); }
        }
        done.push('three stones');
      }

      // A full-screen game opens only on the reader's own press (M5).
      const openFull = async (o, at) => {
        if (!(await ready(o.page))) { P.push(`${at}: its button never came up`); return false; }
        await sleep(900);
        if (await o.page.locator('.fullgame, .layers').count()) { P.push(`${at}: the full-screen game opened by itself, over the words`); return false; }
        if (!(await o.page.locator('.choice.start').count())) { P.push(`${at}: no button to open it`); return false; }
        await o.hand.tap(await centre(o.page, '.choice.start'));
        const up = await o.page.waitForSelector('.fullgame, .layers', { timeout: 4000 }).then(() => true, () => false);
        if (!up) P.push(`${at}: pressing its button did not open it`);
        await sleep(600);
        return up;
      };
      const along = async (o, pts, from, to, steps = 10) => { for (let i = from + 1; i <= to; i++) for (let k = 1; k <= steps; k++) { await o.hand.move({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * (k / steps), y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * (k / steps) }); await sleep(14); } };

      // Trace.
      // A stop on a strand that goes on (a route another route carries on from): the line drawn to it ends nothing, however
      // long the reader waits (they may be going on; a playtest, 2026-11-16, went for twice round and was cut at once). Its label
      // is then a button, and a tap on it stops there.
      const stopAt = async (o, route, at) => {
        await sleep(1600); const here = ((await o.page.evaluate(() => window.everyRoad.full())) || []).find((r) => r.id === route.id);
        if (!here) { P.push(`${at}: the line reached the stop "${route.id}" and the game ended by itself (the reader may have been going on)`); return ''; }
        if (!here.reached) { P.push(`${at}: the line was drawn to the stop "${route.id}" and it does not say so (${Math.round(here.done * 100)}% drawn)`); return ''; }
        const b = await centre(o.page, `.trace-end.stop.reached[data-id="${route.id}"]`); if (!b) { P.push(`${at}: no button to stop at "${route.id}"`); return ''; }
        if (b && o.hand.kind === 'the mouse') await o.page.mouse.click(b.x, b.y); else await o.hand.tap(b);
        return '; a stop on a longer strand: it waited 1.6 s and ended nothing, then a tap on its label stopped there';
      };
      if (G.trace) {
        const st = G.trace, data = metaOf(st), routes = data.routes || [];
        for (const [vp, route] of [[PHONE, routes[routes.length - 1]], [SMALL, routes[0]], [DESKTOP, routes[0]]]) {
          const o = await enter(st, vp); const at = `trace (${st.chapter}:${st.point}) · ${vp.name}`;
          try {
            if (!(await openFull(o, at))) continue;
            await fit(o, at); await shot(o.page, `game-trace-${vp.name}`);
            const box = await o.page.locator('.trace-pad').boundingBox();
            // where the line is on the page (on the pad, or on the picture), once the picture is laid out and it holds still
            let lay = null; for (let k = 0, prev = ''; k < 30; k++) { await sleep(150); lay = ((await o.page.evaluate(() => window.everyRoad.full())) || []).find((r) => r.id === route.id); const now = JSON.stringify(lay && lay.px); if (now === prev && k > 1) break; prev = now; }
            const pts = lay && lay.px && lay.px.length ? lay.px.map(([x, y]) => ({ x, y })) : route.path.map(([x, y]) => ({ x: box.x + (x / 100) * box.width, y: box.y + (y / 100) * box.height }));
            if (data.art && !(lay && lay.behind > 0) && route.path.some((q) => q[2] === 1)) P.push(`${at}: the line goes behind the thing in the picture, and nothing is drawn behind it`);
            const prog = async () => ((await o.page.evaluate(() => window.everyRoad.full())) || []).find((r) => r.id === route.id) || { done: -1 };
            // a drag nowhere near a line draws nothing
            const far = { x: box.x + box.width / 2, y: box.y + 12 };
            if (!data.art && !pts.some((p) => Math.hypot(p.x - far.x, p.y - far.y) < 90)) { await o.hand.down(far); await o.hand.move({ x: far.x + 30, y: far.y + 4 }); await o.hand.up(); if ((await prog()).done > 0) P.push(`${at}: a drag away from every line drew some of "${route.id}"`); }
            const half = Math.max(1, Math.floor((pts.length - 1) / 2));
            await o.hand.down(pts[0]); await along(o, pts, 0, half, data.art ? 16 : 10); await o.hand.up(); await sleep(500);
            const mid = (await prog()).done; await sleep(500); const mid2 = (await prog()).done;
            if (!(mid > 0.15 && mid < 0.98)) P.push(`${at}: dragged half of "${route.id}" and lifted: ${Math.round(mid * 100)}% drawn`);
            if (Math.abs(mid - mid2) > 0.001) P.push(`${at}: the line changed by itself after the finger lifted (${Math.round(mid * 100)}% to ${Math.round(mid2 * 100)}%)`);
            if (!(await o.page.locator('.fullgame.trace').count())) P.push(`${at}: lifting the finger half-way closed the game`);
            // pick it up where its head is now (it may be a little past the point the finger left)
            const cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
            const at2 = mid * cum[cum.length - 1]; let k2 = 1; while (k2 < cum.length - 1 && cum[k2] < at2) k2++;
            const tt = (at2 - cum[k2 - 1]) / ((cum[k2] - cum[k2 - 1]) || 1), head = { x: pts[k2 - 1].x + (pts[k2].x - pts[k2 - 1].x) * tt, y: pts[k2 - 1].y + (pts[k2].y - pts[k2 - 1].y) * tt };
            const rest = [head, ...pts.slice(k2)];
            await o.hand.down(head); await along(o, rest, 0, rest.length - 1, data.art ? 16 : 10); await o.hand.up();
            const stopNote = lay && lay.stop ? await stopAt(o, route, at) : '';
            const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
            if (!ended || got !== route.id) P.push(`${at}: "${route.id}" was drawn to its end in two strokes${ended ? '' : ', and the story never moved on'}; the story has "${got}"`);
            else N.push(`${at}: opened by its button and not before;${data.art ? ` drawn on the picture (${lay ? lay.behind : 0} points behind the thing);` : ' a drag away from the lines drew nothing;'} "${route.id}" drawn half-way with ${o.hand.kind} (${Math.round(mid * 100)}%), lifted (kept), picked up and finished${stopNote}: "${route.id}"`);
          } finally { await close(o); }
        }
        // On a picture, with a mouse, loosely: round the thing in one stroke, not sitting on the strand. Every line.
        if (data.art) for (const vp of [HALF, DESKTOP]) for (const route of routes) {
          const o = await enter(st, vp); const at = `trace (${st.chapter}:${st.point}) · ${vp.name} · the mouse, loosely · "${route.id}"`;
          try {
            if (!(await openFull(o, at))) continue;
            let lay = null; for (let k = 0, prev = ''; k < 30; k++) { await sleep(150); lay = ((await o.page.evaluate(() => window.everyRoad.full())) || []).find((r) => r.id === route.id); const now = JSON.stringify(lay && lay.px); if (now === prev && k > 1) break; prev = now; }
            if (!lay || !lay.px || lay.px.length < 2) { P.push(`${at}: the line is not laid out`); continue; }
            const pts = lay.px; await o.page.mouse.move(pts[0][0], pts[0][1]); await o.page.mouse.down();
            for (let k = 1; k < pts.length; k++) {   // each stretch as an arc that swings up to 34 px off the strand, in a few coarse moves
              const [ax, ay] = pts[k - 1], [bx, by] = pts[k], len = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / len, ny = (bx - ax) / len, side = k % 2 ? 1 : -1, steps = Math.max(3, Math.round(len / 34));
              for (let j = 1; j <= steps; j++) { const t = j / steps, off = Math.sin(Math.PI * t) * Math.min(34, len * 0.3) * side; await o.page.mouse.move(ax + (bx - ax) * t + nx * off, ay + (by - ay) * t + ny * off); await sleep(22); }
            }
            await o.page.mouse.up();
            if (lay.stop) await stopAt(o, route, at);
            const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
            if (!ended || got !== route.id) { const pr = ((await o.page.evaluate(() => window.everyRoad.full())) || []).find((r) => r.id === route.id); P.push(`${at}: one loose stroke round the thing drew ${pr ? Math.round(pr.done * 100) : '?'}% of it${ended ? `; the story has "${got}"` : ''}`); }
            else N.push(`${at}: one loose stroke with the mouse, up to 34 px off the strand, drew it to its end${lay.stop ? ' (a stop: it waited, and a click on its label stopped there)' : routes.some((r) => r.from) ? ' (through the stop on the way, which ended nothing)' : ''}`);
          } finally { await close(o); }
        }
        // the keyboard: Tab to a line's end, Enter
        {
          const o = await enter(st, DESKTOP); const at = `trace (${st.chapter}:${st.point}) · desktop · keyboard`;
          try {
            if (await openFull(o, at)) {
              await o.page.locator(`.trace-end[data-id="${routes[0].id}"]`).focus(); await o.page.keyboard.press('Enter');
              const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
              if (!ended || got !== routes[0].id) P.push(`${at}: Enter on the end of "${routes[0].id}" did not take it (the story has "${got}")`);
              else N.push(`${at}: Enter on a line's end drew it: "${routes[0].id}"`);
            }
          } finally { await close(o); }
        }
        done.push('trace');
      }

      // Gather.
      if (G.gather) {
        const st = G.gather, data = metaOf(st), n = st.game.items || 6, secs = st.game.seconds || 12;
        const play = async (vp, take) => {
          const o = await enter(st, vp); const at = `gather (${st.chapter}:${st.point}) · ${vp.name} · ${take === n ? 'all of them' : `${take} of ${n}, then the clock`}`;
          try {
            if (!(await openFull(o, at))) return;
            await fit(o, at); await shot(o.page, `game-gather-${vp.name}`);
            const t0 = Date.now(); let got = 0;
            const onPic = await o.page.locator('.herd-hit').count();
            if (onPic) {   // the animals on the picture: every one on screen, and a tap counts only on one whose ring is lit
              const vw = vp.width, vh = vp.height;
              const boxes = await o.page.$$eval('.herd-hit', (bs) => bs.map((b) => { const q = b.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; }));
              const off = boxes.filter((q) => q[0] < -2 || q[1] < -2 || q[2] > vw + 2 || q[3] > vh + 2);
              if (off.length) P.push(`${at}: ${off.length} of the ${boxes.length} animals' areas go off the screen at ${vw} px wide`);
              const small = boxes.filter((q) => q[2] - q[0] < 44 || q[3] - q[1] < 44);
              if (small.length) P.push(`${at}: ${small.length} of the animals' areas are smaller than a finger (44 px)`);
              await o.page.waitForFunction(() => (window.everyRoad.full() || {}).started, null, { timeout: 4000 }).catch(() => {});
              const idle = await o.page.$$eval('.herd-hit:not(.ready):not(.in)', (bs) => bs.map((b) => { const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }));
              if (idle.length && take === n) { await o.hand.tap({ x: idle[0][0], y: idle[0][1] }); await sleep(120); const g0 = ((await o.page.evaluate(() => window.everyRoad.full())) || {}).got; if (g0) P.push(`${at}: a tap on an animal whose ring was not lit brought it in`); }
              for (let i = 0; i < 160 && got < take; i++) {
                const r = await o.page.evaluate(() => { const b = document.querySelector('.herd-hit.ready:not(.in)'); if (!b) return null; const q = b.getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; });
                if (r) { await o.hand.tap({ x: r[0], y: r[1] }); await sleep(60); }
                else await sleep(80);
                const f2 = await o.page.evaluate(() => window.everyRoad.full()); if (!f2) break; got = f2.got;
              }
            } else
            for (let i = 0; i < 80 && got < take; i++) {
              const b = await o.page.locator('.gather-item:not(.in)').first().boundingBox().catch(() => null); if (!b) break;
              await o.hand.tap({ x: b.x + b.width / 2, y: b.y + b.height / 2 }); await sleep(90);
              got = ((await o.page.evaluate(() => window.everyRoad.full())) || { got }).got;
            }
            const stt = await o.page.evaluate(() => window.everyRoad.full());
            if (take < n && stt && stt.over) P.push(`${at}: the round ended with things still out and time left`);
            const ended = await gone(o.page, secs * 1000 + 8000); const took = Date.now() - t0; const v = await vars(o.page); const pk = (await picks(o.page)).pop();
            const want = (bandFor(data.bands, got) || {}).id;
            if (got !== take) P.push(`${at}: ${take} were tapped with ${o.hand.kind} and ${got} came in`);
            if (!ended) P.push(`${at}: the round never ended`);
            else if (pk !== want) P.push(`${at}: ${got} in is "${want}" by the story's bands, and "${pk}" was taken`);
            else if (take < n && Math.abs(took - secs * 1000) > 3500) P.push(`${at}: the round ran ${(took / 1000).toFixed(1)} s; the story gives it ${secs} s`);
            else N.push(`${at}: opened by its button;${onPic ? ' on the picture, every animal on screen, an unlit one does not come;' : ''} ${got} tapped with ${o.hand.kind}; ${take === n ? 'it ended when the last one was in' : `it ran to its end (${(took / 1000).toFixed(1)} s of ${secs})`}: "${pk}"`);
            if (data.flag && v[data.flag] !== got) P.push(`${at}: the story's "${data.flag}" is ${v[data.flag]}; ${got} came in`);
          } finally { await close(o); }
        };
        await play(PHONE, n); await play(SMALL, 1); await play(DESKTOP, Math.min(2, n));
        done.push('gather');
      }
      // ── On the picture (engine/ui/scene-games.js): the whistle, the gate, the lift; then the find ──
      const fullState = (o) => o.page.evaluate(() => window.everyRoad.full());
      const ringOn = async (o, at) => { if (!(await o.page.locator('.scenegame .sg-ring').count())) P.push(`${at}: no amber ring on the thing`); const ask = await o.page.locator('.scenegame .sg-ask').textContent().catch(() => ''); if (!ask || ask.length < 8) P.push(`${at}: no ask line naming the action`); };
      const ghostAfter = async (o, at) => { const seen = await o.page.waitForFunction(() => { const g = document.querySelector('.scenegame .sg-ghost'); return g && !g.hidden; }, null, { timeout: 5200 }).then(() => true, () => false); if (!seen) P.push(`${at}: no ghost hand after about 3 s with nothing done`); return seen; };
      if (G.whistle) {
        const st = G.whistle, call = st.all.find((c) => !c.hidden).id, late = st.all.find((c) => c.hidden).id, weak = metaOf(st).weak;
        // a finger: up the line to the top, in one go; the picture answers half way and at the top
        for (const vp of [PHONE, SMALL]) {
          const o = await enter(st, vp); const at = `whistle (${st.chapter}:${st.point}) · ${vp.name}`;
          try {
            if (!(await openFull(o, at))) continue;
            await ringOn(o, at); await shot(o.page, `game-whistle-${vp.name}`);
            const x = vp.width / 2, y0 = vp.height * 0.8; const frames = [];
            await o.hand.down({ x, y: y0 });
            for (let j = 1; j <= 12; j++) { await o.hand.move({ x, y: y0 - j * vp.height * 0.05 }); await sleep(45); frames.push((await fullState(o)).frame); }
            await o.hand.up();
            const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
            if (!(frames.includes(1) && frames.includes(2))) P.push(`${at}: the picture did not answer the whistle (frames seen: ${[...new Set(frames)].join(', ')})`);
            if (!ended || got !== call) P.push(`${at}: a whistle dragged to the top and let go took "${got}", not "${call}"`);
            else N.push(`${at}: an amber ring and an ask line; dragged up in one go: the ears at half way, the head at the top, let go: "${call}"`);
          } finally { await close(o); }
        }
        // Pressed on the button and dragged up, in one go: the press that opens the picture is the whistle (a playtest, 2026-11-16).
        for (const vp of [PHONE, HALF]) {
          const o = await enter(st, vp); const at = `whistle (${st.chapter}:${st.point}) · ${vp.name} · pressed on its button and dragged`;
          try {
            await o.page.waitForFunction(() => document.getElementById('app').dataset.mode === 'choice' && !window.everyRoad.typing(), null, { timeout: 30000 }).catch(() => {}); await ready(o.page);
            const c = await centre(o.page, '#choices .choice.start'); if (!c) { P.push(`${at}: no button to press`); continue; }
            await o.hand.down(c); await sleep(120);
            if (!(await o.page.locator('.scenegame.whistle').count())) { P.push(`${at}: pressing the button did not open the picture`); await o.hand.up(); continue; }
            for (let j = 1; j <= 12; j++) { await o.hand.move({ x: c.x, y: c.y - j * 34 }); await sleep(45); }
            await o.hand.up();
            const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
            if (!ended || got !== call) P.push(`${at}: one press on the button, dragged up and let go, took "${got}", not "${call}"`);
            else N.push(`${at}: one press on "${st.game.start || 'Whistle'}", dragged up and let go: "${call}" (no second press)`);
          } finally { await close(o); }
        }
        // A tap on the button only opens the picture, and a tap away from the ring spends nothing.
        {
          const o = await enter(st, PHONE); const at = `whistle (${st.chapter}:${st.point}) · phone · taps that are not a whistle`;
          try {
            if (await openFull(o, at)) {
              await sleep(500); const s0 = await fullState(o); const n0 = (await picks(o.page)).length;
              await o.hand.tap({ x: PHONE.width / 2, y: PHONE.height * 0.3 }); await sleep(700);
              const s1 = await fullState(o); const n1 = (await picks(o.page)).length;
              if (!s0 || !s1 || s1.over || n1 !== n0) P.push(`${at}: the tap that opened the picture, or a tap away from the ring, was taken as a whistle`);
              else N.push(`${at}: the tap that opened the picture and a tap away from the ring spent nothing; the game stayed open`);
            }
          } finally { await close(o); }
        }
        // too low: felt, and tried again; a tap: the short whistle; the Up arrow; never touched: the wind takes it
        {
          const o = await enter(st, PHONE); const at = `whistle (${st.chapter}:${st.point}) · phone · too low, then a tap`;
          try {
            if (await openFull(o, at)) {
              const x = PHONE.width / 2, y0 = PHONE.height * 0.8;
              await o.hand.down({ x, y: y0 }); for (let j = 1; j <= 4; j++) { await o.hand.move({ x, y: y0 - j * 30 }); await sleep(40); } await o.hand.up(); await sleep(300);
              const s1 = await fullState(o); const still = await o.page.locator('.scenegame.whistle').count();
              if (!still || !s1 || s1.tries < 1) P.push(`${at}: a whistle let go low did not count as a try, or ended the game`);
              await o.hand.tap({ x, y: y0 }); const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
              const want = weak || call;
              if (!ended || got !== want) P.push(`${at}: a tap took "${got}"; the short whistle is "${want}"`);
              else N.push(`${at}: let go low: felt, the wind took it, the game stayed open; then a tap: the short whistle, "${want}"`);
            }
          } finally { await close(o); }
        }
        {
          const o = await enter(st, DESKTOP); const at = `whistle (${st.chapter}:${st.point}) · desktop · the Up arrow`;
          try {
            if (await openFull(o, at)) {
              await o.page.keyboard.down('ArrowUp'); await sleep(1250); await o.page.keyboard.up('ArrowUp');
              const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
              if (!ended || got !== call) P.push(`${at}: the Up arrow held to the top took "${got}", not "${call}"`); else N.push(`${at}: the Up arrow held 1.25 s: "${call}"`);
            }
          } finally { await close(o); }
        }
        {
          const o = await enter(st, PHONE); const at = `whistle (${st.chapter}:${st.point}) · phone · never touched`;
          try {
            if (await openFull(o, at)) {
              await ghostAfter(o, at); const t0 = Date.now(); const ended = await gone(o.page, st.timed * 1000 + 8000); const got = (await picks(o.page)).pop();
              if (!ended || got !== late) P.push(`${at}: with nothing done, "${got}" was taken; the wind takes it: "${late}"`);
              else N.push(`${at}: a ghost hand showed the gesture; after ${((Date.now() - t0) / 1000).toFixed(1)} s more the time ran out: "${late}"`);
            }
          } finally { await close(o); }
        }
        done.push('whistle');
      }
      if (G.tug) {
        const st = G.tug, held = st.all.find((c) => !c.hidden).id, lost = st.all.find((c) => c.hidden).id;
        // The gesture is a push, held (a playtest, 2026-11-16): press on the gate, push toward the post once, and keep the
        // finger there. Nothing is dragged back and forth.
        for (const vp of [PHONE, DESKTOP]) {
          const o = await enter(st, vp); const at = `the gate (${st.chapter}:${st.point}) · ${vp.name} · pushed to the post and held`;
          try {
            if (!(await openFull(o, at))) continue;
            await ringOn(o, at); await shot(o.page, `game-tug-${vp.name}`);
            const post = (await centre(o.page, '.tug .sg-ring')) || { x: vp.width / 2, y: vp.height * 0.6 };
            const x0 = Math.min(vp.width - 14, post.x + 118), y = post.y + 8; let maxGap = 0, flashed = false, shook = false, bar = false, lean = 0, shoved = 0;
            await o.hand.down({ x: x0, y }); await sleep(120);
            for (let k = 1; k <= 9; k++) { await o.hand.move({ x: x0 - k * 10, y }); await sleep(25); }   // one push of 90 px toward the post; after it the finger does not move
            for (let i = 0; i < 260; i++) {
              await sleep(40); const f2 = await fullState(o); if (!f2 || f2.over) break; maxGap = Math.max(maxGap, f2.gap); lean = Math.max(lean, f2.lean || 0); shoved = Math.max(shoved, f2.shove || 0);
              if (i === 40) await shot(o.page, `game-tug-${vp.name}-held`);
              if (!bar) bar = await o.page.evaluate(() => { const b = document.querySelector('.tug-push'); return !!b && !b.hidden && b.getBoundingClientRect().width > 20; });
              if (!flashed) flashed = await o.page.evaluate(() => { const f = document.querySelector('.sg-flash'); return !!f && f.classList.contains('on'); });
              if (!shook) shook = await o.page.evaluate(() => !!document.querySelector('.scenegame.sg-shake'));
            }
            await o.hand.up();
            const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
            if (!ended || got !== held) P.push(`${at}: pushed 90 px toward the post and held there through the storm, and "${got}" was taken, not "${held}" (the gate opened to ${Math.round(maxGap * 100)}%)`);
            else if (!flashed || !shook) P.push(`${at}: the thunder did not read with the sound off (flash ${flashed}, shake ${shook})`);
            else if (!bar) P.push(`${at}: the push was not drawn (no track from the finger toward the post)`);
            else if (!(shoved > 0.2)) P.push(`${at}: no gust shoved back (the most: ${shoved})`);
            else N.push(`${at}: one push of 90 px toward the post, then the finger held still: leaning ${Math.round(lean * 100)}% at most; the gusts shoved back (${Math.round(shoved * 100)}% of a full lean at the worst) and opened the gate to ${Math.round(maxGap * 100)}% at most; the thunder flashed and shook (it reads with the sound off); held: "${held}"`);
          } finally { await close(o); }
        }
        { // a hand on it and no push: a brace alone does not hold through the thunder
          const o = await enter(st, PHONE); const at = `the gate (${st.chapter}:${st.point}) · phone · pressed, not pushed`;
          try {
            if (await openFull(o, at)) {
              const post = (await centre(o.page, '.tug .sg-ring')) || { x: PHONE.width / 2, y: PHONE.height * 0.6 };
              await o.hand.down({ x: Math.min(PHONE.width - 14, post.x + 110), y: post.y }); const ended = await gone(o.page, st.timed * 1000 + 9000); await o.hand.up(); const got = (await picks(o.page)).pop();
              if (!ended || got !== lost) P.push(`${at}: a press with no push held the gate ("${got}"): leaning in would be for nothing`);
              else N.push(`${at}: a press alone braced it and lost it to the thunder: "${lost}"`);
            }
          } finally { await close(o); }
        }
        { // the keyboard: Space held leans in
          const o = await enter(st, DESKTOP); const at = `the gate (${st.chapter}:${st.point}) · desktop · Space held`;
          try {
            if (await openFull(o, at)) { await sleep(600); await o.page.keyboard.down(' '); const ended = await gone(o.page, st.timed * 1000 + 9000); await o.page.keyboard.up(' '); const got = (await picks(o.page)).pop(); if (!ended || got !== held) P.push(`${at}: Space held through the storm took "${got}", not "${held}"`); else N.push(`${at}: Space held leaned in and held it: "${held}"`); }
          } finally { await close(o); }
        }
        {
          const o = await enter(st, PHONE); const at = `the gate (${st.chapter}:${st.point}) · phone · never touched`;
          try {
            if (await openFull(o, at)) {
              const t0 = Date.now(); let gap1 = 0; for (let i = 0; i < 30; i++) { await sleep(100); const f2 = await fullState(o); if (!f2) break; gap1 = Math.max(gap1, f2.gap); }
              const ended = await gone(o.page, st.timed * 1000 + 8000); const got = (await picks(o.page)).pop();
              if (!(gap1 > 0.2)) P.push(`${at}: the gusts did not swing the gate open in the picture (gap ${gap1})`);
              if (!ended || got !== lost) P.push(`${at}: with no hand on it, "${got}" was taken; the latch snaps: "${lost}"`);
              else N.push(`${at}: the gate swung open in the gusts (${Math.round(gap1 * 100)}% in 3 s), the latch snapped after ${((Date.now() - t0) / 1000).toFixed(1)} s: "${lost}"`);
            }
          } finally { await close(o); }
        }
        done.push('the gate');
      }
      if (G.lift) {
        const st = G.lift, up = st.all.find((c) => !c.hidden).id, drop = st.all.find((c) => c.hidden).id;
        // where things are on the page: the ring on the thing (where the hand takes hold) and its foot (the line's foot)
        const liftGeo = (o) => o.page.evaluate(() => { const q = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, top: b.top, bottom: b.bottom, left: b.left, right: b.right }; }; const t = q('.lift-target'); return { ring: q('.lift-ring'), foot: t ? { x: t.x, y: t.bottom } : null, target: t, label: (document.querySelector('.lift-target-label') || {}).textContent || '', vw: innerWidth, vh: innerHeight }; });
        const outcome = (o) => o.page.waitForFunction((p0) => { const ob = window.everyRoad.observe() || {}; return !(ob.type === 'choice' && ob.point === p0); }, st.point, { timeout: 14000 }).then(() => true, () => false);
        {
          // a finger takes hold of it and swings it up to the line: part way, held still, let go, taken up again, to the line
          const o = await enter(st, PHONE); const at = `lift (${st.chapter}:${st.point}) · phone · swung up to the line`;
          try {
            if (await openFull(o, at)) {
              await ringOn(o, at); await sleep(700); await shot(o.page, `game-lift-phone`);
              const g0 = await liftGeo(o);
              if (!g0.target || !g0.ring || !g0.foot) P.push(`${at}: no line to stand it on, or no ring on the thing`);
              else {
                if (!g0.label) P.push(`${at}: the line where it has to stand has no words on it`);
                if (g0.target.top < 0 || g0.target.bottom > g0.vh || g0.target.left < 0 || g0.target.right > g0.vw) P.push(`${at}: the line where it has to stand runs off the screen (${Math.round(g0.target.left)}, ${Math.round(g0.target.top)} to ${Math.round(g0.target.right)}, ${Math.round(g0.target.bottom)})`);
                const swing = async (toFrac, steps) => { const g = await liftGeo(o); if (!g.ring) return []; const r = Math.hypot(g.ring.x - g.foot.x, g.ring.y - g.foot.y), a0 = Math.atan2(g.ring.x - g.foot.x, g.foot.y - g.ring.y); const seen = []; await o.hand.down(g.ring); for (let k = 1; k <= steps; k++) { const a = a0 * (1 - toFrac * (k / steps)); await o.hand.move({ x: g.foot.x + Math.sin(a) * r, y: g.foot.y - Math.cos(a) * r }); await sleep(50); const f2 = await fullState(o); if (f2) seen.push(f2.lift); } return seen; };
                const s1 = await swing(0.5, 14); await sleep(500); const a = (await fullState(o)) || {}; await sleep(600); const b = (await fullState(o)) || {};   // held still part way
                await shot(o.page, `game-lift-phone-part`);
                await o.hand.up(); await sleep(700); const c = (await fullState(o)) || {};   // let go
                const s2 = await swing(1, 18); await sleep(700); const top = (await fullState(o)) || {}; await o.hand.up();
                const jumps = [...s1, ...s2].map((v, k, arr) => (k ? v - arr[k - 1] : 0)); const worst = Math.max(...jumps), back = Math.min(...jumps);
                const ended = await outcome(o); const got = (await picks(o.page)).pop();
                if (!(a.lift > 0.2)) P.push(`${at}: swung half-way up, it rose to ${Math.round((a.lift || 0) * 100)}%`);
                if (Math.abs((b.lift || 0) - (a.lift || 0)) > 0.02) P.push(`${at}: held still part way up, it moved by itself (${Math.round(a.lift * 100)}% to ${Math.round(b.lift * 100)}%)`);
                if (!((b.lift || 0) - (c.lift || 0) > 0.02 && (b.lift || 0) - (c.lift || 0) < 0.2)) P.push(`${at}: let go for 0.7 s, it went from ${Math.round((b.lift || 0) * 100)}% to ${Math.round((c.lift || 0) * 100)}% (it should sink back, slowly)`);
                if (worst > 0.09 || back < -0.03) P.push(`${at}: it did not move smoothly under a steady hand (the biggest step in 50 ms was ${Math.round(worst * 100)} points; back by ${Math.round(-back * 100)})`);
                if (!top.seated && ended && got !== up) P.push(`${at}: swung up to the line, it did not stand`);
                if (!ended || got !== up) P.push(`${at}: taken hold of and swung up to the line, "${got}" was taken, not "${up}"`);
                else N.push(`${at}: a line with "${g0.label}" on it, all on screen; swung half-way (${Math.round(a.lift * 100)}%), held still (it stayed), let go 0.7 s (it sank ${Math.round(((b.lift || 0) - (c.lift || 0)) * 100)} points), taken up again and swung to the line: it stood and dropped into its hole (never more than ${Math.round(worst * 100)} points in 50 ms): "${up}"`);
              }
            }
          } finally { await close(o); }
        }
        { // a mouse, in a half-width window, dragged straight up, away from the thing: stroke, let go, reach down, another
          const o = await enter(st, HALF); const at = `lift (${st.chapter}:${st.point}) · half-width · the mouse, dragged straight up`;
          try {
            if (await openFull(o, at)) {
              await sleep(1300); const t0 = Date.now(); let strokes = 0; const x = HALF.width * 0.82;
              for (let r = 0; r < 7 && (await fullState(o)) && !((await fullState(o)) || {}).seated; r++) {
                await o.page.mouse.move(x, HALF.height * 0.82); await o.page.mouse.down(); strokes++;
                for (let j = 1; j <= 13; j++) { await o.page.mouse.move(x + (j % 3) - 1, HALF.height * 0.82 - j * 22); await sleep(65); }
                await sleep(250); await o.page.mouse.up(); await sleep(350);
              }
              const ended = await outcome(o); const got = (await picks(o.page)).pop(); const took = (Date.now() - t0) / 1000;
              if (!ended || got !== up) P.push(`${at}: ${strokes} strokes of the mouse, each about 290 px, and "${got}" was taken, not "${up}"`);
              else if (strokes > 3) P.push(`${at}: it took ${strokes} strokes of the mouse (${took.toFixed(1)} s): too heavy for a first try (3 or fewer is the rule)`);
              else N.push(`${at}: up in ${strokes} stroke${strokes === 1 ? '' : 's'} of the mouse, ${took.toFixed(1)} s of its ${st.timed} s`);
            }
          } finally { await close(o); }
        }
        {
          const o = await enter(st, DESKTOP); const at = `lift (${st.chapter}:${st.point}) · desktop · Space held`;
          try {
            if (await openFull(o, at)) { await sleep(1300); await o.page.keyboard.down(' '); const ended = await outcome(o); await o.page.keyboard.up(' '); const got = (await picks(o.page)).pop(); if (!ended || got !== up) P.push(`${at}: Space held lifted it to "${got}", not "${up}"`); else N.push(`${at}: Space held: it rose steadily, stood and dropped in: "${up}"`); }
          } finally { await close(o); }
        }
        {
          const o = await enter(st, PHONE); const at = `lift (${st.chapter}:${st.point}) · phone · never touched`;
          try {
            if (await openFull(o, at)) {
              let fell = false, said = ''; const t0 = Date.now();
              // First the hand shows the swing once, under one plain line; the clock stands still until it has (a playtest, 2026-11-16).
              let showed = 0, intro = '', early = false, handSeen = false, startedAt = 0, shotDone = false;
              for (let i = 0; i < 400 && Date.now() - t0 < st.timed * 1000 + 12000; i++) {
                await sleep(120); const f2 = await fullState(o); if (!f2) break;
                if (f2.showing) { showed = Date.now() - t0; if (f2.shown) { intro = intro || f2.says || ''; handSeen = handSeen || await o.page.evaluate(() => { const h = document.querySelector('.scenegame .sg-ghost.showing'); return !!h && !h.hidden && h.getBoundingClientRect().width > 0; }); if (handSeen && !shotDone && showed > 900) { shotDone = true; await shot(o.page, 'game-lift-phone-showing'); } } if ((f2.clock || {}).started) early = true; }
                else if (!startedAt && (f2.clock || {}).started) startedAt = Date.now() - t0;
                if (f2.fell && !fell) { fell = true; said = await o.page.locator('.scenegame .sg-ask').textContent().catch(() => ''); await shot(o.page, 'game-lift-phone-fell'); }
              }
              const ended = await gone(o.page, 6000); const got = (await picks(o.page)).pop();
              const wantIntro = metaOf(st).intro || '';
              if (!handSeen || !intro) P.push(`${at}: no hand showed the swing before the clock (hand ${handSeen}, words "${intro}")`);
              else if (wantIntro && intro.trim() !== wantIntro) P.push(`${at}: while the hand showed the swing the words said "${intro.trim()}"; the story's line is "${wantIntro}"`);
              else if (early) P.push(`${at}: the clock started while the hand was still showing the swing`);
              else N.push(`${at}: first "${intro.trim()}" and a hand that swings along the arc once (${(showed / 1000).toFixed(1)} s); the clock stood still until it had${startedAt ? `, and moved ${(startedAt / 1000).toFixed(1)} s after the game opened` : ''}`);
              if (!ended || got !== drop) P.push(`${at}: with nothing done, "${got}" was taken; it drops: "${drop}"`);
              else if (!fell || !said) P.push(`${at}: the time ran out and nothing on the picture said so (fell ${fell}, words "${said}")`);
              else N.push(`${at}: left alone, the time ran out: it fell back and the words said "${said.trim()}": "${drop}"`);
            }
          } finally { await close(o); }
        }
        done.push('lift');
      }
      if (G.find) {
        const st = G.find;
        // Every glint on its thing and in reach, in a half-width window too (a playtest, 2026-11-16: the third sign could not be seen).
        for (const vp of [HALF, { name: 'half-width, short', width: 800, height: 620, deviceScaleFactor: 1 }, { name: 'small phone', width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, DESKTOP]) {
          const o = await enter(st, vp); const at = `find (${st.chapter}) · ${vp.name} (${vp.width}×${vp.height})`;
          try {
            await o.page.waitForFunction(() => { const l = document.getElementById('findline'); return l && !l.hidden; }, null, { timeout: 30000 }).catch(() => {}); await sleep(500);
            const sp = await o.page.evaluate(() => { const pr = document.getElementById('panel').getBoundingClientRect(); const tl = (document.querySelector('.tools') || document.body).getBoundingClientRect(); return { ...window.everyRoad.spots(), where: [...document.querySelectorAll('.spot.need')].map((b) => { const r = b.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; return { id: b.dataset.spot, out: cx < 8 || cx > innerWidth - 8 || cy < 8 || (cy > pr.top && cx > pr.left && cx < pr.right) || (cx > tl.left && cy < tl.bottom) }; }) }; });
            const off = sp.list.filter((x) => x.need && x.off > 3), out = sp.where.filter((x) => x.out);
            if (sp.where.length !== st.spots.length) P.push(`${at}: ${sp.where.length} glints on the picture; the story has ${st.spots.length}`);
            for (const x of off) P.push(`${at}: the glint "${x.id}" is ${x.off} px off its thing`);
            for (const x of out) P.push(`${at}: the glint "${x.id}" is out of reach (off the screen, under the words or under the buttons)`);
            await shot(o.page, `find-${vp.width}x${vp.height}`);
            if (!off.length && !out.length) N.push(`${at}: all ${sp.where.length} glints on their things and in reach${sp.fit ? ' (the whole picture shown, above the words)' : ''}`);
          } finally { await close(o); }
        }
        for (const vp of [PHONE, DESKTOP]) {
          const o = await enter(st, vp); const at = `find (${st.chapter}) · ${vp.name}`;
          try {
            await o.page.waitForFunction(() => { const l = document.getElementById('findline'); return l && !l.hidden; }, null, { timeout: 30000 }).catch(() => {});
            const line = await o.page.locator('#findline').textContent().catch(() => '');
            if (!line) { P.push(`${at}: no ask line saying what to find`); continue; }
            if (await o.page.locator('#more.on').count()) P.push(`${at}: Continue showed before anything was found`);
            await tapWords(o); await sleep(400); const still = await o.page.evaluate(() => (window.everyRoad.observe() || {}).find);
            if (!still) P.push(`${at}: a tap on the words read past the find`);
            const ids = await o.page.$$eval('.spot.need:not(.found)', (bs) => bs.map((b) => b.dataset.spot));
            if (ids.length !== st.spots.length) P.push(`${at}: ${ids.length} glints on the picture; the story has ${st.spots.length}`);
            await shot(o.page, `find-${vp.name}`);
            let said = 0;
            for (const id of ids) {
              const c = await centre(o.page, `.spot[data-spot="${id}"]`); if (!c) continue;
              // a finger's tap finds one; the mouse: a click finds one at once (0.0.33, the sister game's search tap: a tap is a
              // look), and moved onto one and resting there finds it too
              if (vp.hasTouch) await o.hand.tap(c); else if (id === ids[0]) { await o.page.mouse.click(c.x, c.y); await sleep(120); if (!(await o.page.locator(`.spot[data-spot="${id}"].found`).count())) P.push(`${at}: a click on the glint "${id}" did not find it`); } else { await o.page.mouse.move(c.x - 30, c.y + 30); await o.page.mouse.move(c.x, c.y, { steps: 6 }); await sleep(650); }
              await sleep(300); if (await o.page.locator(`.spot[data-spot="${id}"].found .spot-say`).count()) said++;
            }
            await shot(o.page, `find-${vp.name}-found`);
            const more = await o.page.waitForSelector('#more.on', { timeout: 3000 }).then(() => true, () => false);
            if (said !== ids.length) P.push(`${at}: ${said} of ${ids.length} found showed their line on the picture`);
            if (!more) P.push(`${at}: all found, and Continue did not show`);
            else N.push(`${at}: the ask line "${line.replace(/\s+/g, ' ').slice(0, 60)}"; a tap on the words did not read past it; ${ids.length} glints ${vp.hasTouch ? 'tapped' : 'rested on with the mouse'}, each line stayed on its thing; then Continue`);
          } finally { await close(o); }
        }
        done.push('find');
      }
      if (kinds.length) N.unshift(`${done.join(', ')}: each played with real input; the story's own data decided every result`);
      results.push(result('small games (M4 M5)', { problems: P, notes: N }));

      // M6: the picture answers a hold. Where a press-and-hold or a keep-hold has a place on the picture ("ring"), a
      // ring sits on the thing and is one more way to press; the picture pushes in while it is held and eases back
      // when it is let go; a keep-hold has no bar, trembles while it is held against the pull, and a let-go is a
      // flinch: the picture jerks and the let-go option is taken at once (a finger's bounce is not one). With motion
      // reduced the picture does not move and the bar is back.
      {
        const R = states.rings || {}; const PR = [], NR = [];
        const reactOf = (o) => o.page.evaluate(() => window.everyRoad.react());
        if (!R.hold && !R.grip) NR.push('no hold or keep-hold in this story has a place on the picture ("ring")');
        if (R.hold) {
          const st = R.hold, want = st.all.find((c) => !c.hidden).id, need = st.hold * 1000;
          for (const vp of [PHONE, DESKTOP]) {
            const o = await enter(st, vp); const at = `a hold on the picture (${st.chapter}:${st.point}) · ${vp.name}`;
            try {
              await o.page.waitForSelector('.choice.hold', { timeout: 20000 }); await sleep(500);
              const r0 = await reactOf(o); const ring = r0.ring ? await centre(o.page, '#iring') : null; const btn = await centre(o.page, '.choice.hold');
              const pt = ring || btn; let top = 1;
              await o.hand.down(pt);
              for (let k = 0; k < 5; k++) { await sleep(need / 12); top = Math.max(top, (await reactOf(o)).push); }   // held for under half of what it needs
              const h = await o.page.evaluate(() => window.everyRoad.holding());
              await o.hand.up(); await sleep(900); const back = (await reactOf(o)).push;
              if (!h || !h.down) PR.push(`${at}: a press on ${ring ? 'the ring' : 'the button'} was not taken as the hold`);
              if (!(top > 1.02)) PR.push(`${at}: held, the picture did not push in (scale ${top})`);
              if (!(back < top - 0.01)) PR.push(`${at}: let go, the picture did not ease back (${top} to ${back})`);
              await o.hand.down(btn); const ended = await gone(o.page, need + 8000); await o.hand.up(); const got = (await picks(o.page)).pop();
              await sleep(1100); const after = await reactOf(o);
              if (!ended || got !== want) PR.push(`${at}: held to the end, "${got}" was taken, not "${want}"`);
              else if (after.ring || after.push > 1.01) PR.push(`${at}: after the pick the ring or the push is still there (push ${after.push})`);
              else NR.push(`${at}: ${ring ? 'an amber ring on the thing, pressed there' : 'no room for a ring above the words: pressed on the button'}; the picture pushed in to ${top.toFixed(3)} and eased back to ${back.toFixed(3)} when let go; held to the end: "${want}", and the picture came back to rest`);
            } finally { await close(o); }
          }
          {
            const o = await enter(st, PHONE, { motion: 'reduce' }); const at = `a hold on the picture (${st.chapter}:${st.point}) · phone · motion reduced`;
            try {
              await o.page.waitForSelector('.choice.hold', { timeout: 20000 }); await sleep(400);
              await o.hand.down(await centre(o.page, '.choice.hold')); await sleep(need * 0.5); const r = await reactOf(o); const sc = await o.page.evaluate(() => getComputedStyle(document.getElementById('bgwrap')).scale); const ended = await gone(o.page, need + 8000); await o.hand.up();
              if (r.push > 1.001 && sc !== 'none' && sc !== '1') PR.push(`${at}: the picture moved (scale ${sc})`); else if (!ended) PR.push(`${at}: the hold never finished`); else NR.push(`${at}: the picture stayed still; the bar filled and the hold finished`);
            } finally { await close(o); }
          }
        }
        if (R.grip) {
          const st = R.grip, kept = st.all.find((c) => !c.hidden).id, lost = st.all.find((c) => c.hidden).id, slack = st.grip * 1000;
          const pull = async (o) => { await timingUp(o.page); const tm = await o.page.evaluate(() => window.everyRoad.timing()); if (tm && tm.windowIn > 0) await sleep(tm.windowIn + 150); return tm || { ms: st.timed * 1000 }; };
          const pressAt = async (o) => { const r = await reactOf(o); return (r.ring ? await centre(o.page, '#iring') : null) || await centre(o.page, '.choice.grip'); };
          {
            const o = await enter(st, PHONE); const at = `a keep-hold on the picture (${st.chapter}:${st.point}) · phone · held to the end`;
            try {
              await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); await sleep(400);
              const nobar = await o.page.evaluate(() => { const b = document.querySelector('.choice.grip'); const f = b && b.querySelector('.hold-fill'); return !!b && b.classList.contains('nobar') && (!f || f.hidden || getComputedStyle(f).display === 'none'); });
              const hadRing = (await reactOf(o)).ring;
              await o.hand.down(await pressAt(o)); const tm = await pull(o); await sleep(500);
              const mid = await reactOf(o); const ask = ((await o.page.locator('#ask').textContent()) || '').trim();
              const ended = await gone(o.page, tm.ms + 8000); await o.hand.up(); const got = (await picks(o.page)).pop();
              if (!nobar) PR.push(`${at}: on the picture a keep-hold has no bar, and one is showing`);
              if (!(mid.trembling && mid.push > 1.05)) PR.push(`${at}: held in the pull, the picture did not push in and tremble (push ${mid.push}, trembling ${mid.trembling})`);
              if (st.game.pull && ask !== st.game.pull) PR.push(`${at}: at the pull the ask line says "${ask}", not "${st.game.pull}"`);
              if (!ended || got !== kept) PR.push(`${at}: held to the end of the pull, "${got}" was taken, not "${kept}"`);
              else NR.push(`${at}: no bar${hadRing ? ', a ring on the thing' : ''}; at the pull the ask line said "${ask}"; held, the picture pushed in (${mid.push.toFixed(3)}) and trembled; held to the end: "${kept}"`);
            } finally { await close(o); }
          }
          {
            const o = await enter(st, PHONE); const at = `a keep-hold on the picture (${st.chapter}:${st.point}) · phone · let go`;
            try {
              await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); await sleep(400);
              await o.hand.down(await pressAt(o)); await pull(o); await sleep(450);
              await o.hand.up(); const t0 = Date.now(); let jerk = false;
              for (let k = 0; k < 14 && !jerk; k++) { await sleep(40); jerk = (await reactOf(o)).jerk; }
              const ended = await gone(o.page, 1500); const took = Date.now() - t0; const got = (await picks(o.page)).pop();
              if (!ended || got !== lost) PR.push(`${at}: let go in the pull, "${got}" was taken${ended ? '' : ' (and nothing ended)'}; a let-go takes "${lost}" at once`);
              else if (!jerk) PR.push(`${at}: let go in the pull: "${lost}" was taken and the picture did not flinch`);
              else NR.push(`${at}: let go in the pull: the picture jerked back and "${lost}" was taken at once (${took} ms after the finger lifted)`);
            } finally { await close(o); }
          }
          {
            const o = await enter(st, PHONE); const at = `a keep-hold on the picture (${st.chapter}:${st.point}) · phone · a finger's bounce`;
            try {
              await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); await sleep(400);
              const pt = await pressAt(o); await o.hand.down(pt); const tm = await pull(o); await sleep(400);
              const t0 = Date.now(); await o.hand.up(); await sleep(30); await o.hand.down(pt); const gap = Date.now() - t0; await sleep(500);
              const still = (await mode(o.page)) === 'choice'; const ended = await gone(o.page, tm.ms + 8000); await o.hand.up(); const got = (await picks(o.page)).pop();
              if (gap > 140) NR.push(`${at}: (the finger was off for ${gap} ms on this machine: too long to count as a bounce; not judged)`);
              else if (!still || got !== kept) PR.push(`${at}: a finger off for ${gap} ms was taken as a let-go ("${got}")`);
              else NR.push(`${at}: the finger off for ${gap} ms and down again was not a flinch; held to the end: "${kept}"`);
            } finally { await close(o); }
          }
          {
            const o = await enter(st, PHONE); const at = `a keep-hold on the picture (${st.chapter}:${st.point}) · phone · never taken hold of`;
            try {
              await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); await pull(o); const t0 = Date.now();
              const ended = await gone(o.page, slack + 4000); const took = Date.now() - t0; const got = (await picks(o.page)).pop();
              if (!ended || got !== lost) PR.push(`${at}: with no press, "${got}" was taken; it lets go: "${lost}"`);
              else if (Math.abs(took - slack) > 1200) PR.push(`${at}: it let go ${(took / 1000).toFixed(1)} s into the pull; the time allowed to take hold is ${(slack / 1000).toFixed(1)} s`);
              else NR.push(`${at}: the time allowed to take hold (${(slack / 1000).toFixed(1)} s) ran out: "${lost}"`);
            } finally { await close(o); }
          }
          {
            const o = await enter(st, PHONE, { motion: 'reduce' }); const at = `a keep-hold on the picture (${st.chapter}:${st.point}) · phone · motion reduced`;
            try {
              await o.page.waitForSelector('.choice.grip', { timeout: 20000 }); await sleep(400);
              const bar = await o.page.evaluate(() => { const b = document.querySelector('.choice.grip'); const f = b && b.querySelector('.hold-fill'); return !!b && !b.classList.contains('nobar') && !!f && !f.hidden; });
              await o.hand.down(await centre(o.page, '.choice.grip')); const tm = await pull(o); await sleep(300); const r = await reactOf(o); const ended = await gone(o.page, tm.ms + 8000); await o.hand.up(); const got = (await picks(o.page)).pop();
              if (!bar) PR.push(`${at}: with motion reduced the keep-hold has no bar to show the grip`);
              if (r.trembling || r.push > 1.001) PR.push(`${at}: the picture moved with motion reduced`);
              if (!ended || got !== kept) PR.push(`${at}: held to the end, "${got}" was taken, not "${kept}"`); else if (bar) NR.push(`${at}: the bar is back, the picture stays still; held to the end: "${kept}"`);
            } finally { await close(o); }
          }
        }
        results.push(result('the picture answers a hold (M6)', { problems: PR, notes: NR }));
      }

      // R13: no countdown starts before what it is about can be seen (a playtest, 2026-11-16: "the lights on the horses
      // didn't show until the timer was halfway down"). Every game on the picture that keeps a clock is opened twice:
      // as it comes, and with its picture held back several seconds. The clock must not move, nor its lead count,
      // until the picture is in and the game's things are drawn; and a round-up's lit marker must be one that shows.
      {
        const P13 = [], N13 = [];
        const LEAD = 1200;   // engine/ui/scene-games.js LEAD_MS (the checks play with motion on)
        const drawn = (o, kind) => o.page.evaluate((k) => {
          const vis = (e) => { if (!e) return false; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return b.width > 4 && b.height > 4 && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.5 && b.right > 0 && b.bottom > 0 && b.left < innerWidth && b.top < innerHeight; };
          const bg = (e) => !!e && /url\(/.test(getComputedStyle(e).backgroundImage);
          if (k === 'tug') { const h = [...document.querySelectorAll('.tug-half')]; return { ok: h.length === 2 && h.every((e) => vis(e) && bg(e)), what: 'the two halves of the gate' }; }
          if (k === 'lift') return { ok: vis(document.querySelector('.lift-thing')) && bg(document.querySelector('.lift-thing')) && vis(document.querySelector('.lift-target')), what: 'the thing to lift and the line to stand it on' };
          if (k === 'whistle') { const l = document.querySelector('.whistle-line'), b = l ? l.getBoundingClientRect() : { height: 0, top: 0 }; return { ok: b.height > 60 && b.top >= 0 && b.top + b.height <= innerHeight && !!document.querySelector('.whistle-start'), what: 'the line to drag along' }; }
          const r = document.querySelector('.sg-ring.herd-ring.ready'); if (!r) return { ok: false, what: 'a lit marker (none is lit)' };
          const b = r.getBoundingClientRect(), cs = getComputedStyle(r), dark = /rgba?\((\d+), (\d+), (\d+)/g; let hasDark = false, m; while ((m = dark.exec(cs.boxShadow))) if (Number(m[1]) + Number(m[2]) + Number(m[3]) < 90) hasDark = true;
          const edge = parseFloat(cs.borderTopWidth) || 0;
          return { ok: vis(r) && b.width >= 44 && hasDark && edge >= 3 && b.left >= -2 && b.top >= -2 && b.right <= innerWidth + 2 && b.bottom <= innerHeight + 2, what: `a lit marker (${Math.round(b.width)} px wide, edge ${edge} px, ${hasDark ? 'with' : 'NO'} dark edge, ${vis(r) ? 'on' : 'off'} screen)`, w: Math.round(b.width) };
        }, kind);
        const watch = async (o, ms) => {   // poll until the clock has started: was anything started before its things were shown, and what was on screen when it started
          const t0 = Date.now(); let early = false, first = null, last = null;
          while (Date.now() - t0 < ms) { const f2 = await fullState(o); if (!f2) break; last = f2; const c = f2.clock || {}; if (c.started && !c.shown) early = true; if (c.started) { first = f2; break; } await sleep(35); }
          return { early, first, last, took: Date.now() - t0 };
        };
        const jobs = [];
        for (const kind of ['whistle', 'tug', 'lift']) if (G[kind]) { const d = metaOf(G[kind]); const pic = kind === 'whistle' ? (d.art || [])[0] : kind === 'tug' ? d.shut : d.art; jobs.push({ kind, st: G[kind], pic: pic || G[kind].bg, name: kind === 'tug' ? 'the gate' : kind }); }
        for (const [bg, st] of Object.entries(states.fields || {})) jobs.push({ kind: 'gather', st, pic: bg, name: `the round-up on "${bg}"` });
        for (const job of jobs) {
          for (const vp of job.kind === 'gather' ? [PHONE, HALF] : [PHONE]) {   // as it comes
            const o = await enter(job.st, vp); const at = `${job.name} (${job.st.chapter}:${job.st.point}) · ${vp.name}`;
            try {
              if (!(await openFull(o, at))) { P13.push(`${at}: it did not open`); continue; }
              const w = await watch(o, 9000); const c = (w.first || w.last || {}).clock || {};
              if (!w.first) { P13.push(`${at}: its clock never started (shown: ${!!c.shown})`); continue; }
              const d = await drawn(o, job.kind); if (job.kind === 'gather') await shot(o.page, `r13-${job.pic}-${vp.name}`);
              if (w.early) P13.push(`${at}: its clock started before its things were shown`);
              if (!d.ok) P13.push(`${at}: when its clock started, ${d.what} was not there to see`);
              else if (!(c.gap >= LEAD * 0.9)) P13.push(`${at}: its clock started ${c.gap} ms after ${d.what} showed; the lead is ${LEAD} ms`);
              else N13.push(`${at}: ${d.what} on screen ${c.gap} ms before the clock moved`);
            } finally { await close(o); }
          }
          { // its picture comes late: held back 6 s
            const o = await enter(job.st, PHONE, { slow: { match: new RegExp(`/art/bg-${job.pic}\\.[a-z]+`), ms: 6000 } }); const at = `${job.name} (${job.st.chapter}:${job.st.point}) · phone · its picture 6 s late`;
            try {
              if (!(await openFull(o, at))) { P13.push(`${at}: it did not open`); continue; }
              await sleep(700); const before = (await fullState(o)) || {}; const bc = before.clock || {};
              const bar0 = await o.page.evaluate(() => { const f = document.querySelector('.scenegame .sg-fill'); const m = f && /matrix\(([-\d.]+)/.exec(getComputedStyle(f).transform); return m ? Number(m[1]) : 1; });
              if (bc.shown) { N13.push(`${at}: (the picture was already in when the game opened: nothing to hold back on this run)`); continue; }
              if (bc.started || bar0 < 0.999) P13.push(`${at}: with its picture not in yet, the clock had started (bar at ${Math.round(bar0 * 100)}%)`);
              const w = await watch(o, 16000); const c = (w.first || w.last || {}).clock || {};
              if (!w.first) { P13.push(`${at}: the picture came, and the clock never started`); continue; }
              const d = await drawn(o, job.kind);
              if (w.early) P13.push(`${at}: the clock started before its things were shown`);
              if (!d.ok) P13.push(`${at}: when the clock started, ${d.what} was not there to see`);
              else if (!(c.gap >= LEAD * 0.9)) P13.push(`${at}: the clock started ${c.gap} ms after ${d.what} showed; the lead is ${LEAD} ms`);
              else N13.push(`${at}: the clock stood still for ${(w.took / 1000 + 0.7).toFixed(1)} s until the picture was in, then gave its ${c.gap} ms lead`);
            } finally { await close(o); }
          }
        }
        if (states.timed) {   // a countdown under a passage: its options are up when it starts
          const o = await open(browser, PHONE, GAME, base, { save: states.timed.save }, { fast: false });
          try {
            await tapPanel(o.page); await o.page.waitForFunction(() => !!window.everyRoad.timing(), null, { timeout: 25000 }).catch(() => {});
            const tm = await o.page.evaluate(() => window.everyRoad.timing()); const up = await o.page.evaluate(() => { const c = document.getElementById('choices'); const b = document.getElementById('choicebox'); return !!c && c.classList.contains('ready') && !b.hidden && !b.classList.contains('reserved') && c.querySelectorAll('.choice').length > 0; });
            if (!tm) P13.push('a countdown under a passage: none started at the timed choice');
            else if (!tm.targets || !up) P13.push(`a countdown under a passage: it started with its options not up (targets ${tm.targets}, options up ${up})`);
            else N13.push('a countdown under a passage: its options were up and armed when it started');
          } finally { allErrors.push(...o.errors); await o.ctx.close(); }
        }
        if (!jobs.length && !states.timed) N13.push('nothing in this story keeps a clock on the picture');
        results.push(result('no clock before its targets (R13)', { problems: P13, notes: N13 }));
      }
    }

    // Dev mode stays on (a playtest, 2026-11-15: it kept dropping ?dev=1): Back, Continue, a chapter change, a reload, the
    // choice map and back, the make page in a new tab and back. Preview builds only.
    if (run('dev') && devAllowed) {
      const P = [], N = [];
      const { ctx, page, errors } = await (async () => { const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }); await c.addInitScript((k) => { try { localStorage.setItem(k, 'true'); } catch (e) {} }, prefs(GAME)('test-fast-reading')); const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e.message))); return { ctx: c, page: pg, errors: errs }; })();
      const devOn = async (pg, at, { back = null } = {}) => {
        const st2 = await pg.evaluate(() => ({ bar: !!document.querySelector('.devbar'), id: (document.getElementById('devShot') || {}).textContent || '', back: !!(document.getElementById('devBack') && !document.getElementById('devBack').disabled), url: location.search }));
        if (!st2.bar) P.push(`${at}: dev mode dropped (no dev bar; address ${st2.url || '(none)'})`);
        else if (back !== null && st2.back !== back) P.push(`${at}: Back is ${st2.back ? 'on' : 'off'}; it should be ${back ? 'on' : 'off'}`);
        return st2;
      };
      try {
        const tap = async () => { if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(250); return; } await page.locator('#panel').click({ position: { x: 40, y: 30 }, timeout: 2000 }).catch(() => {}); };
        await page.goto(`${base}/?dev=1`); await sleep(500); await page.locator('#begin').click(); await sleep(700);
        const step = async () => { if ((await mode(page)) === 'choice') { await page.evaluate(() => { const c = window.everyRoad.listChoices(); const o = c.find((x) => !x.hidden) || c[0]; window.everyRoad.choose(o.id); }); await sleep(300); } else { await tap(); await sleep(250); } };
        for (let i = 0; i < 6; i++) await step();
        for (let i = 0; i < 20 && !(await page.evaluate(() => !!(document.getElementById('devBack') && !document.getElementById('devBack').disabled))); i++) await step();   // a few screens behind it, whatever the story opens with
        const a = await devOn(page, 'after a few screens', { back: true });
        await page.reload(); await sleep(600); await devOn(page, 'reloaded, at the title screen');
        await page.locator('#begin').click(); await sleep(700); if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(400); }
        const b = await devOn(page, 'reloaded and resumed', { back: true });
        await page.locator('#devBack').click({ timeout: 3000 }).catch(() => {}); await sleep(600); await devOn(page, 'Back after a reload');
        await page.goto(`${base}/`); await sleep(600); await devOn(page, 'the address without ?dev=1, same tab');
        await page.locator('#begin').click({ timeout: 3000 }).catch(() => {}); await sleep(700);
        const pg2 = await ctx.newPage(); await pg2.goto(`${base}/make/?dev=1`).catch(() => {}); await sleep(300);
        const backHref = await pg2.locator('a.make-back').getAttribute('href', { timeout: 3000 }).catch(() => null);
        if (backHref !== null && !/dev=1/.test(backHref)) P.push(`the make page's way back (${backHref}) drops dev mode`);
        await pg2.close();
        const pg3 = await ctx.newPage(); await pg3.goto(`${base}/`); await sleep(600); await devOn(pg3, 'a new tab with the plain address'); await pg3.close();
        // the end of Chapter 1, Continue
        for (let i = 0; i < 400 && (await mode(page)) !== 'end'; i++) {   // on to the end of the chapter, taking the first open option at each choice
          if ((await mode(page)) === 'gate') { await page.locator('#begin').click({ timeout: 2000 }).catch(() => {}); await sleep(500); continue; }
          const m = await mode(page);
          if (m === 'choice') { await page.evaluate(() => { const c = window.everyRoad.listChoices(); const o = c.find((x) => !x.hidden) || c[0]; window.everyRoad.choose(o.id); }); await sleep(120); continue; }
          const o = await page.evaluate(() => window.everyRoad.observe()); if (o && o.find) { await page.evaluate(() => document.querySelectorAll('.spot.need:not(.found)').forEach((b) => b.click())); await sleep(200); }
          await tap(); await sleep(40);
        }
        await devOn(page, 'the end of a chapter');
        if (contents.chapters.length > 1 && (await page.locator('#nextChapter').isVisible().catch(() => false))) { await page.locator('#nextChapter').click({ timeout: 3000 }).catch(() => {}); await sleep(700); if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(400); } const c2 = await devOn(page, 'Continue into the next chapter'); if (!/^2·/.test(c2.id)) P.push(`Continue: the screen ID reads "${c2.id}"`); }
        if (!P.length) N.push(`dev mode stayed on through: a few screens (${a.id}), a reload, resume (${b.id}) with Back still on, Back, the plain address, the make page and back, a new tab, the end of Chapter 1${contents.chapters.length > 1 ? ' and Continue' : ''}`);
      } finally { allErrors.push(...errors); await ctx.close(); }
      results.push(result('dev mode stays on', { problems: P, notes: N }));
      // The preview opens in dev by default (0.0.33, features.devDefault): the plain address is the sandbox, with the
      // chapter picker; ?dev=0 is the player's view for the tab, kept through a reload of the plain address; a new tab
      // is dev again. (Every other check opens the player's view: lib/browser.mjs PLAYER_VIEW.)
      {
        const P2 = [], N2 = []; const wantDefault = config.features.devDefault !== false;
        const c = await browser.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(() => { delete window.erPlayerView; });
        const pg = await c.newPage(); const errs = []; pg.on('pageerror', (e) => errs.push(String(e.message)));
        const bar = () => pg.evaluate(() => ({ bar: !!document.querySelector('.devbar'), picker: document.querySelectorAll('#devChapter option').length - 1, over: (() => { const b = document.querySelector('.devbar'); return b ? Math.round(b.scrollWidth - b.clientWidth) : 0; })() }));
        try {
          await pg.goto(`${base}/`); await sleep(600); const b0 = await bar();
          if (b0.bar !== wantDefault) P2.push(`the plain address opened ${b0.bar ? 'in dev' : 'in the player\'s view'} (features.devDefault is ${wantDefault})`);
          if (wantDefault && contents.chapters.length > 1 && b0.picker !== contents.chapters.length) P2.push(`the dev bar's chapter picker lists ${b0.picker} chapters, not ${contents.chapters.length}`);
          if (b0.over > 1) P2.push(`the dev bar is ${b0.over} px too wide for 390 px`);
          if (wantDefault) { await pg.setViewportSize({ width: 320, height: 640 }); await sleep(300); const b320 = await bar(); if (b320.over > 1) P2.push(`the dev bar is ${b320.over} px too wide for 320 px`); await pg.setViewportSize({ width: 390, height: 844 }); }
          await pg.goto(`${base}/?dev=0`); await sleep(500); const b1 = await bar();
          await pg.goto(`${base}/`); await sleep(500); const b2 = await bar();
          if (b1.bar || b2.bar) P2.push(`?dev=0 did not give the player's view for the tab (?dev=0: ${b1.bar ? 'dev' : 'player'}, then the plain address: ${b2.bar ? 'dev' : 'player'})`);
          const pg3 = await c.newPage(); await pg3.goto(`${base}/`); await sleep(500); const b3 = await pg3.evaluate(() => !!document.querySelector('.devbar')); await pg3.close();
          if (b3 !== wantDefault) P2.push(`a new tab with the plain address opened ${b3 ? 'in dev' : 'in the player\'s view'}`);
          if (wantDefault && contents.chapters.length > 1) {
            await pg.goto(`${base}/?dev=1`); await sleep(600);
            await pg.selectOption('#devChapter', String(contents.chapters.length)); await sleep(600);
            const go = pg.getByRole('button', { name: 'Start' }); if (await go.count()) { await go.first().click(); await sleep(800); }
            const at = await pg.evaluate(() => (window.everyRoad.observe() || {}).chapter || '');
            if (at !== contents.chapters[contents.chapters.length - 1].id) P2.push(`the chapter picker's ${contents.chapters.length} did not open ${contents.chapters[contents.chapters.length - 1].id} (at ${at || 'nothing'})`);
          }
          if (!P2.length) N2.push(wantDefault ? `the plain address opened in dev with a ${b0.picker}-chapter picker${contents.chapters.length > 1 ? ' that opens a chapter' : ''}; ?dev=0 gave the player's view for the tab, kept through the plain address; a new tab was dev again` : 'features.devDefault is off: the plain address is the player\'s view');
        } catch (e) { P2.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errs); await c.close(); }
        results.push(result('the preview opens in dev (devDefault)', { problems: P2, notes: N2 }));
      }
    } else if (run('dev')) results.push(result('dev mode stays on', { notes: ['a public build: no dev mode in it'] }));

    // The together seat (2026-11-15: the seat row vanished on a branch deploy once; it must never silently go). With
    // agents on: Settings has the seat row, Show a code gives a code, an agent pairs with it, the screen shows it is
    // seated, the agent's advice shows at a choice, the shared play log takes a note, the seat is taken back.
    if (run('seat') && door) {
      // The live seat (a playtest, 2026-11-16): the agent is in the game, in a window of its own. Each part plays a real page
      // against the door the server serves, with a scripted agent beside it.
      const call = (method, path, body, headers = {}) => { const u = new URL(`http://x${path}`); return door({ method, path: u.pathname, headers, body: body || {}, query: Object.fromEntries(u.searchParams) }); };
      const seatOf = (page) => page.evaluate(() => window.everyRoad.seat());
      const devScreen = (page) => page.evaluate(() => (document.getElementById('devShot') || {}).textContent || '');
      const until = async (fn, ms = 2500, every = 60) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(every); } };
      // Sit an agent in the page's run through the screen itself: Settings > Agent seat > a seat > Show a code.
      async function sit(page, seatMode, agent, P) {
        await page.locator('#settingsBtn').click(); await sleep(250);
        if (!(await page.locator('#seatRow').count())) { P.push('Settings has no Agent seat row'); return null; }
        await page.locator('#setSeat').click(); await sleep(250);
        const names = await page.locator('.seat-mode .seat-mode-name').allTextContents();
        if (names.join(' | ') !== 'Co-op | Agent drives') P.push(`the seat sheet offers "${names.join(' | ')}"; it is two seats: Co-op | Agent drives`);
        await page.locator(`.seat-mode[data-mode="${seatMode}"]`).click().catch(() => {});
        await page.locator('#seatGo').click();
        const code = await page.waitForSelector('#seatCode', { timeout: 6000 }).then((h) => h.textContent(), () => '');
        if (!/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(code || '')) { P.push(`Show a code gave "${code}"`); return null; }
        // A pair that is refused does not use the code up: a name the door cannot take is told the rule, and the same code then pairs.
        const bad = await call('POST', '/agent/v1/pair', { code, agent: 'no good!' });
        if (bad.status !== 400 || !/letters, digits/.test(bad.body.error || '')) P.push(`a pair with a name the door cannot take was answered ${bad.status} "${bad.body.error || ''}", not with the rule for names`);
        const pr = await call('POST', '/agent/v1/pair', { code, agent });
        if (pr.status !== 200) { P.push(`an agent could not pair with the code${bad.status === 400 ? ' after a refused try with it' : ''} (${pr.status} ${pr.body.error || ''})`); return null; }
        if (pr.body.seat.agent !== String(agent).toLowerCase()) P.push(`the agent paired as "${agent}" and sits as "${pr.body.seat.agent}"`);
        const H = { 'x-agent-key': pr.body.key }, R = `/agent/v1/runs/${pr.body.run}`;
        await call('GET', `${R}/observe`, null, H);   // the agent is there
        if (!(await page.waitForSelector('#agentwin:not([hidden])', { timeout: 6000 }).then(() => true, () => false))) { P.push('paired, and the screen never showed the agent\'s window'); return null; }
        return { H, R, code, observe: (q = '') => call('GET', `${R}/observe${q}`, null, H), post: (what, body) => call('POST', `${R}/${what}`, body, H) };
      }
      // Nothing lies over anything: the agent window against everything else that can be on screen, and inside the screen.
      const overlapFn = () => {
        const box = (el) => { if (!el || el.hidden || !el.getClientRects().length) return null; const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null; return el.getBoundingClientRect(); };
        const w = box(document.getElementById('agentwin')); if (!w) return ['the agent window is not on screen'];
        const out = []; const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
        const others = { 'the story panel': '#panel', 'the buttons': '.tools', 'the Build pill': '#demoPill', 'the dev bar': '.devbar', 'the speaker\'s face': '#portrait.on', 'the narrator': '#pov', 'the carry notice': '#carryNotice', 'Continue': '#more.on', 'the options': '#choicebox:not(.reserved) #choices', 'the words': '#text' };
        // What is inside the story panel shows only as far as the panel does (a tall screen scrolls inside it).
        const pb = box(document.getElementById('panel')); const inPanel = (el, b) => (el && pb && document.getElementById('panel').contains(el) && el.id !== 'panel' ? { left: Math.max(b.left, pb.left), right: Math.min(b.right, pb.right), top: Math.max(b.top, pb.top), bottom: Math.min(b.bottom, pb.bottom) } : b);
        for (const [name, sel] of Object.entries(others)) { const e = document.querySelector(sel); let b = box(e); if (b) b = inPanel(e, b); if (b && b.bottom > b.top && hit(w, b)) out.push(`the agent window lies over ${name}`); }
        for (const sp of document.querySelectorAll('.spot')) { const b = box(sp); if (b && hit(w, b)) out.push(`the agent window lies over a thing to touch (${sp.dataset.spot})`); }
        if (w.left < -1 || w.right > innerWidth + 1 || w.bottom > innerHeight + 1 || w.top < 0) out.push(`the agent window runs off the screen (${Math.round(w.left)}..${Math.round(w.right)} of ${innerWidth})`);
        const feed = document.getElementById('awFeed'); if (feed && feed.scrollHeight > feed.clientHeight + 2) out.push(`what the agent window shows does not fit in it (${feed.scrollHeight}px of words in ${feed.clientHeight}px)`);
        const nm = box(document.getElementById('awName')); if (!nm || nm.width < 8) out.push('the agent\'s name is not showing on its window');
        const pn = box(document.getElementById('panel')), tl = box(document.querySelector('.tools')); if (pn && tl && document.getElementById('app').dataset.mode === 'line' && hit(pn, tl) && innerHeight > 600) out.push('the story panel has been pushed up under the buttons');
        return out;
      };
      const WIDTHS = [[320, 568], [390, 844], [800, 900], [1040, 720], [1440, 900]];
      async function noOverlap(page, where, P) {
        const back = page.viewportSize();
        for (const [w, h] of WIDTHS) { await page.setViewportSize({ width: w, height: h }); await sleep(260); for (const x of await page.evaluate(overlapFn)) P.push(`${where}, ${w}×${h}: ${x}`); if (w === 800) await shot(page, `seat-${where.replace(/[^a-z]+/gi, '-')}-800`); }
        await page.setViewportSize(back); await sleep(260);
      }

      { // ── Co-op: woken by Continue, the hold, advice with the options, say, point, reply, Back, nothing overlapping ──
        const P = [], N = [];
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1' });   // the dev sandbox: the play log is kept for it
        await page.locator('#begin').click().catch(() => {}); await sleep(600);
        for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
        try {
          const a = await sit(page, 'together-human', 'Checker', P);   // a name with a capital, as a person would type it
          if (a) {
            await shot(page, 'seat-window');
            const st0 = await seatOf(page); if (st0.name !== 'Checker') P.push(`the window is labelled "${st0.name}", not the agent's own name`);
            // 1. Nobody polls: the agent's request waits, and the person's Continue wakes it.
            await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {});
            let ob = (await a.observe()).body; const was = ob.observation.screen;
            const waitP = a.observe(`?wait=1&after=${ob.at}`); await sleep(150); const t1 = Date.now();
            await page.locator('#panel').click({ position: { x: 40, y: 30 } });
            const woke = await Promise.race([waitP, sleep(4000).then(() => null)]); const took = Date.now() - t1;
            if (!woke || woke.status !== 200 || !woke.body.changed) P.push('the agent\'s waiting request was not answered when the person pressed Continue');
            else if (took > 1000) P.push(`the agent was woken ${took} ms after Continue (within 1 s is the rule)`);
            else N.push(`an agent waiting on observe was woken ${took} ms after Continue (${was} → ${woke.body.observation.screen})`);
            if (woke && woke.status === 200 && /[¶◆]|\^[a-z_]+ |@[\p{L}]+:/u.test(JSON.stringify(woke.body.observation))) P.push('engine marks reached the agent\'s view of the screen');
            if (woke && woke.status === 200 && !(woke.body.observation.picture && woke.body.observation.picture.description)) N.push(`no line about the picture "${(woke.body.observation.picture || {}).id}" for the agent (the art list's "alt")`);
            // 2. What the agent says shows in its window; what it points at pulses on the picture.
            const said = await a.post('say', { text: 'A line from the check.' });
            const seen = said.status === 201 && await until(() => page.evaluate(() => /A line from the check\./.test(document.getElementById('awFeed').textContent)), 1500);
            if (!seen) P.push(`a line the agent said did not show in its window within 1.5 s (${said.status})`);
            // Nudge: "what do you think?" The waiting agent is woken with it, the window says "thinking…", its answer ends that.
            ob = (await a.observe()).body; const waitN = a.observe(`?wait=1&after=${ob.at}`); await sleep(120); const tN = Date.now();
            await page.locator('#awNudge').click();
            const nudged = await Promise.race([waitN, sleep(4000).then(() => null)]); const tookN = Date.now() - tN;
            if (!nudged || !nudged.body.nudge) P.push('Nudge did not reach the waiting agent'); else if (tookN > 1000) P.push(`the agent was nudged ${tookN} ms after the tap (within 1 s is the rule)`);
            const thinkN = await until(() => page.evaluate(() => /Checker is thinking/.test((document.getElementById('awThinking') || {}).textContent || '')), 1500);
            if (!thinkN) P.push('after a nudge the window did not say "Checker is thinking…"');
            await sleep(1600); await a.post('say', { text: 'My view, since you ask.' });
            const answered = await until(async () => !(await seatOf(page)).thinking && await page.evaluate(() => /My view, since you ask\./.test(document.getElementById('awFeed').textContent)), 2000);
            if (!answered) P.push('the agent\'s answer to a nudge did not end "thinking" and show in the window');
            else N.push(`Nudge woke the waiting agent in ${tookN} ms; the window said "Checker is thinking…" until it answered`);
            let pointed = '';
            for (let i = 0; i < 8 && !pointed; i++) {
              ob = (await a.observe()).body; if (ob.observation.type !== 'line') break;
              if (ob.points && ob.points.left && ob.points.spots.length) {
                const pt = await a.post('point', { spot: ob.points.spots[0] });
                const pulse = pt.status === 200 && await until(() => page.locator('.spot.pointed').count(), 1500);
                if (!pulse) P.push(`the agent pointed at "${ob.points.spots[0]}" and nothing pulsed on the picture (${pt.status})`); else { pointed = ob.points.spots[0]; await shot(page, 'seat-point'); }
                if ((await a.post('point', { spot: ob.points.spots[0] })).status !== 429) P.push('a second point on the same screen was not refused');
                break;
              }
              if (ob.observation.choiceNext) break;
              await tapPanel(page); await sleep(250);
            }
            await noOverlap(page, 'a reading screen', P);
            const scr0 = await devScreen(page);
            // 3. At a choice: "<name> is thinking…", then the advice, with the options, and only then.
            for (let i = 0; i < 30; i++) { ob = (await a.observe()).body; if (ob.observation.type !== 'line' || ob.observation.choiceNext) break; await tapPanel(page); await sleep(200); }
            if (ob.observation.type === 'line') { const early = await a.post('suggest', { action: { type: 'choose', id: 'x' } }); if (early.status !== 409 || !/not on screen/.test(early.body.error || '')) P.push(`advice sent before the choice was on screen was not refused as "not on screen" (${early.status})`); }
            await a.observe();
            await toMode(page, 'choice'); await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
            if ((await devScreen(page)) !== scr0 && await page.evaluate(() => /My view, since you ask|A line from the check/.test(document.getElementById('awFeed').textContent))) P.push('a line the agent said on an earlier screen is still in its window on a new one');
            const thinking = await until(async () => (await seatOf(page)).thinking, 1500);
            const label = await page.evaluate(() => (document.getElementById('awThinking') || {}).textContent || '');
            if (!thinking || !/Checker is thinking/.test(label)) P.push(`at a choice, with the agent there, the window did not say "Checker is thinking…" (it said "${label}")`);
            ob = (await a.observe()).body;
            if (ob.observation.type !== 'choice') P.push(`the agent did not see the choice the person stood on (it saw a ${ob.observation.type} at ${ob.observation.screen})`);
            else {
              if (!ob.observation.leadUp) P.push('the choice reached the agent with no lead-up');
              if (!('secondsLeft' in ob.observation)) P.push('the choice reached the agent with no secondsLeft');
              if (!ob.actions.length || ob.actions.some((x) => !x.label)) P.push('the choice reached the agent with no moves it can name');
              const adv = await a.post('suggest', { action: ob.actions[0], why: 'A reason from the check.' });
              const shown = adv.status === 200 && await until(async () => (await seatOf(page)).advice, 1500);
              const how = await page.evaluate(() => ({ mode: document.getElementById('app').dataset.mode, box: !document.getElementById('choicebox').hidden && !document.getElementById('choicebox').classList.contains('reserved'), typing: window.everyRoad.typing(), mark: document.querySelectorAll('.choice.advised').length, inWin: !!document.querySelector('#awFeed #seatAdvice') }));
              if (!shown) P.push(`the agent's advice did not show within 1.5 s (${adv.status})`);
              else if (how.mode !== 'choice' || !how.box || how.typing || !how.inWin) P.push(`the advice showed without the options (mode ${how.mode}, options ${how.box ? 'up' : 'not up'}, words ${how.typing ? 'still coming' : 'out'})`);
              else if (ob.actions[0].type === 'choose' && how.mark !== 1) P.push('the advised option is not marked');
              if ((await seatOf(page)).thinking) P.push('the window still says "thinking" after the advice landed');
              await shot(page, 'seat-advice'); await noOverlap(page, 'a choice with advice', P);
            }
            // 4. The person answers in the window; the agent, waiting, is told.
            ob = (await a.observe()).body; const waitSay = a.observe(`?wait=1&after=${ob.at}`);
            await page.locator('#awMain').click(); await page.waitForSelector('#agentSheet', { timeout: 3000 }).catch(() => {});
            await page.locator('#awReply').fill('An answer from the check.'); await page.locator('#awSend').click(); await sleep(150);
            const heard = await Promise.race([waitSay, sleep(4000).then(() => null)]);
            if (!heard || !(heard.body.talk || []).some((x) => x.from === 'player' && x.text === 'An answer from the check.') || !(heard.body.nudge && heard.body.nudge.text === 'An answer from the check.')) P.push('a question typed in the window did not reach the waiting agent as a question');
            await a.post('say', { text: 'Answered.' });
            await shot(page, 'seat-window-open'); await page.locator('#awClose').click().catch(() => {}); await sleep(200);
            // 5. A tap goes through while the agent thinks; with no advice the hold ends by itself.
            const pickFirst = async () => { const b = page.locator('#choices .choice').first(); if ((await mode(page)) === 'choice' && await page.evaluate(() => !window.everyRoad.full())) await page.evaluate(() => { const o = window.everyRoad.listChoices().find((c) => !c.hidden) || window.everyRoad.listChoices()[0]; window.everyRoad.choose(o.id); }); return b; };
            await pickFirst(); await sleep(500);
            const firstPick = (await a.observe()).body.last;
            await a.observe(); let held = null;
            for (let k = 0; k < 4 && !held; k++) {
              if (!(await toMode(page, 'choice'))) break; await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
              const t2 = Date.now(); const on = await until(async () => (await seatOf(page)).thinking, 1200);
              if (!on) { await pickFirst(); await sleep(400); await a.observe(); continue; }
              const clockEarly = await page.evaluate(() => !!window.everyRoad.timing());
              const off = await until(async () => !(await seatOf(page)).thinking, 14000, 100); held = { ms: Date.now() - t2, off: !!off, clockEarly, timed: !!(await page.evaluate(() => window.everyRoad.observe().timed)), told: ((await a.observe()).body.observation.advice || {}).holdSeconds };
            }
            if (!held) N.push('no second choice came up with the agent there: the hold running out was not timed');
            else if (!held.off || held.ms < 8500 || held.ms > 12500) P.push(`with no advice, "thinking" lasted ${held.ms} ms (about 10 s is the rule: an agent in a chat takes 5 to 10 s a step)`);
            else if (held.clockEarly) P.push('a countdown was running while the agent was still thinking');
            else N.push(`with no advice, "thinking" ended by itself after ${(held.ms / 1000).toFixed(1)} s${held.timed ? ', and the countdown started only then' : ''}${held.told ? ` (the agent is told it has ${held.told} s)` : ''}`);
            // 6. Back takes the agent with it: observe is the person's screen at every step, and the log shows it.
            await pickFirst(); await sleep(700); await toMode(page, 'line', { limit: 6 }); await sleep(300);
            const step = async (what) => {
              const ok = await until(async () => { const scr = await devScreen(page); const st = await seatOf(page); const o = (await a.observe()).body; return st.inStep && scr && o.observation.screen === scr ? scr : null; }, 3500, 120);
              if (!ok) { const scr = await devScreen(page); const o = (await a.observe()).body; P.push(`after ${what}, the person's screen is ${scr} and the agent sees ${o.observation.screen}`); }
              return ok;
            };
            await step('a choice');
            let backs = 0; for (let k = 0; k < 4; k++) { if (await page.locator('#devBack:not([disabled])').count()) { await page.locator('#devBack').click(); backs++; await sleep(350); if (!(await step(`Back (${backs})`))) break; } }
            if (!backs) P.push('the dev bar\'s Back was not there to press');
            for (let k = 0; k < 3; k++) { if ((await mode(page)) === 'choice') { await pickFirst(); await sleep(500); } else { await tapPanel(page); await sleep(300); } await step('playing on after Back'); }
            // A reload: the seat is still there, the window with it, and the agent still sees the person's screen.
            await page.reload({ waitUntil: 'load' }); await sleep(400); await page.locator('#begin').click().catch(() => {}); await sleep(500);
            for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
            if (!(await page.waitForSelector('#agentwin:not([hidden])', { timeout: 6000 }).then(() => true, () => false))) P.push('after a reload the agent\'s window was gone');
            await step('a reload'); if ((await mode(page)) !== 'choice') { await tapPanel(page); await sleep(300); await step('reading on after a reload'); }
            const lg = await call('GET', `${a.R}/log`, null, a.H); const lines = (lg.body.lines || []).join('\n');
            if (!/↩ went back/.test(lines)) P.push('the play log does not show the step back');
            if (backs && !P.length) N.push(`after ${backs} step${backs > 1 ? 's' : ''} back and playing on, the agent's view matched the person's screen at every step, and the log shows it`);
            const nt = await a.post('notes', { screen: (await devScreen(page)) || '1·1·1', text: 'a note from the check' });
            if (nt.status !== 201) P.push(`the agent could not write in the shared play log (${nt.status} ${nt.body.error || ''})`);
            if (await page.locator('#devLog').count()) { await page.locator('#devLog').click(); const ok = await page.waitForFunction(() => /a note from the check/.test((document.getElementById('seatLog') || {}).textContent || ''), null, { timeout: 5000 }).then(() => true, () => false); if (!ok) P.push('the dev bar\'s Log did not show the agent\'s note'); await page.locator('#devClose').click().catch(() => {}); }
            // 7. Take the seat back: the window goes, and the agent's key with it.
            await page.locator('#awMain').click(); await page.locator('#seatBack').click();
            const gone = await page.waitForSelector('#agentwin', { state: 'hidden', timeout: 6000 }).then(() => true, () => false);
            if (!gone) P.push('Take the seat back did not take it back');
            if ((await a.observe()).status !== 403) P.push('the agent\'s key still works after the seat was taken back');
            if (!P.length) N.push(`Settings > Agent seat > Co-op > a code (${a.code[0]}··-···); the window carried the agent's name; a line it said showed in it${pointed ? `, and "${pointed}" pulsed on the picture when it pointed` : ' (no thing on these screens to point at)'}; "Checker is thinking…" at the choice, then its advice with the options${firstPick ? '' : ''}; the person's answer reached it; nothing overlapped at ${WIDTHS.map((x) => x[0]).join(', ')} px; Take the seat back ended its key`);
          }
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        results.push(result('the live seat: co-op', { problems: P, notes: N }));
      }

      { // ── The seat and the choice map; a new code; last heard (the third joint play, 2026-11-16) ──
        // Looking at the choice map must never end or orphan the agent's seat: with an agent seated it opens over the
        // story, in the same page. The agent can read the same map. The window says when the agent last called, and
        // has a button for a new code that does not take the seat back.
        const P = [], N = [];
        const firstCh = contents.chapters[0].id;
        const nearEnd = (() => {   // a run of its own, on the story's first road, one line before the first chapter's end
          const g = createGame({ contents, config, enforcePace: false, clock: () => 1, newId: () => 'r_browsermapseat00000' }); let prev = null;
          for (let guard = 0; guard < 9000; guard++) {
            const acts = g.actions(), o = g.observe();
            if (o.type === 'end') return o.chapter === firstCh ? prev : null;
            if (!acts.length) return null;
            if (o.type === 'choice') { const plays = acts.filter((x) => x.type === 'play'); if (plays.length && !acts.some((x) => x.type === 'choose')) { g.act(plays[0], { by: 'script' }); continue; } const all = g.listChoices(); g.act({ type: 'choose', id: (all.find((c) => !c.hidden) || all[0]).id }, { by: 'script' }); continue; }
            if (o.type === 'line') prev = { save: saveAt(g, o) };
            g.act({ type: 'advance' });
          }
          return null;
        })();
        if (!nearEnd || !(config.features && config.features.choiceMap !== false)) { N.push('this story has no choice map at a chapter\'s end: nothing to open'); results.push(result('the live seat: the map, a new code, last heard', { notes: N })); }
        else {
          const devSeed = `(() => { try { if (!sessionStorage.getItem('er-seeded-dev')) { localStorage.setItem(${JSON.stringify(keysFor(GAME, 'dev').run)}, ${JSON.stringify(JSON.stringify(nearEnd.save))}); sessionStorage.setItem('er-seeded-dev', '1'); } } catch (e) {} })()`;
          const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1', init: devSeed });
          try {
            await page.locator('#begin').click().catch(() => {}); await sleep(500);
            for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
            await page.waitForFunction(settledFn, null, { timeout: 20000 }).catch(() => {});
            const a = await sit(page, 'together-human', 'Checker', P);
            if (a) {
              const top = () => page.evaluate(() => (document.getElementById('awMode') || {}).textContent || '');
              // 1. Last heard. The agent has called once and is not listening: the window says when, and counts up.
              const quiet = await until(async () => { const t = await top(); return /^last heard \d+ s ago$/.test(t) ? t : null; }, 20000, 400);
              if (!quiet) P.push(`with the agent gone quiet the window's top line said "${await top()}", not when it was last heard`);
              // it starts to listen: the line says what the seat is again, at once
              let ob = (await a.observe()).body; const w1 = a.observe(`?wait=1&after=${ob.at}`); const tL = Date.now();
              const back = await until(async () => { const t = await top(); return /you decide/.test(t) ? t : null; }, 4000, 60); const tookL = Date.now() - tL;
              if (!back) P.push(`with the agent listening the window's top line said "${await top()}"`);
              // 2. To the chapter's end, and open the choice map there.
              await toMode(page, 'end'); await Promise.race([w1, sleep(3000)]);
              const link = page.locator('#mapLink');
              if (!(await link.isVisible().catch(() => false))) P.push('the chapter\'s end card has no choice map link');
              else {
                const url0 = page.url(); ob = (await a.observe()).body; const w2 = a.observe(`?wait=1&after=${ob.at}`); await sleep(150);
                await link.click();
                const up = await page.waitForSelector('#mapSheet', { timeout: 5000 }).then(() => true, () => false);
                if (!up) P.push(`with an agent seated the choice map did not open over the story (the page is at ${new URL(page.url()).pathname}${new URL(page.url()).search})`);
                else {
                  const fr = page.frameLocator('#mapSheetFrame');
                  const drawn = await fr.locator('.map-opt.taken').first().waitFor({ timeout: 10000 }).then(() => true, () => false);
                  const taken = drawn ? await fr.locator('.map-opt.taken').count() : 0;
                  if (!drawn) P.push('the map over the story never drew the run\'s choices');
                  if (page.url() !== url0) P.push(`opening the map moved the page (${url0} to ${page.url()})`);
                  if (await fr.locator('#mapFoot').isVisible().catch(() => false)) P.push('the map over the story shows its own "Back to the story" link as well as the sheet\'s button');
                  const lay = await page.evaluate(() => { const r = (id) => { const e = document.getElementById(id); return e && !e.hidden ? e.getBoundingClientRect() : null; }; const m = r('mapSheet'), w = r('agentwin'), b = r('mapSheetClose'); return { win: !!w && w.height > 0, over: !!m && !!w && m.bottom > w.top + 1, btn: b ? Math.round(b.height) : 0, wide: document.documentElement.scrollWidth > window.innerWidth + 1 }; });
                  if (!lay.win) P.push('the agent\'s window is not on screen while the map is open'); else if (lay.over) P.push('the map lies over the agent\'s window');
                  if (lay.btn < 44) P.push(`"Back to the story" on the map is ${lay.btn} px tall`); if (lay.wide) P.push('the page scrolls sideways with the map open');
                  const told = await Promise.race([w2, sleep(4000).then(() => null)]);
                  if (!told || !told.body.person || told.body.person.looking !== 'the choice map') P.push(`the waiting agent was not told the person is looking at the map (${told ? JSON.stringify(told.body.person) : 'no answer'})`);
                  const st = await seatOf(page); if (!st.seated) P.push('the page says nobody is seated while the map is open');
                  // the agent reads the same map
                  const mp = await call('GET', `${a.R}/map`, null, a.H); const c1 = mp.status === 200 ? mp.body.chapters[0] : null; const mine = c1 && c1.points ? c1.points.filter((x) => x.taken).length : -1;
                  if (mp.status !== 200) P.push(`the agent could not read the map (${mp.status} ${mp.body.error || ''})`);
                  else if (c1.state !== 'finished' || mine !== taken) P.push(`the agent's map says chapter 1 is ${c1.state} with ${mine} choices taken; the person's map shows ${taken}`);
                  if ((await a.observe()).status !== 200) P.push('the agent\'s key stopped working while the person looked at the map');
                  await shot(page, 'seat-map');
                  await page.locator('#mapSheetClose').click(); await sleep(400);
                  if (await page.locator('#mapSheet').count()) P.push('"Back to the story" did not close the map');
                  const after = (await a.observe()).body; if (after.person && after.person.looking) P.push('the agent is still told the person is looking at the map after it was closed');
                  if ((await page.evaluate(() => document.getElementById('app').dataset.mode)) !== 'end') P.push('closing the map did not leave the person where they were');
                  if (!P.length) N.push(`at the end of chapter 1 "See your choice map" opened the map over the story: the page did not move, the agent's window stayed under it, the waiting agent was told "the person is looking at the choice map", and its own GET …/map showed the same ${taken} choices; "Back to the story" closed it`);
                }
              }
              // 3. A new code while seated: the seat is not taken back; the new pairing takes the place of the old key.
              await page.locator('#awMain').click(); await page.waitForSelector('#agentSheet', { timeout: 3000 }).catch(() => {});
              const heardLine = await page.evaluate(() => (document.getElementById('awHeard') || {}).textContent || '');
              if (!/^Checker: (last heard|listening now|not heard)/.test(heardLine)) P.push(`the opened window says "${heardLine}" about when the agent was last heard`);
              if (!(await page.locator('#awNewCode').count())) P.push('the opened window has no "New code" button');
              else {
                await page.locator('#awNewCode').click();
                const code2 = await page.waitForSelector('#awCode', { timeout: 6000 }).then((h) => h.textContent(), () => '');
                if (!/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(code2 || '')) P.push(`"New code" gave "${code2}"`);
                else {
                  await shot(page, 'seat-newcode');
                  const spill = await page.evaluate(() => { const c = document.querySelector('#agentSheet .sheet-card'); if (!c) return 'no window'; const cb = c.getBoundingClientRect(); for (const e of c.querySelectorAll('p, button, input')) { const b = e.getBoundingClientRect(); if (b.width && (b.right > cb.right + 1 || b.left < cb.left - 1 || e.scrollWidth > e.clientWidth + 1)) return `${e.id || e.className}: ${Math.round(b.right - cb.right)} px past its card`; } return ''; });
                  if (spill) P.push(`the opened window with a new code: ${spill}`);
                  // its last buttons can still be reached with the code showing (the card scrolls; nothing is pushed off the bottom or under the dev bar)
                  const reach = await page.evaluate(() => { const b = document.getElementById('seatBack'), c = document.querySelector('#agentSheet .sheet-card'); if (!b || !c) return 'no Take the seat back button'; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(), cr = c.getBoundingClientRect(), bar = document.querySelector('.devbar'), top = bar && !bar.hidden ? bar.getBoundingClientRect().top : window.innerHeight; if (r.bottom > cr.bottom + 1) return `"Take the seat back" hangs ${Math.round(r.bottom - cr.bottom)} px out of the bottom of the window`; if (r.bottom > top + 1) return `"Take the seat back" is ${Math.round(r.bottom - top)} px under the dev bar`; const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && (e === b || b.contains(e)) ? '' : '"Take the seat back" is covered'; });
                  if (reach) P.push(`the opened window with a new code: ${reach}`); else await shot(page, 'seat-newcode-end');
                  if ((await a.observe()).status !== 200) P.push('asking for a new code ended the agent\'s key before anything paired with it');
                  if (!(await seatOf(page)).seated) P.push('asking for a new code took the seat back');
                  await sleep(700); const pr = await call('POST', '/agent/v1/pair', { code: code2, agent: 'Checker' });
                  if (pr.status !== 200) P.push(`the same agent could not pair again with the new code (${pr.status} ${pr.body.error || ''})`);
                  else {
                    const H2 = { 'x-agent-key': pr.body.key };
                    if ((await a.observe()).status !== 403) P.push('the old key still works after the agent paired again');
                    const o2 = await call('GET', `${a.R}/observe`, null, H2); if (o2.status !== 200) P.push(`the new key does not work (${o2.status})`);
                    const said = await until(() => page.evaluate(() => /has paired again/.test((document.getElementById('awNewCodeOut') || {}).textContent || '')), 8000, 150);
                    const still = await seatOf(page);
                    if (!still.seated || still.name !== 'Checker') P.push(`after the new pairing the page shows ${still.seated ? `"${still.name}"` : 'nobody'} seated`);
                    if (!said) P.push('the window did not say the agent has paired again');
                    if (!(await page.locator('#agentwin').isVisible())) P.push('the agent\'s window went away when the agent paired again');
                    if (!P.length) N.push(`the window's top line read "${quiet}" while the agent was quiet and "${back}" ${tookL} ms after it began to listen; "New code for Checker" gave a code (${code2[0]}··-···) with the seat left as it was; the agent paired again, the old key was refused (403), the new one worked, and the window said so`);
                  }
                }
              }
            }
          } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
          results.push(result('the live seat: the map, a new code, last heard', { problems: P, notes: N }));
        }
      }
      { // ── A hand-off: "Let <name> roll". One choice given to the agent; it takes it; the screen shows its move and goes on. And "wait for my agent". ──
        const P = [], N = [];
        const picksOf = (page) => page.evaluate(() => window.everyRoad.getState().choices.slice());
        // A run of its own (the door holds a run by its id, and the other parts of this check hold the states' run): the
        // story's first road, to its first die, or to its first choice with no clock on it.
        const G = states.games || {};
        const pick = (() => {
          const g = createGame({ contents, config, enforcePace: false, clock: () => 1, newId: () => 'r_browserhandoff00000' });
          const mine = (o) => (G.dice ? !!(o.game && o.game.id === 'dice') : !(o.timed > 0) && !(o.hold > 0) && !(o.grip > 0) && !(o.game && MINIGAMES[o.game.id] && MINIGAMES[o.game.id].fullscreen));
          for (let guard = 0; guard < 9000; guard++) {
            const acts = g.actions(), o = g.observe();
            if (o.type === 'choice' && mine(o)) return { save: saveAt(g, o) };
            if (!acts.length) return null;
            if (o.type === 'choice') { const plays = acts.filter((x) => x.type === 'play'); if (plays.length && !acts.some((x) => x.type === 'choose')) { g.act(plays[0], { by: 'script' }); continue; } const all = g.listChoices(); g.act({ type: 'choose', id: (all.find((c) => !c.hidden) || all[0]).id }, { by: 'script' }); continue; }
            g.act({ type: 'advance' });
          }
          return null;
        })();
        if (!pick) { N.push('no choice without a clock in this story: nothing to hand over'); results.push(result('the live seat: a hand-off', { notes: N })); }
        else {
          const devSeed = `(() => { try { if (!sessionStorage.getItem('er-seeded-dev')) { localStorage.setItem(${JSON.stringify(keysFor(GAME, 'dev').run)}, ${JSON.stringify(JSON.stringify(pick.save))}); sessionStorage.setItem('er-seeded-dev', '1'); } } catch (e) {} })()`;
          const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1', init: devSeed });
          try {
            await page.locator('#begin').click().catch(() => {}); await sleep(500);
            for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
            await page.waitForFunction(settledFn, null, { timeout: 20000 }).catch(() => {});
            const a = await sit(page, 'together-human', 'Checker', P);
            if (a) {
              // "Wait for Checker at choices": the person's own setting, in the opened window; the agent is told.
              await page.locator('#awMain').click(); await page.waitForSelector('#agentSheet', { timeout: 3000 }).catch(() => {});
              if (!(await page.locator('#awWait').count())) P.push('the opened window has no "Wait for my agent" setting');
              else {
                const h0 = (await seatOf(page)).holdMs; await page.locator('#awWait').click(); await sleep(250); const s1 = await seatOf(page);
                if (!s1.waits || !(s1.holdMs >= 30000)) P.push(`"Wait for Checker at choices" on: the hold is ${s1.holdMs} ms (was ${h0})`);
              }
              await page.locator('#awClose').click().catch(() => {}); await sleep(200);
              await toMode(page, 'choice'); await page.waitForSelector('.choices.ready', { timeout: 5000 }).catch(() => {});
              let ob = (await a.observe()).body;
              if (!(ob.observation.advice && ob.observation.advice.waits === true)) P.push(`the agent was not told the person has set the screen to wait for it (${JSON.stringify(ob.observation.advice || null)})`);
              const kind = ob.observation.game ? ob.observation.game.id : 'a plain choice';
              const btn = page.locator('#handOff');
              if (!(await btn.count())) P.push(`at ${ob.observation.screen} (${kind}), a choice with no clock on it, there is no button to hand it over`);
              else {
                const words = (await btn.locator('.handoff-words').textContent()) || ''; const want = kind === 'dice' ? 'Let Checker roll' : 'Let Checker take this one';
                if (words !== want) P.push(`the hand-off button says "${words}", not "${want}"`);
                const box = await btn.boundingBox(); if (!box || box.height < 44) P.push(`the hand-off button is ${box ? Math.round(box.height) : 0} px tall (44 is the least for a finger)`);
                const move = ob.actions.find((x) => x.type !== 'wait') || ob.actions[0]; const mv = { type: move.type, ...(move.id ? { id: move.id } : {}), ...(move.input ? { input: move.input } : {}) };
                await sleep(2600); const early = await a.post('act', { action: mv }); if (early.status !== 409) P.push(`before any hand-off the agent's own move was answered ${early.status} (co-op: the person decides)`);
                await noOverlap(page, 'a choice with the hand-off button', P);
                const waitH = a.observe(`?wait=1&after=${(await a.observe()).body.at}`); await sleep(120); const t0 = Date.now();
                await btn.click();
                const mine = await Promise.race([waitH, sleep(4000).then(() => null)]); const took = Date.now() - t0;
                if (!mine || mine.status !== 200 || mine.body.may !== 'act' || !(mine.body.observation.handoff && mine.body.observation.handoff.to === 'checker')) P.push(`the hand-off did not reach the waiting agent as its own move (may: ${mine && mine.body ? mine.body.may : 'no answer'})`);
                else if (took > 1000) P.push(`the agent was told of the hand-off ${took} ms after the tap`);
                const has = await until(() => page.evaluate(() => { const b = document.getElementById('handOff'); return !!b && b.classList.contains('handed') && /has this one/.test(b.textContent) && /has this one/.test(document.getElementById('awFeed').textContent); }), 1500);
                if (!has) P.push('after the tap, neither the button nor the window said the agent has this one');
                await shot(page, 'seat-handoff');
                let r = null; for (let k = 0; k < 6; k++) { r = await a.post('act', { action: mv }); if (r.status === 429) { await sleep((r.body.retryInMs || 500) + 40); continue; } break; }
                if (!r || r.status !== 200) P.push(`the agent's move at the choice handed to it was refused (${r ? `${r.status} ${r.body.reason || r.body.error || ''}` : 'no answer'})`);
                else {
                  let tumbled = kind !== 'dice';
                  for (let k = 0; k < 40 && !tumbled; k++) { const d = await page.evaluate(() => { const b = document.querySelector('.choice.die'); return b ? b.classList.contains('thrown') || b.classList.contains('landed') : false; }); if (d) tumbled = true; await sleep(60); }
                  if (!tumbled) P.push('the agent threw the die, and it did not tumble on the person\'s screen');
                  const on = await until(async () => { const st = await seatOf(page); const m = await mode(page); const o = (await a.observe()).body; return st.inStep && m !== 'busy' && o.last && o.last.by === 'checker' && (await devScreen(page)) === o.observation.screen ? o : null; }, 8000, 120);
                  if (!on) { const o = (await a.observe()).body; P.push(`after the agent's move the person's screen is ${await devScreen(page)} (${await mode(page)}) and the agent sees ${o.observation.screen}; last: ${JSON.stringify(o.last)}`); }
                  else {
                    const pk = (await picksOf(page)).pop(); if (pk !== on.last.id) P.push(`the agent's move took "${on.last.id}"; the person's screen has "${pk}"`);
                    // the next choice is the person's again: one choice was handed over, not the seat
                    await toMode(page, 'choice', { limit: 12 }); const nx = (await a.observe()).body; if (nx.observation.type === 'choice' && nx.may !== 'suggest') P.push(`at the next choice the agent may "${nx.may}": one choice was handed over, not the seat`);
                    // and a plain choice handed over the same way: the agent chooses, its option is marked, the screen goes on in step
                    let plain = '';
                    if (nx.observation.type === 'choice' && nx.may === 'suggest' && nx.actions.some((x) => x.type === 'choose') && !(nx.observation.timed > 0)) {
                      await page.waitForSelector('.choices.ready', { timeout: 5000 }).catch(() => {});
                      const b2 = page.locator('#handOff'); const w2 = (await b2.count()) ? (await b2.locator('.handoff-words').textContent()) || '' : '';
                      if (w2 !== 'Let Checker take this one') P.push(`at a plain choice (${nx.observation.screen}) the hand-off button says "${w2}", not "Let Checker take this one"`);
                      else {
                        const c2 = nx.actions.filter((x) => x.type === 'choose').pop(); await b2.click();
                        const mine2 = await until(async () => { const o = (await a.observe()).body; return o.may === 'act' ? o : null; }, 3000, 80);
                        if (!mine2) P.push('a plain choice handed over did not become the agent\'s to take');
                        else {
                          let r2 = null; for (let k = 0; k < 6; k++) { r2 = await a.post('act', { action: { type: 'choose', id: c2.id } }); if (r2.status === 429) { await sleep((r2.body.retryInMs || 500) + 40); continue; } break; }
                          const marked = r2 && r2.status === 200 && await until(() => page.evaluate((id) => { const el = [...document.querySelectorAll('#choices .choice.taken')].find((x) => x.dataset.id === id); return !!el && /Checker chose this/.test(el.dataset.advisor || ''); }, c2.id), 2500, 40);
                          const on2 = r2 && r2.status === 200 && await until(async () => { const st = await seatOf(page); const o = (await a.observe()).body; return st.inStep && (await mode(page)) !== 'busy' && o.last && o.last.by === 'checker' && o.last.id === c2.id && (await devScreen(page)) === o.observation.screen ? o : null; }, 8000, 120);
                          if (!r2 || r2.status !== 200) P.push(`the agent's choice at a plain choice handed to it was refused (${r2 ? `${r2.status} ${r2.body.reason || r2.body.error || ''}` : 'no answer'})`);
                          else if (!marked) P.push(`the agent chose "${c2.id}" and its option was not marked on the person's screen`);
                          else if (!on2) { const o = (await a.observe()).body; P.push(`after the agent's choice the person's screen is ${await devScreen(page)} and the agent sees ${o.observation.screen}`); }
                          else plain = `; then a plain choice (${nx.observation.screen}, "Let Checker take this one"): it chose "${c2.label}", the option was marked "Checker chose this", and the screen went on in step`;
                        }
                      }
                    }
                    const lg = await call('GET', `${a.R}/log`, null, a.H); if (!/HANDED OVER \(you\)/.test((lg.body.lines || []).join('\n'))) P.push('the play log does not show the hand-off');
                    if (!P.length) N.push(`"${want}" under the options at ${ob.observation.screen} (${kind}); before it the agent's own move was refused; a tap told the waiting agent in ${took} ms that the choice was its to take; the button and the window said "Checker has this one"; it ${kind === 'dice' ? 'threw, the die tumbled on the person\'s screen and landed' : 'chose, and the option was marked'}, and the screen went on in step ("${on.last.id}", by checker); the next choice was the person's again${plain}; "Wait for Checker at choices" reached the agent`);
                  }
                }
              }
            }
          } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
          results.push(result('the live seat: a hand-off', { problems: P, notes: N }));
        }
      }

      if (states.timed) { // ── Advice never shows over words still coming; the agent is told how long is left ──
        const P = [], N = [];
        // The saved state goes in the dev sandbox's slot (a run the checks made holds scripted moves; only a sandbox run may).
        // Two screens before the choice, so the agent is seated before the clock is on screen.
        const devSeed = `(() => { try { if (!sessionStorage.getItem('er-seeded-dev')) { localStorage.setItem(${JSON.stringify(keysFor(GAME, 'dev').run)}, ${JSON.stringify(JSON.stringify({ ...states.timed.save, cursor: { ...states.timed.save.cursor, beats: Math.max(0, states.timed.save.cursor.beats - 2) } }))}); sessionStorage.setItem('er-seeded-dev', '1'); } localStorage.setItem(${JSON.stringify(prefs(GAME)('speed'))}, ${JSON.stringify(JSON.stringify('slow'))}); } catch (e) {} })()`;   // slow words: the advice has to wait for them
        const { ctx, page, errors } = await open(browser, DESKTOP, GAME, base, null, { fast: false, motion: 'no-preference', path: '/?dev=1', init: devSeed });
        try {
          await page.locator('#begin').click().catch(() => {}); await sleep(500);
          for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
          await page.waitForFunction(() => !window.everyRoad.typing(), null, { timeout: 30000 }).catch(() => {}); await page.waitForFunction(settledFn, null, { timeout: 20000 }).catch(() => {});
          const a = await sit(page, 'together-human', 'checker', P);
          if (a) {
            // Read on, with the agent waiting, until it is told of the choice: its advice is then sent at once.
            let o = null;
            for (let i = 0; i < 14 && !o; i++) {
              const cur = (await a.observe()).body; if (cur.observation.type === 'choice') { o = cur.observation; break; }
              const w = a.observe(`?wait=1&after=${cur.at}`); if ((await mode(page)) !== 'choice') await page.locator('#panel').click({ position: { x: 40, y: 30 } });   // (the choice is up on the page already: a tap now would only finish its words)
              const r = await Promise.race([w, sleep(2500).then(() => null)]); if (r && r.status === 200 && r.body.observation.type === 'choice') o = r.body.observation;
            }
            if (!o || o.type !== 'choice') P.push('the agent was not told of the choice against the clock');
            else {
              const acts = (await a.observe()).body.actions; const typingAtAdvice = await page.evaluate(() => window.everyRoad.typing());
              await a.post('suggest', { action: acts[0], why: 'Sent while the words were still coming.' }); await sleep(500);
              const early = await page.evaluate(() => ({ typing: window.everyRoad.typing(), advice: window.everyRoad.seat().advice }));
              if (early.typing && early.advice) P.push('the agent\'s advice showed while the words above the choice were still coming');
              await page.waitForFunction(() => !window.everyRoad.typing(), null, { timeout: 30000 }).catch(() => {});
              const late = await until(async () => (await seatOf(page)).advice, 1500);
              if (!late) P.push('the advice did not show once the words were out');
              const left = await until(async () => { const c = (await a.observe()).body.observation; return c.clock === 'running' && c.secondsLeft > 0 ? c : null; }, 3000, 150);
              if (!left) { const c = (await a.observe()).body.observation; const tm = await page.evaluate(() => ({ t: window.everyRoad.timing(), mode: document.getElementById('app').dataset.mode, seat: window.everyRoad.seat() })); P.push(`the agent was not told how long is left on the person's countdown (it was told clock: ${c.clock}, secondsLeft: ${c.secondsLeft}, at a ${c.type} on ${c.screen}; the page: ${JSON.stringify(tm)})`); }
              else if (!P.length) N.push(`advice sent ${typingAtAdvice && early.typing ? 'while the words were still coming waited for them' : `at the choice (words coming when it was sent: ${typingAtAdvice}; half a second later: ${early.typing})`}, then showed with the options; the agent was told ${left.secondsLeft} s were left of a ${left.timed} s choice`);
            }
          }
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        results.push(result('the live seat: advice waits for the words, and the clock is told', { problems: P, notes: N }));
      }

      { // ── Agent drives: the agent plays, the person's screen follows, and what it says shows ──
        const P = [], N = [];
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1' });
        await page.locator('#begin').click().catch(() => {}); await sleep(600);
        for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
        try {
          const a = await sit(page, 'watch', 'driver', P);
          if (a) {
            let ob = (await a.observe()).body; const from = await devScreen(page);
            if (ob.may !== 'act' || !ob.actions.length) P.push(`in its own seat the agent has no move (may: ${ob.may})`);
            let moved = 0;
            for (let i = 0; i < 12 && moved < 2; i++) { const r = await a.post('act', { action: ob.actions[0] }); if (r.status === 429) { await sleep(r.body.retryInMs + 30); continue; } if (r.status !== 200) { P.push(`the agent's move was refused (${r.status} ${r.body.reason || r.body.error || ''})`); break; } moved++; ob = (await a.observe()).body; if (!ob.actions.length) break; }
            const follows = await until(async () => { const scr = await devScreen(page); return scr && scr === ob.observation.screen && scr !== from ? scr : null; }, 4000, 120);
            if (!follows) P.push(`the agent moved to ${ob.observation.screen}; the person's screen stayed on ${await devScreen(page)}`);
            await a.post('say', { text: 'I will read on.' });
            const said = await until(() => page.evaluate(() => /I will read on\./.test(document.getElementById('awFeed').textContent)), 1500);
            if (!said) P.push('what the driving agent said did not show in its window');
            if (await page.evaluate(() => { const m = document.getElementById('more'); return !!m && getComputedStyle(m).display !== 'none' && m.classList.contains('on'); })) P.push('Continue is offered while the agent drives');
            await noOverlap(page, 'agent drives', P); await shot(page, 'seat-drives');
            await page.locator('#awMain').click(); await page.locator('#seatBack').click(); await page.waitForSelector('#agentwin', { state: 'hidden', timeout: 6000 }).catch(() => P.push('Take the seat back did not take it back'));
            if (!P.length) N.push(`the agent read on from ${from} to ${follows}; the person's screen followed it and showed what it said`);
          }
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        results.push(result('the live seat: agent drives', { problems: P, notes: N }));
      }

      { // ── A chat agent (2026-11-17): quiet is kept, the window says so; a stale answer is dropped; a seat that ended says why ──
        // The door's own times are shortened for the check (it cannot wait forty seconds, or half an hour): an agent counts
        // as listening for 2.5 s, and a seat is let go after 12 s of silence. The unit tests hold the real numbers.
        const P = [], N = []; const was = { live: LIVE.liveMs, quiet: LIVE.quietMs }; LIVE.liveMs = 2500; LIVE.quietMs = 12000;
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1' });
        await page.locator('#begin').click().catch(() => {}); await sleep(600);
        for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
        try {
          const a = await sit(page, 'together-human', 'Chatter', P);
          if (a) {
            // 1. It calls once and goes quiet. The window keeps it seated and says when it was last heard, in plain words.
            const hint = await until(() => page.evaluate(() => { const f = document.getElementById('awFeed').textContent; return /still seated, between turns \(last heard/.test(f) ? f : ''; }), 8000, 150);
            if (!hint) P.push(`a quiet agent's window never said it is still seated (it says: "${await page.evaluate(() => document.getElementById('awFeed').textContent)}")`);
            else if (!/Chatter is still seated, between turns \(last heard [^)]+\)\. It sees where you are, and anything you said, when it next checks in\./.test(hint)) P.push(`the quiet agent's window says "${hint}"`);
            // Between turns (2026-11-18): a chat agent's dot stays solid, not the hollow "away" of an agent that has dropped.
            const dot = await page.evaluate(() => { const w = document.getElementById('agentwin'), d = w.querySelector('.aw-dot'), cs = d && getComputedStyle(d); return { away: w.classList.contains('away'), turns: w.classList.contains('turns'), fill: cs ? cs.backgroundColor : '' }; });
            if (dot.away || !dot.turns || /rgba\(0, 0, 0, 0\)|transparent/.test(dot.fill)) P.push(`a chat agent between turns shows the hollow "away" dot (away ${dot.away}, turns ${dot.turns}, fill ${dot.fill})`);
            const wholeWin = await page.evaluate(() => document.getElementById('agentwin').textContent);
            if (/not watching just now|is away/i.test(wholeWin)) P.push(`the window still talks as if the agent had gone ("${wholeWin.slice(0, 90)}")`);
            const top = await page.evaluate(() => document.getElementById('awMode').textContent); if (!/^between turns · last heard /.test(top)) P.push(`the window's top line says "${top}", not "between turns" and when the agent was last heard`);
            if ((await seatOf(page)).seated !== true) P.push('a quiet agent lost its seat');
            // A nudge to a chat agent holds the screen for it (0.0.27): "Waiting for Chatter: tell it in your chat", a line
            // to copy into that chat, and Skip. Continue waits; the agent's next look has the nudge; its line lets the screen go.
            if (!(await seatOf(page)).chat) P.push('an agent that only looks (never a held wait) is not taken for a chat agent');
            const heldAt = await devScreen(page);
            await page.locator('#awNudge').click(); await sleep(500);
            const hs = await page.evaluate(() => { const w = document.getElementById('agentwin'); const h = document.getElementById('awHold'); return { holding: w.classList.contains('holding'), shown: !!h && getComputedStyle(h).display !== 'none', words: (document.getElementById('awHoldWords') || {}).textContent || '', copy: !!document.getElementById('awHoldCopy'), skip: !!document.getElementById('awHoldSkip') }; });
            if (!hs.holding || !hs.shown) P.push('a nudge to a chat agent did not hold the screen for it');
            else if (!/^Waiting for Chatter: tell it in your chat\./.test(hs.words) || !hs.copy || !hs.skip) P.push(`the hold says "${hs.words}" (copy ${hs.copy}, skip ${hs.skip})`);
            await noOverlap(page, 'held for a chat agent', P); await shot(page, 'seat-hold-nudge');
            await page.locator('#awHoldCopy').click(); await sleep(300);
            const copied = await page.evaluate(() => [document.getElementById('awHoldCopy').textContent, document.getElementById('awHoldWords').textContent].join(' | '));
            if (!/Copied|Your turn: look at my screen/.test(copied)) P.push(`the copy button gave nothing to paste ("${copied}")`);
            await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(700);
            if ((await devScreen(page)) !== heldAt) P.push(`Continue went on (${heldAt} → ${await devScreen(page)}) while the screen was held for the chat agent`);
            const look = (await a.observe()).body; if (!look.nudge) P.push('the agent\'s next look does not carry the nudge that waited for it');
            await a.post('say', { text: 'Read on, I am with you.' });
            const freed = await until(() => page.evaluate(() => !document.getElementById('agentwin').classList.contains('holding')), 5000, 150);
            if (!freed) P.push('the chat agent\'s line did not let the held screen go');
            else N.push(`a nudge to a chat agent held ${heldAt}: "${hs.words}", a line to copy, Skip; Continue waited; the agent's line let it go`);
            // Skip lets the screen go without the agent.
            await sleep(2700); await page.locator('#awNudge').click(); await sleep(500);
            if (!(await page.evaluate(() => document.getElementById('agentwin').classList.contains('holding')))) P.push('a second nudge did not hold');
            await page.locator('#awHoldSkip').click(); await sleep(300);
            if (await page.evaluate(() => document.getElementById('agentwin').classList.contains('holding'))) P.push('Skip did not let the held screen go');
            await a.observe();   // (the agent looks, as a chat agent does on its next turn)
            await page.locator('#awMain').click(); await page.waitForSelector('#agentSheet', { timeout: 3000 }).catch(() => {});
            await page.locator('#awReply').fill('Are you there?').catch(() => {}); await page.locator('#awSend').click().catch(() => {}); await sleep(500);
            await page.locator('#awClose').click().catch(() => {}); await sleep(200);
            const look2 = (await a.observe()).body; if (!look2.talk.some((x) => /Are you there\?/.test(x.text))) P.push('what the person asked a quiet agent is not in its talk thread when it next looks');
            else N.push('a quiet agent kept its seat; the window said so and when it was last heard; a nudge and a question waited for it and were in its next look');
            // 2. A stale answer is dropped. The person's screen asks the held run where it stands; the answer is held back
            // (it is a press out of date by the time it arrives) while the person presses Continue; then it is let through.
            await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {});
            const replays = () => page.evaluate(() => (window.__starts || []).filter((x) => /resume/.test(x.opts)).length);   // the dev sandbox logs every time the seat re-played the screen
            const before = await devScreen(page), r0 = await replays(); let release = null; const gate = new Promise((r) => { release = r; }); let held = 0;
            await page.route('**/agent/v1/runs/*/follow*', async (route) => {
              if (held || route.request().method() !== 'GET' || /after=0(&|$)/.test(route.request().url())) { await route.continue(); return; }
              held++; const real = await route.fetch(); await gate; await route.fulfill({ response: real });   // computed now, delivered later
            });
            await until(() => held, 6000, 100);
            if (!held) P.push('the person\'s screen made no request to the held run to hold back');
            else {
              await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(120);
              await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(900);   // forward, and the moves have gone to the held run
              const ahead = await devScreen(page); release(); await sleep(1500);
              const after = await devScreen(page), r1 = await replays();
              if (ahead === before) N.push('(Continue did not move the screen on: the stale answer could not be told from a flip)');
              else if (after !== ahead) P.push(`an out-of-date answer about the held run took the screen from ${ahead} back to ${after}`);
              else if (r1 > r0) P.push(`an out-of-date answer about the held run (asked before two presses of Continue, arrived after them) made the screen re-play itself ${r1 - r0} time(s): the words and the voice start over`);
              else N.push(`an answer about the held run that was asked before two presses of Continue (${before} → ${ahead}) arrived after them and was dropped: the screen stayed on ${after} and was not re-played`);
            }
            await page.unroute('**/agent/v1/runs/*/follow*').catch(() => {}); release && release();
            // 2b. A hand-off to a chat agent holds the choice for it: the options wait; its move lets the screen go on. Then a
            // line it sends about that choice, after the person has moved on, shows as "about <screen>: …".
            await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {});
            for (let i = 0; i < 40 && !(await page.locator('#handOff').count()); i++) { await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(650); }
            if (!(await page.locator('#handOff').count())) N.push('(no choice that can be handed over was reached: the hand-off hold was not checked)');
            else {
              await sleep(500); const choiceAt = await devScreen(page);
              await page.locator('#handOff').click(); await sleep(600);
              const hw = await page.evaluate(() => ({ holding: document.getElementById('agentwin').classList.contains('holding'), words: (document.getElementById('awHoldWords') || {}).textContent || '', inert: !!document.getElementById('choicebox') && document.getElementById('choicebox').inert }));
              if (!hw.holding) P.push(`a hand-off to a chat agent at ${choiceAt} did not hold the choice for it`);
              else if (!/^Waiting for Chatter: tell it in your chat\./.test(hw.words) || !hw.inert) P.push(`the hand-off hold says "${hw.words}" (options held: ${hw.inert})`);
              await noOverlap(page, 'a hand-off held for a chat agent', P); await shot(page, 'seat-hold-handoff');
              const first = page.locator('#choices .choice').first(); if (await first.count()) { await first.click({ force: true }).catch(() => {}); await sleep(500); }
              if ((await devScreen(page)) !== choiceAt) P.push(`an option was taken (${choiceAt} → ${await devScreen(page)}) while the choice was held for the chat agent`);
              const ob = (await a.observe()).body; const mv = ob.may === 'act' ? (ob.actions.find((x) => x.type === 'choose' || x.type === 'play') || ob.actions[0]) : null;
              if (!mv) P.push(`the agent was handed the choice and may not act (may: ${ob.may})`);
              else {
                let r = await a.post('act', { action: mv }); if (r.status === 429) { await sleep(r.body.retryInMs + 50); r = await a.post('act', { action: mv }); }
                if (r.status !== 200) P.push(`the agent's move on the handed choice was refused (${r.status} ${r.body.reason || r.body.error || ''})`);
                const goneOn = await until(async () => { const held = await page.evaluate(() => document.getElementById('agentwin').classList.contains('holding')); const at = await devScreen(page); return !held && at !== choiceAt ? at : null; }, 8000, 150);
                if (!goneOn) P.push('the chat agent took the handed choice and the person\'s screen stayed held');
                else {
                  N.push(`a hand-off to a chat agent held ${choiceAt} (options held); its move let the screen go on to ${goneOn}`);
                  await sleep(1700); const said = await a.post('say', { text: 'That was the one I wanted.', screen: choiceAt });
                  if (!said.body.late) P.push(`a line about ${choiceAt}, sent once the person was on ${goneOn}, was not marked late (${said.status})`);
                  const lateShown = await until(() => page.evaluate((at) => document.getElementById('awFeed').textContent.includes(`about ${at}: That was the one I wanted.`), choiceAt), 5000, 150);
                  if (!lateShown) P.push(`the late line does not show as "about ${choiceAt}: …" (the window says "${await page.evaluate(() => document.getElementById('awFeed').textContent)}")`);
                  else N.push(`a late line shows as "about ${choiceAt}: That was the one I wanted."`);
                }
              }
            }
            // 3. It leaves: the person's window goes, and Settings says why, until a new seat.
            const left = await a.post('leave', {}); if (left.status !== 200 || left.body.ended !== 'left') P.push(`leave was answered ${left.status} ${JSON.stringify(left.body).slice(0, 100)}`);
            if (!(await page.waitForSelector('#agentwin', { state: 'hidden', timeout: 6000 }).then(() => true, () => false))) P.push('the agent left and its window stayed');
            await page.locator('#settingsBtn').click(); await sleep(300);
            const row = await page.locator('#setSeat').textContent(); if (!/Chatter left the seat/.test(row || '')) P.push(`Settings says "${row}" after the agent left, not that Chatter left the seat`);
            else N.push(`after the agent left, Settings says "${row}"`);
            const gone = await a.observe(); if (gone.status !== 403 || gone.body.ended !== 'left') P.push(`the key of an agent that left was answered ${gone.status} ${JSON.stringify(gone.body).slice(0, 100)}`);
            await page.keyboard.press('Escape').catch(() => {}); await sleep(200);
            // 4. A seat that stays quiet is let go after the door's time, and Settings says so.
            const b = await sit(page, 'together-human', 'Sleeper', P);
            if (b) {
              // A live agent (its last call a held wait) that stops calling shows away, the hollow dot: that one has dropped.
              await b.observe('?wait=1&hold=0.3');
              const hollow = await until(() => page.evaluate(() => { const w = document.getElementById('agentwin'); return w.classList.contains('away') && !w.classList.contains('turns'); }), 6000, 200);
              if (!hollow) P.push('a listening agent that stopped calling did not show away (the hollow dot)'); else N.push('a listening agent that stopped calling shows away (hollow); a chat agent between turns keeps a solid dot');
              const letGo = await until(async () => !(await seatOf(page)).seated, 20000, 300);
              if (!letGo) P.push('an agent that said nothing for the quiet time was still seated after twice that');
              else {
                await page.locator('#settingsBtn').click().catch(() => {}); await sleep(300);
                const row2 = await page.locator('#setSeat').textContent(); if (!/Sleeper was let go after [\d.]+ minutes with no word/.test(row2 || '')) P.push(`Settings says "${row2}" after a quiet seat was let go`);
                else N.push(`a quiet seat was let go and Settings says "${row2}"`);
                const old = await b.observe(); if (old.status !== 403 || old.body.ended !== 'quiet') P.push(`the quiet agent's key was answered ${old.status} ${JSON.stringify(old.body).slice(0, 100)}`);
              }
            }
          }
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { LIVE.liveMs = was.live; LIVE.quietMs = was.quiet; allErrors.push(...errors); await ctx.close(); }
        results.push(result('the live seat: a chat agent, a stale answer, a seat that ends', { problems: P, notes: N }));
      }

      { // ── A connector link (0.0.29): one paste into a chat app seats its agent; leaving ends the link ──
        const P = [], N = [];
        const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1' });
        await page.locator('#begin').click().catch(() => {}); await sleep(600);
        for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
        const rpc = async (link, method, params = {}) => { const r = await fetch(link, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': method, ...(method === 'tools/call' ? { 'mcp-name': params.name } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } } }) }); return { status: r.status, body: await r.json().catch(() => null) }; };
        try {
          await page.locator('#settingsBtn').click(); await sleep(250); await page.locator('#setSeat').click(); await sleep(250);
          await page.locator('.seat-mode[data-mode="together-human"]').click().catch(() => {}); await page.locator('#seatGo').click();
          await page.waitForSelector('#seatCode', { timeout: 6000 }).catch(() => P.push('Show a code gave no code'));
          if (!(await page.locator('#seatLinks').count())) P.push('the code screen offers no connector link');
          else {
            const steps = {};
            for (const app of ['chatgpt', 'claude-code', 'claude']) {   // claude last: its link is the one used
              const before = await page.evaluate(() => (document.getElementById('seatLinkUrl') || {}).textContent || '');
              await page.locator(`#seatLinks button[data-app="${app}"]`).click();
              await until(() => page.evaluate((b) => { const u = document.getElementById('seatLinkUrl'); return !!u && u.textContent !== b; }, before), 4000, 100);
              steps[app] = await page.evaluate(() => (document.getElementById('seatLinkSteps') || {}).textContent || '');
            }
            if (!/Customize[\s\S]*Add custom connector[\s\S]*No sign in[\s\S]*Connectors/.test(steps.claude)) P.push(`the claude.ai steps read "${steps.claude.slice(0, 140)}"`);
            if (!/Developer mode[\s\S]*Create[\s\S]*No authentication/.test(steps.chatgpt)) P.push(`the ChatGPT steps read "${steps.chatgpt.slice(0, 140)}"`);
            if (!/claude mcp add --transport http \S+ https?:\/\/\S+\/agent\/mcp\/c\//.test(steps['claude-code'])) P.push(`the Claude Code steps read "${steps['claude-code'].slice(0, 160)}"`);
            const link = await page.evaluate(() => document.getElementById('seatLinkUrl').textContent);
            if (!/\/agent\/mcp\/c\/[A-Za-z0-9_-]{40,64}$/.test(link)) P.push(`the link reads "${link}"`);
            await shot(page, 'seat-link');
            await page.keyboard.press('Escape').catch(() => {}); await page.evaluate(() => { for (const b of document.querySelectorAll('.sheet:not([hidden]) #setClose, .sheet:not([hidden]) .sheet-btn')) if (/Cancel|Back to the story/.test(b.textContent)) b.click(); }); await sleep(300);
            // a chat app adds the connector (tools/list): no one sits yet. Its model looks: it sits down, named for the app.
            const list = await rpc(link, 'tools/list'); if (!(list.body && list.body.result && list.body.result.tools.length === 9)) P.push(`tools/list over the link: ${list.status}`);
            if ((await seatOf(page)).seated) P.push('the agent sat down when the app only listed the tools');
            const look = await rpc(link, 'tools/call', { name: 'look', arguments: {} });
            if (!(look.body && look.body.result && !look.body.result.isError)) P.push(`a look over the link: ${JSON.stringify(look.body).slice(0, 160)}`);
            const shown = await until(async () => { const st = await seatOf(page); return st.seated && st.name === 'Claude' ? st : null; }, 8000, 200);
            if (!shown) P.push(`the person's screen never showed Claude seated (${JSON.stringify(await seatOf(page)).slice(0, 120)})`);
            await sleep(1600); await rpc(link, 'tools/call', { name: 'say', arguments: { text: 'Here, through the link.' } });
            if (!(await until(() => page.evaluate(() => /Here, through the link\./.test(document.getElementById('awFeed').textContent)), 5000, 150))) P.push('what the agent said over the link did not show in its window');
            const left = await rpc(link, 'tools/call', { name: 'leave', arguments: {} }); if (!(left.body && left.body.result && !left.body.result.isError)) P.push('leave over the link was refused');
            if (!(await page.waitForSelector('#agentwin', { state: 'hidden', timeout: 6000 }).then(() => true, () => false))) P.push('the agent left over the link and its window stayed');
            const dead = await rpc(link, 'tools/call', { name: 'look', arguments: {} }); if (!(dead.body && dead.body.result && dead.body.result.isError && /link has ended/.test(dead.body.result.content[0].text))) P.push(`the link still works after the agent left (${JSON.stringify(dead.body).slice(0, 120)})`);
            if (!P.length) N.push('the code screen made links for claude.ai, ChatGPT and Claude Code, each with its steps; tools/list seated no one; the first look sat Claude down; its line showed; leave ended the seat and the link');
          }
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        results.push(result('the live seat: a connector link', { problems: P, notes: N }));
      }

      // ── The seat across a chapter's end (0.0.30): the agent stays seated into the next chapter with the same key, and an
      // agent that leaves just as the person goes on does not make the next chapter's first screen start over ──
      if (contents.chapters.length > 1) {
        const P = [], N = [];
        for (const race of [false, true]) {
          const { ctx, page, errors } = await open(browser, PHONE, GAME, base, null, { fast: true, path: '/?dev=1' });
          try {
            await page.locator('#begin').click().catch(() => {}); await sleep(600);
            const a = await sit(page, 'together-human', race ? 'Leaver' : 'Stayer', P);
            if (!a) throw new Error('no seat');
            await playToEnd(page);
            const end = (await a.observe()).body.observation;
            if (!end || end.type !== 'end' || end.continues !== true || !end.next) P.push(`the end card told the agent ${JSON.stringify(end && { type: end.type, continues: end.continues, next: end.next }).slice(0, 120)}`);
            const r0 = await page.evaluate(() => (window.__starts || []).length);
            if (race) { const lp = a.post('leave', {}); await page.locator('#nextChapter').click(); await lp; } else await page.locator('#nextChapter').click();
            for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await sleep(500); await page.mouse.click(20, 20); }
            await sleep(3500);
            const r1 = await page.evaluate(() => (window.__starts || []).slice(0).map((x) => x.opts));
            const replays = r1.slice(r0).filter((o) => /resume/.test(o)).length;
            const at = await devScreen(page);
            if (!/^2·/.test(at)) P.push(`${race ? 'the leave' : 'the stay'}: the screen is on ${at}, not Chapter 2`);
            if (replays) P.push(`${race ? 'an agent leaving as the person went on' : 'going on into Chapter 2 with an agent seated'} re-played the screen ${replays} time(s): Chapter 2's words started over`);
            if (!race) { const o2 = await a.observe(); if (o2.status !== 200 || !/^2·/.test(o2.body.observation.screen)) P.push(`the agent was not seated in Chapter 2 with the same key (${o2.status})`); else N.push(`the agent stayed seated into Chapter 2 (${o2.body.observation.screen}) with the same key; the end card said continues: true, next ${end.next.id}`); }
            else if (!replays) N.push('an agent that left just as the person went on into Chapter 2 made no re-play');
          } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        }
        results.push(result('the live seat: across a chapter\'s end', { problems: P, notes: N }));
      }

      // ── Settings and the sound button on every screen (0.0.30, from a Storm Night play: none on the end screen, so no
      // way to turn the sound off), and the sound let go at a chapter's end, back for what comes next ──
      for (const vp of [PHONE, DESKTOP]) {
        const P = [], N = [];
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: true, path: '/' });
        const bar = async (where) => {
          const s = await page.evaluate(() => { const out = {}; for (const id of ['settingsBtn', 'muteBtn']) { const b = document.getElementById(id); if (!b) { out[id] = 'missing'; continue; } const r = b.getBoundingClientRect(), cs = getComputedStyle(b); if (!r.width || cs.display === 'none' || cs.visibility === 'hidden') { out[id] = 'hidden'; continue; } if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) { out[id] = 'off the screen'; continue; } const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); out[id] = top && (top === b || b.contains(top)) ? 'ok' : `under ${top ? (top.id ? '#' + top.id : top.className) : 'nothing'}`; } return { ...out, timed: document.getElementById('app').dataset.timed }; });
          for (const id of ['settingsBtn', 'muteBtn']) if (s[id] !== 'ok') P.push(`${vp.name}, ${where}: the ${id === 'muteBtn' ? 'sound button' : 'Settings button'} is ${s[id]}`);
          if (s.settingsBtn !== 'ok') return false;
          await page.locator('#settingsBtn').click(); await sleep(350);
          const o = await page.evaluate(() => { const sh = document.getElementById('settings'), c = document.getElementById('setClose'); if (!sh || sh.hidden || !c) return 'did not open'; const r = c.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t && (t === c || c.contains(t)) ? '' : 'opened under something'; });
          if (o) P.push(`${vp.name}, ${where}: Settings ${o}`);
          await page.locator('#setClose').click().catch(() => {}); await sleep(250); return !o;
        };
        try {
          await page.waitForFunction(() => !document.getElementById('begin').disabled, null, { timeout: 8000 }).catch(() => {});
          await bar('the title');   // (0.0.33: the title had no bar)
          await page.locator('#begin').click(); await sleep(700);
          for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
          await bar('the story');
          // the lock screen or an earbud: one press pauses, one plays
          await page.evaluate(() => window.everyRoad.remote('pause')); await sleep(200);
          const pz = await page.evaluate(() => ({ a: window.everyRoad.audio(), pressed: document.getElementById('muteBtn').getAttribute('aria-pressed') }));
          await page.evaluate(() => window.everyRoad.remote('play')); await sleep(200);
          const pl = await page.evaluate(() => ({ a: window.everyRoad.audio(), pressed: document.getElementById('muteBtn').getAttribute('aria-pressed') }));
          if (!pz.a.muted || pz.pressed !== 'true' || pl.a.muted || pl.pressed !== 'false') P.push(`${vp.name}: a remote pause and play did not work the sound button (pause: muted ${pz.a.muted}, button ${pz.pressed}; play: muted ${pl.a.muted}, button ${pl.pressed})`);
          else N.push(`${vp.name}: an earbud's pause and play work the sound button (media session ${pl.a.session})`);
          // the code screen and the seat's window
          await page.locator('#settingsBtn').click(); await sleep(250); await page.locator('#setSeat').click(); await sleep(250);
          await page.locator('.seat-mode[data-mode="together-human"]').click().catch(() => {}); await page.locator('#seatGo').click();
          const code = await page.waitForSelector('#seatCode', { timeout: 6000 }).then((h) => h.textContent(), () => '');
          const copies = await page.evaluate(() => ['seatCopyCode', 'seatCopyTell'].map((id) => !!document.getElementById(id)));
          if (copies.includes(false)) P.push(`${vp.name}: the code screen has no Copy for ${copies[0] ? '"Tell your agent"' : 'the code'}`);
          await bar('the code screen');
          const pr = await call('POST', '/agent/v1/pair', { code, agent: 'Barkeep' }); const H = { 'x-agent-key': pr.body.key }; await call('GET', `/agent/v1/runs/${pr.body.run}/observe`, null, H);
          await page.waitForSelector('#agentwin:not([hidden])', { timeout: 6000 }).catch(() => P.push(`${vp.name}: the agent's window never came`));
          await page.evaluate(() => { for (const b of document.querySelectorAll('.sheet:not([hidden]) .sheet-btn')) if (/Cancel|Back to the story/.test(b.textContent)) b.click(); }); await sleep(300);
          await call('POST', `/agent/v1/runs/${pr.body.run}/say`, { text: 'Pick me up a lantern.' }, H); await sleep(600);
          await page.locator('#awMain').click(); await sleep(400);
          const sel = await page.evaluate(() => { const l = document.querySelector('#agentSheet .aw-line'); return l ? getComputedStyle(l).userSelect || getComputedStyle(l).webkitUserSelect : 'no line'; });
          if (!/text|auto/.test(sel)) P.push(`${vp.name}: the seat panel's lines cannot be selected (${sel})`);
          await bar('the seat panel');
          await page.evaluate(() => { const c = document.getElementById('awClose'); if (c) c.click(); }); await sleep(200);
          // the end card, and the sound let go
          await playToEnd(page);
          await bar('the end card');
          await sleep(3300);
          const let0 = await page.evaluate(() => window.everyRoad.audio());
          if (!let0.released || let0.ctx !== 'suspended' || let0.session !== 'none') P.push(`${vp.name}: at the end card the sound was not let go (released ${let0.released}, context ${let0.ctx}, media session ${let0.session})`);
          else N.push(`${vp.name}: at the end card the music faded and the sound let go (context suspended, no media session)`);
          // the replay notice and the side trip
          await page.locator('#again').click(); await sleep(400);
          await bar('the replay notice');
          await page.locator('#again').click().catch(() => {}); await sleep(300); await page.locator('#noticeGo').click().catch(() => {}); await sleep(2200);
          for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
          const st = await page.evaluate(() => ({ side: window.everyRoad.side ? window.everyRoad.side() : null, mode: document.getElementById('app').dataset.mode, end: !document.getElementById('end').hidden, win: !document.getElementById('agentwin').hidden }));
          if (st.end || st.mode === 'end') P.push(`${vp.name}: the side trip bounced back to the end card (an agent seated)`);
          if (st.win) P.push(`${vp.name}: the agent's window is up over a side trip`);
          await bar('the side trip');
          await tapPanel(page); await sleep(1800);
          const back = await page.evaluate(() => window.everyRoad.audio());
          if (back.released) P.push(`${vp.name}: the side trip did not take the sound back`);
          if (!P.length) N.push(`${vp.name}: Settings and the sound button on top and working on the story, the code screen, the seat panel, the end card, the replay notice and the side trip; the seat waited in the saved run`);
        } catch (e) { P.push(`${vp.name}: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
        results.push(result(`settings and sound on every screen ${vp.name}`, { problems: P, notes: N }));
      }
    } else if (run('seat')) results.push(result('the live seat', { notes: ['outside agents are off for this story: no seat to check'] }));

    // Narration (0.0.20; engine/ui/narration.js): where the story has a recorded voice. The opening read in it, as a
    // reader with sound on hears it: the voice starts with the screen and the words come in with it; the music and the
    // place's sounds step back while it speaks and come back after; a tap that moves on stops it at once; reduced
    // motion puts the words up at once and the voice still reads; Settings has Narration, Voice volume and Music
    // volume and nothing more; sound off silences it; nothing of it is fetched before the first tap; a seated agent is
    // told when a line is being read aloud, and nothing waits for the voice.
    const narrCfg = narrationOf(config);
    const narrVoice = narrCfg ? (narrCfg.voice || (narrCfg.samples && narrCfg.samples.voices[0]) || '') : '';
    const narrMf = narrVoice ? join(root, 'public', narrCfg.base, manifestPath(narrVoice, contents.chapters[0].id)) : '';
    if (run('narration') && narrVoice && existsSync(narrMf)) {
      const P = [], N = []; const clips = JSON.parse(readFileSync(narrMf, 'utf8')).clips || {};
      const firstScreen = (Object.values(clips)[0] || {}).screen || '';
      // Playwright's WebKit is the open-source build: an <audio> element there has no AAC (play() is refused:
      // NotSupportedError), where Safari has it. So for the voice speed step WebKit is served the same clips as WAV
      // (macOS afconvert), and its pitch-keeping element is tested for real; the buffer path decodes WAV the same way.
      // (As the sister game's own speed check does. With no afconvert there is no WAV, and the step says so.)
      let wavDir = null;
      const wavOk = engine === 'webkit' && (() => { try { execFileSync('afconvert', ['-h'], { stdio: 'ignore' }); return true; } catch (e) { return e.status !== undefined && e.code !== 'ENOENT'; } })();
      const wavRoute = async (page) => {
        wavDir = wavDir || mkdtempSync(join(tmpdir(), 'every-road-wav-'));
        await page.route(/\/sound\/narration\/.+\.m4a/, async (route) => {
          const key = route.request().url().replace(/[^0-9a-z]/gi, '_').slice(-80), out = join(wavDir, `${key}.wav`);
          if (!existsSync(out)) { const r = await route.fetch(); const src = join(wavDir, `${key}.m4a`); writeFileSync(src, await r.body()); execFileSync('afconvert', ['-f', 'WAVE', '-d', 'LEI16', src, out]); }
          await route.fulfill({ status: 200, contentType: 'audio/wav', body: readFileSync(out) });
        });
      };
      const narrOpen = async ({ reduced = false, path = `/?voice=${narrVoice}&go=listen`, wav = false } = {}) => {
        const ctx = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
        const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
        if (wav && wavOk) await wavRoute(page);
        page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url().replace(base, '')}`); });
        const reqs = []; page.on('request', (r) => { if (/\/sound\/narration\//.test(r.url())) reqs.push(r.url().replace(base, '')); });
        await page.goto(base + path, { waitUntil: 'load' }); await sleep(900);
        return { ctx, page, errors, reqs };
      };
      const st = (page) => page.evaluate(() => ({ n: window.everyRoad.narration(), m: window.everyRoad.meter(), screen: window.everyRoad.screen(), typing: window.everyRoad.typing(), text: document.getElementById('text').innerText.replace(/\s+/g, ' ').trim() }));
      const med = (a) => { const s = a.filter((x) => Number.isFinite(x) && x > -100).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
      const until = async (fn, ms = 2500, every = 60) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(every); } };
      // 1. The opening, motion on.
      {
        const { ctx, page, errors, reqs } = await narrOpen();
        try {
          if (reqs.length) P.push(`${reqs.length} narration file(s) fetched before any tap`);
          const startBtn = page.getByRole('button', { name: 'Start' });
          if (!(await startBtn.count())) P.push('the voice samples\' "Hear it in the story" link (?go=listen) did not offer to start');
          else {
            await startBtn.click();
            const t0 = Date.now(); let spokeAt = null; const during = [], text = [];
            while (Date.now() - t0 < 12000) {
              const s = await st(page);
              if (s.n.speaking && spokeAt === null) spokeAt = Date.now() - t0;
              if (s.n.speaking && s.m && s.m.voice > -50) { during.push(s.m); text.push(s.text.length); }
              if (spokeAt !== null && !s.n.playing && !s.typing) break;
              await sleep(100);
            }
            const s1 = await st(page);
            if (spokeAt === null) P.push(`the voice did not start on ${firstScreen} within 12 s (spoken ${s1.n.spoken}, late ${s1.n.late}, lists ${s1.n.lists.join(' ')})`);
            else {
              if (spokeAt > 2500) P.push(`the voice started ${spokeAt} ms after Start (2500 at most)`);
              if (s1.screen !== firstScreen) P.push(`the first screen read was ${s1.screen}, not ${firstScreen}`);
              // the words come in with the voice: still coming while it speaks, all there after
              const grew = text.length > 6 && text[Math.floor(text.length / 2)] > text[0] && text[0] < s1.text.length;
              if (!grew) P.push('the words did not come in with the voice (they were all there from the start, or did not move)');
              if (s1.typing) P.push('the voice finished and the words were still not all up');
              // the mix: the voice leads the ducked music, and the music comes back after
              await sleep(2600); const after = []; for (let i = 0; i < 15; i++) { const s = await st(page); if (s.m && !s.n.speaking) after.push(s.m); await sleep(100); }
              const voice = med(during.map((m) => m.voice)), bedUnder = med(during.map((m) => m.music)), bedAfter = med(after.map((m) => m.music));
              const gainUnder = med(during.map((m) => m.bedGain)), gainAfter = med(after.map((m) => m.bedGain));
              if (!(gainUnder <= 0.45)) P.push(`while the voice spoke the beds stayed at ${gainUnder} of their level (they step back to 0.4)`);
              if (!(gainAfter >= 0.95)) P.push(`after the voice the beds came back only to ${gainAfter} of their level`);
              if (voice !== null && bedUnder !== null && voice - bedUnder < 12) P.push(`the voice leads the music by only ${(voice - bedUnder).toFixed(1)} dB while it speaks (12 at least)`);
              N.push(`the opening in voice "${narrVoice}": the voice started ${spokeAt} ms after Start on ${firstScreen}, the words came in with it; the voice ${voice === null ? '?' : voice.toFixed(1)} dBFS over the music ${bedUnder === null ? '(silent)' : `${bedUnder.toFixed(1)} dBFS`} while it spoke (beds at ${gainUnder}), the music back to ${bedAfter === null ? '?' : `${bedAfter.toFixed(1)} dBFS`} (beds at ${gainAfter}) after`);
              // a tap that moves on stops the voice at once: the next screen, the one after it read from its start
              const s2 = await st(page);
              if ((await mode(page)) === 'choice') N.push(`(${firstScreen} goes straight to its choice: there is no line to move on to with a tap)`);   // a picture book that opens on its first question
              else {
              await tapPanel(page);   // on to the next screen
              await page.waitForFunction(() => window.everyRoad.narration().speaking && window.everyRoad.narration().at > 700, null, { timeout: 6000 }).catch(() => {});
              const mid = await st(page);
              if (!mid.n.speaking) P.push(`on ${mid.screen} the voice did not start (spoken ${mid.n.spoken}, late ${mid.n.late})`);
              await tapPanel(page); await sleep(60); await tapPanel(page); await sleep(160);   // the words, then on
              const nx = await st(page);
              if (nx.screen === mid.screen) N.push(`(two taps did not move on from ${mid.screen})`);
              else if (nx.n.speaking && nx.n.at > 400) P.push(`after moving on from ${mid.screen} to ${nx.screen} the voice is ${nx.n.at} ms into a clip: the old one went on`);
              else N.push(`moving on from ${mid.screen} (${mid.n.at} ms into a line) stopped its voice at once; ${nx.screen} ${nx.n.speaking ? 'started its own from the top' : 'is quiet'}`);
              }
              void s2;
            }
          }
          // Settings: three plain rows, and no "all at once"
          await page.locator('#settingsBtn').click(); await sleep(250);
          const rows = await page.evaluate(() => [...document.querySelectorAll('#settings .sheet-row')].filter((r) => !r.hidden).map((r) => r.querySelector('span').textContent.trim()));
          for (const want of ['Sound', 'Narration', 'Voice volume', 'Music volume']) if (!rows.includes(want)) P.push(`Settings has no "${want}" row (it has: ${rows.join(', ')})`);
          if (rows.includes('Volume')) P.push('Settings still says "Volume" beside "Voice volume": it is "Music volume"');
          if (/all at once/i.test(await page.locator('#settings').innerText())) P.push('Settings offers "all at once": the words come with the voice, and that is not a setting');
          await page.locator('#setVoiceVol button[data-v="0.4"]').click(); await sleep(120);
          if (Math.abs((await page.evaluate(() => window.everyRoad.sound())).volume - 1) > 0.01) P.push('Voice volume: Quiet changed the music\'s level');
          await page.locator('#setNarr button[data-v="off"]').click(); await sleep(150);
          const off = await st(page); if (off.n.speaking || off.n.on) P.push('Narration: Off did not stop the voice');
          await page.locator('#setClose').click(); await sleep(100);
          await shot(page, 'narration-settings-390');
          await page.reload({ waitUntil: 'load' }); await sleep(700);   // (the title screen: the side trip is not kept)
          const kept = await page.evaluate(({ k1, k2 }) => ({ wanted: window.everyRoad.narration().wanted, narr: localStorage.getItem(k1), vol: localStorage.getItem(k2) }), { k1: prefs(GAME)('narration'), k2: prefs(GAME)('voice-volume') });
          if (kept.wanted) P.push('after a reload Narration is back on: the device did not keep Off');
          if (Number(JSON.parse(kept.vol || 'null')) !== 0.4) P.push(`after a reload Voice volume is ${kept.vol}, not Quiet (0.4): the device did not keep it`);
          if (!P.length) N.push(`Settings: ${rows.join(', ')}; Narration Off stopped the voice and was kept, Voice volume was kept and left the music as it was`);
        } catch (e) { P.push(`the check itself failed: ${String(e.message || e).split('\n').filter((l) => /locator|waiting for|intercepts/.test(l)).slice(0, 3).join(' / ') || String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // 1b. The voice's speed (Settings > Voice speed, 0.0.33): 1x to 2x, pitch kept (an <audio> element with preservesPitch
      // into the same voice path); a new speed says the line playing now again at once, at that speed; the words keep
      // pace; the device keeps it. 2x is not offered in WebKit (iOS and Safari: up to 1.5x).
      {
        const { ctx, page, errors } = await narrOpen({ wav: true });
        try {
          await page.getByRole('button', { name: 'Start' }).click();
          await page.waitForFunction(() => window.everyRoad.narration().speaking && window.everyRoad.narration().at > 400, null, { timeout: 8000 }).catch(() => {});
          await page.locator('#settingsBtn').click(); await sleep(250);
          const offered = await page.evaluate(() => { const r = document.getElementById('narrSpeedRow'); return r && !r.hidden ? [...r.querySelectorAll('button')].filter((b) => !b.hidden).map((b) => b.dataset.v) : null; });
          const wantRates = engine === 'webkit' ? ['1', '1.25', '1.5'] : ['1', '1.25', '1.5', '2'];
          if (!offered) P.push('Settings has no "Voice speed" row while the voice is on');
          else if (offered.join() !== wantRates.join()) P.push(`Voice speed offers ${offered.join(', ')}× here (${engine}: ${wantRates.join(', ')}×)`);
          if (offered) {
            const before = await st(page);
            await page.locator('#setNarrSpeed button[data-v="1.5"]').click(); await sleep(150);
            await page.locator('#setClose').click();
            const sp = await until(async () => { const s = await st(page); return s.n.rate === 1.5 && s.n.speaking && s.n.at !== null ? s : null; }, 3000);
            if (!sp) P.push(`after 1.5× the voice is not speaking at 1.5× (${JSON.stringify((await st(page)).n).slice(0, 200)})`);
            else {
              if (!(sp.n.restarts >= 1) && before.n.speaking) P.push('a new speed mid-line did not say the line again at that speed');
              // past the watchdog (1.2 s in): the element is kept only if it plays at its speed
              await sleep(1600); const sw = await st(page);
              if (sw.n.slow && !sw.n.media) {
                if (engine === 'webkit') N.push('Voice speed (WebKit): the element routed into the voice path played slower than 1.5× (Playwright WebKit ignores playbackRate there), so the voice went back to the buffer at 1× and stays there this visit. Real Safari is not tried here: check it on a device');
                else P.push(`at 1.5× the element played slower than its speed (${engine}): the voice fell back to 1×`);
              } else if (!sp.n.media && engine === 'webkit' && !wavOk) N.push('Voice speed: WebKit here has no AAC in an <audio> element and no afconvert to make WAV, so the pitch-keeping element is not tested in WebKit (it fell back to the buffer, as it should)');
              else if (!sp.n.media) P.push(`at 1.5× the voice is not on the pitch-keeping element (drops ${sp.n.drops}; it fell back to the buffer at 1×)`);
              // real time: a clip's at() moves at the wall clock's pace (its own time / 1.5), and it lasts its length / 1.5
              const a0 = await page.evaluate(() => ({ at: window.everyRoad.narration().at, t: performance.now() })); await sleep(900);
              const a1 = await page.evaluate(() => ({ at: window.everyRoad.narration().at, t: performance.now(), sp: window.everyRoad.narration().speaking }));
              const pace = a1.sp && a0.at !== null && a1.at !== null ? (a1.at - a0.at) / (a1.t - a0.t) : null;
              if (pace !== null && (pace < 0.75 || pace > 1.25)) P.push(`at 1.5× the voice's place moved ${pace.toFixed(2)} ms per ms of real time (it counts in real time: about 1)`);
              // and on from the element to another speed mid-line: said again, never silent (outside review M1)
              const r0 = (await st(page)).n.restarts;
              if ((await st(page)).n.speaking) {
                await page.locator('#settingsBtn').click(); await sleep(150); await page.locator('#setNarrSpeed button[data-v="1.25"]').click(); await sleep(150); await page.locator('#setClose').click();
                const s2 = await until(async () => { const s = await st(page); return s.n.rate === 1.25 && s.n.speaking ? s : null; }, 2500);
                if (!s2) P.push('from 1.5× to 1.25× mid-line the voice went quiet'); else if (!(s2.n.restarts > r0)) P.push('from 1.5× to 1.25× mid-line the line was not said again');
                await page.locator('#settingsBtn').click(); await sleep(150); await page.locator('#setNarrSpeed button[data-v="1.5"]').click(); await sleep(150); await page.locator('#setClose').click();
              }
              const kept = await page.evaluate((k) => localStorage.getItem(k), prefs(GAME)('narration-speed'));
              if (Number(JSON.parse(kept || 'null')) !== 1.5) P.push(`the device did not keep 1.5× (${kept})`);
              if (!P.length) N.push(`Voice speed: ${offered.join(', ')}× offered (${engine}); 1.5× mid-line said the line again at once ${sw.n.slow ? 'from the buffer at 1× (the element here played too slow)' : 'on the pitch-keeping element'} (restarts ${sw.n.restarts}, drops ${sw.n.drops}), its place moving in real time (${pace === null ? 'line ended' : pace.toFixed(2)}), kept on the device`);
            }
          }
          await page.evaluate((k) => localStorage.removeItem(k), prefs(GAME)('narration-speed'));
        } catch (e) { P.push(`the voice speed part failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // 2. Reduced motion: the words at once, the voice still reads them.
      {
        const { ctx, page, errors } = await narrOpen({ reduced: true });
        try {
          await page.getByRole('button', { name: 'Start' }).click(); await sleep(400);
          const a = await st(page);
          if (a.typing) P.push('with motion reduced the words were still coming in 0.4 s after Start');
          const spoke = await page.waitForFunction(() => window.everyRoad.narration().speaking, null, { timeout: 4000 }).then(() => true, () => false);
          if (!spoke) P.push('with motion reduced the voice did not read the screen');
          else N.push(`with motion reduced the words of ${a.screen} were all up at once and the voice read them (${(await st(page)).n.queued + 1} line(s) to go)`);
          // sound off (the mute button) silences the voice too, and nothing more of it is fetched
          await page.locator('#muteBtn').click(); await sleep(200);
          const m = await st(page); if (m.n.speaking || m.n.on) P.push('sound off (the mute button) left the voice speaking');
        } catch (e) { P.push(`the reduced-motion part failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // 3. A seated agent is told when a line is being read aloud (observe: person.narration); nothing waits for it.
      if (door && config.agents && config.agents.enabled && config.agents.outside) {
        const call = (method, path, body, headers = {}) => { const u = new URL(`http://x${path}`); return door({ method, path: u.pathname, headers, body: body || {}, query: Object.fromEntries(u.searchParams) }); };
        const { ctx, page, errors } = await narrOpen({ path: `/?voice=${narrVoice}` });
        try {
          await page.locator('#begin').click(); await sleep(600);
          await page.locator('#settingsBtn').click(); await sleep(250);
          await page.locator('#setSeat').click(); await sleep(250);
          await page.locator('.seat-mode[data-mode="together"]').click().catch(() => {});
          await page.locator('#seatGo').click();
          const code = await page.waitForSelector('#seatCode', { timeout: 6000 }).then((h) => h.textContent(), () => '');
          const pr = await call('POST', '/agent/v1/pair', { code, agent: 'listener' });
          if (pr.status !== 200) P.push(`the agent could not pair (${pr.status} ${pr.body.error || ''})`);
          else {
            const H = { 'x-agent-key': pr.body.key }, R = `/agent/v1/runs/${pr.body.run}`;
            await call('GET', `${R}/observe`, null, H);
            await page.waitForSelector('#agentwin:not([hidden])', { timeout: 6000 }).catch(() => {});
            await page.keyboard.press('Escape').catch(() => {}); await page.mouse.click(20, 300); await sleep(200);
            const o0 = await call('GET', `${R}/observe`, null, H); const at0 = o0.body.at;
            // a new screen read aloud: the page tells the door, and observe says so
            const before = await st(page);
            if (before.typing) { await tapPanel(page); await sleep(200); }   // the words of this screen, all up
            await tapPanel(page);   // on: one move
            const here = (await st(page)).screen;
            const landed = await until(async () => { const o = await call('GET', `${R}/observe`, null, H); return o.body.person && o.body.person.screen === here ? o : null; }, 6000);   // the move has reached the door
            const playing = await until(async () => { const o = await call('GET', `${R}/observe`, null, H); return o.body.person && o.body.person.narration === 'a line is being read aloud' ? o : null; }, 6000);
            if (!playing) P.push(`observe never said a line was being read aloud (person: ${JSON.stringify((await call('GET', `${R}/observe`, null, H)).body.person)})`);
            const quiet = await until(async () => { const o = await call('GET', `${R}/observe`, null, H); return o.body.person && o.body.person.narration === 'on, quiet just now' ? o : null; }, 20000, 250);
            if (!quiet) P.push('observe never said the voice had gone quiet');
            // the voice's comings and goings are not moves: they never change where the run stands (at)
            const base0 = landed ? landed.body.at : playing && playing.body.at;
            if (playing && quiet && base0 !== quiet.body.at) P.push(`the voice moved the run on (at ${base0} -> ${quiet.body.at}): it must wake no one`);
            if (playing && quiet && !P.length) N.push(`a seated agent's observe said "a line is being read aloud" while the voice spoke and "on, quiet just now" after, with the run where it stood (at ${quiet.body.at})`);
            void at0;
          }
        } catch (e) { P.push(`the seat part failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // 4. The voice samples page (preview builds with narration.samples): a card for each voice, every line playable in
      // each, and a voice's whole opening playing through in order (the lock keeps it silent; the clips still end).
      if (narrCfg.samples && devAllowed) {
        const ctx = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
        page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url().replace(base, '')}`); });
        try {
          await page.goto(base + '/voices/', { waitUntil: 'load' }); await sleep(400);
          const v = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.voice h3')].map((h) => h.textContent), lines: document.querySelectorAll('.line').length, abc: document.querySelectorAll('.abc button').length, listen: [...document.querySelectorAll('.listen')].map((a) => a.getAttribute('href')) }));
          const want = narrCfg.samples.voices.filter((id) => existsSync(join(root, 'public', narrCfg.base, manifestPath(id, contents.chapters[0].id))));
          if (v.cards.length !== want.length) P.push(`the voices page shows ${v.cards.length} voice(s); ${want.length} are recorded`);
          if (!v.lines || v.abc !== v.lines * want.length) P.push(`the voices page has ${v.lines} line(s) and ${v.abc} letter buttons (one per voice for each line)`);
          if (v.listen.some((h) => !/^\.\.\/\?voice=[a-z0-9-]+&go=listen$/.test(h))) P.push(`a "Hear it in the story" link is not ../?voice=<id>&go=listen (${v.listen.join(' ')})`);
          await page.locator('.voice .play').first().click();
          const order = []; const t1 = Date.now();
          while (Date.now() - t1 < 45000) { const now = await page.evaluate(() => { const l = document.querySelector('.line.on'); return l ? l.dataset.key : null; }); if (now && order[order.length - 1] !== now) order.push(now); if (!now && order.length) break; await sleep(150); }
          if (order.length !== v.lines) P.push(`"Play the opening" lit ${order.length} of the ${v.lines} lines in turn`);
          await shot(page, 'narration-voices-390');
          if (!P.length) N.push(`the voices page: ${v.cards.length} voices (${v.cards.join('; ')}), ${v.lines} lines each playable in each voice; "Play the opening" went through all ${order.length} lines in order and stopped`);
        } catch (e) { P.push(`the voices page part failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      results.push(result('narration: the voice, the words with it, the mix, Settings, the seat', { problems: P, notes: N }));
    } else if (run('narration')) results.push(result('narration', { notes: [narrCfg ? `no voice recorded yet (${narrMf ? narrMf.replace(root + '/', '') : 'narration.voice is not set'})` : 'this story has no narration'] }));

    // L1, on every screen: both chapters played through on two roads at 360, 768, 1280 and 1920 px, and every screen
    // looked at: the passage, its choice, a game on the picture once it is opened, the narrator's card, each end
    // card. No word split in the middle, no text out of its box or cut off, no sideways scroll.
    // The kids edition (docs/KIDS.md, K1 to K6), played with real taps on a tablet in both page shapes, and once on a
    // phone: no agent anywhere and nothing fetched but the story's own files (K1); no clock on any screen (K2); the cast
    // picked from the cards by touch, a card put back, the go button only when the row is full (K3); the picked friends
    // standing on the picture, in reach, above the words (K4); a tap wiggles one and plays its sound, a drag moves a
    // "drag" one and moves nothing in the story (K5); every target big, the words of a screen up at once (K6). Then
    // with motion reduced: nothing on the picture moves.
    if (run('kids') && config.edition === 'kids') {
      const P = [], N = [];
      const SHAPES = [{ name: 'tablet portrait', width: 768, height: 1024 }, { name: 'tablet landscape', width: 1366, height: 1024 }, { name: 'phone', width: 360, height: 740 }];
      const own = (u) => { try { return new URL(u).origin === new URL(base).origin; } catch (e) { return false; } };
      for (const sh of SHAPES) {
        const vp = { name: sh.name, width: sh.width, height: sh.height, deviceScaleFactor: 1, hasTouch: true, isMobile: engineOf(browser) === 'chromium' && sh.width < 800 };
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: true, motion: 'no-preference', begin: false });
        const reqs = []; page.on('request', (r) => reqs.push(r.url()));
        const tag = `${sh.name} ${sh.width}x${sh.height}`;
        try {
          await page.locator('#begin').tap(); await sleep(700);
          // The checks start every page muted; here the page's own sound is on (measured inside it: the speakers get nothing)
          if (await page.evaluate(() => window.everyRoad.sound().muted)) { await page.locator('#muteBtn').tap(); await sleep(200); }
          let screens = 0, picked = null, wiggled = false, dragged = false, soundUp = false, small = new Set(), words = new Set(), clocks = 0, slow = 0, voiced = 0;
          for (let guard = 0; guard < 80; guard++) {
            const m = await mode(page);
            if (m === 'end') break;
            const look = await page.evaluate(() => {
              const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
              const tooSmall = [...document.querySelectorAll('button, a')].filter((e) => vis(e) && !e.closest('.gate, .end, .sheet, .devbar, .devstrip, [inert], .reserved')).map((e) => ({ e, r: e.getBoundingClientRect() })).filter(({ e, r }) => r.height < (e.classList.contains('choice') ? 64 : 44) || r.width < 44).map(({ e, r }) => `${e.id ? '#' + e.id : e.className.split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`);
              const text = document.body.innerText;
              return { tooSmall, agent: /\bagents?\b/i.test(text) || !!document.querySelector('#awWindow, .awindow, input[name=code], .paircode'), timer: !document.getElementById('timer').hidden, typing: window.everyRoad.typing(), timing: window.everyRoad.timing(), voiced: !!(window.everyRoad.narration && window.everyRoad.narration().on) };
            });
            screens++;
            for (const s of look.tooSmall) small.add(s);
            if (look.agent) words.add(await page.evaluate(() => window.everyRoad.screen()));
            if (look.timer || look.timing) clocks++;
            if (m === 'line' && look.typing) { if (look.voiced) voiced++; else slow++; }   // with a voice reading, the words come in with it (K6)
            if (m === 'choice' && await page.locator('.choice.start').count()) {
              await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
              await page.locator('.choice.start').tap(); await page.waitForSelector('.castpick', { timeout: 3000 });
              await sleep(400);
              const cards = page.locator('.cast-card'), k = await cards.count();
              const cs = await page.evaluate(() => [...document.querySelectorAll('.cast-card')].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, in: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }; }));
              if (cs.some((c) => !c.in)) P.push(`${tag}: a cast card is off the screen (the cards must all be in view)`);
              if (cs.some((c) => c.h < 64 || c.w < 64)) P.push(`${tag}: a cast card is under 64 px (${cs.map((c) => `${Math.round(c.w)}x${Math.round(c.h)}`).join(' ')})`);
              const need = await page.evaluate(() => window.everyRoad.full().need);
              if (need === 1) { await cards.nth(k - 1).tap(); await page.waitForFunction(() => !document.querySelector('.castpick'), null, { timeout: 4000 }); }
              else {
                const ids = await page.evaluate(() => [...document.querySelectorAll('.cast-card')].map((b) => b.dataset.id));
                const want = [ids[k - 1], ids[k - 3], ids[1]];
                for (const id of [want[0], want[1], ids[0]]) { await page.locator(`.cast-card[data-id="${id}"]`).tap(); await sleep(150); }
                const full = await page.evaluate(() => ({ go: !document.querySelector('.cast-go').disabled, st: window.everyRoad.full() }));
                await page.locator(`.cast-card[data-id="${ids[0]}"]`).tap(); await sleep(150);   // put one back
                const back = await page.evaluate(() => ({ go: !document.querySelector('.cast-go').disabled, n: window.everyRoad.full().picked.length }));
                await page.locator(`.cast-card[data-id="${want[2]}"]`).tap(); await sleep(150);
                if (!full.go || back.go || back.n !== need - 1) P.push(`${tag}: the go button was ${full.go ? 'on' : 'off'} with the row full and ${back.go ? 'on' : 'off'} with one put back (${back.n} picked)`);
                await page.locator('.cast-go').tap(); await page.waitForFunction(() => !document.querySelector('.castpick'), null, { timeout: 4000 });
                picked = want;
              }
              await sleep(900); continue;
            }
            if (m === 'choice') { await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {}); await page.locator('#choices .choice').first().tap(); await sleep(700); continue; }
            await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
            const st = await page.evaluate(() => ({ list: window.everyRoad.stickers(), stage: document.getElementById('stage').getBoundingClientRect().toJSON(), panel: document.getElementById('panel').getBoundingClientRect().top, vars: window.everyRoad.getState(), id: window.everyRoad.screen() }));
            if (picked && st.list.length) {
              const ids = st.list.map((s) => s.id);
              for (const [i, v] of ['friend1', 'friend2', 'friend3'].entries()) if (st.vars[v] && st.vars[v] !== picked[i]) P.push(`${tag}: ${v} is ${st.vars[v]}, but ${picked[i]} was picked ${i + 1}${['st', 'nd', 'rd'][i]}`);
              if (picked.some((id) => !ids.includes(id))) P.push(`${tag} ${st.id}: the picked friends are not all on the picture (${ids.join(', ')})`);
              for (const s of st.list) {
                if (!s.loaded) P.push(`${tag} ${st.id}: ${s.name}'s picture did not load`);
                if (s.x - s.w * 0.3 < st.stage.left || s.x + s.w * 0.3 > st.stage.right || s.y > st.panel + 8 || s.y - s.h < st.stage.top - 4) P.push(`${tag} ${st.id}: ${s.name} stands out of reach (${s.x},${s.y}, ${s.w}x${s.h}; picture ${Math.round(st.stage.width)}x${Math.round(st.stage.height)}, words from ${Math.round(st.panel)})`);
                if (s.h < 56) P.push(`${tag} ${st.id}: ${s.name} is ${s.h} px tall: too small to tap`);
              }
              if (!wiggled) {   // a tap: a wiggle and a sound, and the story stays where it is
                const s = st.list[0], before = await page.evaluate(() => window.everyRoad.sound().played);
                await page.touchscreen.tap(s.x, s.y - s.h / 2); await sleep(200);
                const after = await page.evaluate(() => ({ played: window.everyRoad.sound().played, w: window.everyRoad.stickers()[0].wiggle, id: window.everyRoad.screen(), m: document.getElementById('app').dataset.mode }));
                await sleep(1600); const after2 = await page.evaluate(() => window.everyRoad.sound().played);
                if (!after.w) P.push(`${tag}: a tap on ${s.name} did not wiggle it`); else wiggled = true;
                if (Math.max(after.played, after2) <= before) P.push(`${tag}: a tap on ${s.name} played no sound (played ${before} -> ${after2})`); else soundUp = true;
                if (after.id !== st.id || after.m !== 'line') P.push(`${tag}: a tap on ${s.name} moved the story (${st.id} -> ${after.id})`);
              }
              const dr = st.list.find((s) => s.drag);
              if (dr && !dragged) {   // a drag (the mouse's pointer, in both engines): it goes where it is taken
                const x0 = dr.x, y0 = dr.y - dr.h / 2, dx = Math.round(st.stage.width * 0.12) * (dr.x > st.stage.width / 2 ? -1 : 1);
                await page.mouse.move(x0, y0); await page.mouse.down(); for (let i = 1; i <= 8; i++) { await page.mouse.move(x0 + (dx * i) / 8, y0 - 6 * i / 8); await sleep(16); } await page.mouse.up(); await sleep(300);
                const mv = await page.evaluate((who) => ({ s: window.everyRoad.stickers().find((x) => x.who === who), id: window.everyRoad.screen() }), dr.who);
                if (!mv.s.moved || Math.abs(mv.s.x - dr.x) < Math.abs(dx) * 0.6) P.push(`${tag}: ${dr.name} was dragged ${dx} px and went ${mv.s.x - dr.x} px`); else dragged = true;
                if (mv.id !== st.id) P.push(`${tag}: a drag moved the story (${st.id} -> ${mv.id})`);
              }
            }
            await page.locator('#more').tap({ timeout: 4000 }).catch(() => page.locator('#panel').tap({ position: { x: 30, y: 20 } })); await sleep(500);
          }
          if ((await mode(page)) !== 'end') P.push(`${tag}: the story did not reach its end`);
          await shot(page, `kids-end-${sh.width}`);
          for (const s of small) P.push(`${tag}: a target under its size: ${s}`);
          for (const w of words) P.push(`${tag} ${w}: the word "agent" or an agent's window on screen`);
          if (clocks) P.push(`${tag}: a clock on ${clocks} screen(s)`);
          if (slow) P.push(`${tag}: on ${slow} screen(s) the words were still coming (a kids story puts them up at once, unless a voice reads them)`);
          const away = reqs.filter((u) => !own(u)), door = reqs.filter((u) => own(u) && /\/(agent|api)\//.test(new URL(u).pathname));
          if (away.length || door.length) P.push(`${tag}: requests beyond the story's own files: ${[...away, ...door].slice(0, 4).join(', ')}`);
          if (!picked) P.push(`${tag}: no cast was picked`);
          if (!wiggled || !soundUp) P.push(`${tag}: no sticker was tapped with a wiggle and a sound`);
          if (!P.some((p) => p.startsWith(tag))) N.push(`${tag}: ${screens} screens with real taps; cast ${picked.join(', ')} (a card put back on the way); a tap wiggled one and played its sound; ${dragged ? 'a drag moved one' : 'nothing to drag'}; ${reqs.length} requests, all the story's own files; no clock, no agent, every target big, ${voiced ? `the words in with the voice on ${voiced} screen(s), up at once on the rest` : 'the words up at once'}`);
        } catch (e) { P.push(`${tag}: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      // Reduced motion: a sticker that would hop or snore keeps still, and the cards do not wiggle.
      {
        const vp = { name: 'tablet', width: 768, height: 1024, deviceScaleFactor: 1, hasTouch: true };
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: true, motion: 'reduce', begin: false });
        try {
          await page.locator('#begin').click(); await sleep(500);
          let moving = 0, seen = 0;
          for (let guard = 0; guard < 60; guard++) {
            const m = await mode(page); if (m === 'end') break;
            if (m === 'choice') { await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {}); await page.evaluate(() => { const all = window.everyRoad.listChoices(); window.everyRoad.choose(all[0].id); }); await sleep(400); continue; }
            const r = await page.evaluate(() => { const st = [...document.querySelectorAll('.sticker')]; const a = st.flatMap((e) => [...e.getAnimations({ subtree: true })]).filter((x) => x.playState === 'running' && !/^kid-/.test(x.animationName || '')); if (st[0]) st[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, isPrimary: true })), st[0].dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, isPrimary: true })); return { n: st.length, running: a.length + st.filter((e) => e.getAnimations({ subtree: true }).some((x) => x.playState === 'running' && !/^kid-/.test(x.animationName || ''))).length }; });
            seen += r.n; moving += r.running;
            await page.locator('#panel').click({ position: { x: 30, y: 20 } }).catch(() => {}); await sleep(250);
          }
          if (moving) P.push(`reduced motion: ${moving} sticker animation(s) ran`); else N.push(`reduced motion: ${seen} stickers looked at (and tapped), none moved`);
        } catch (e) { P.push(`reduced motion: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      results.push(result('the kids edition (K1 to K6): no agent, no clock, the cast, the stickers, big targets', { problems: P, notes: N }));
      // K7 (every tap answers), K8 (delight, not compulsion), K9 (easy undo): tapping everything on every screen.
      { const { kidsTaps } = await import('./kids-taps.mjs'); const r = await kidsTaps({ browser, open, base, GAME, sleep, mode, settledFn, shot, allErrors, outDir: out }); results.push(result('the kids edition (K7 to K9): every tap answers, delight not compulsion, easy undo', { problems: r.P, notes: r.N })); }
    } else if (run('kids')) results.push(result('the kids edition', { notes: ['not a kids story'] }));

    if (run('screens')) {
      const P = [], N = []; let looked = 0; const hits = {};
      // A kids story is read on a tablet: both of its shapes, both ways up, as well (0.0.21).
      const SHAPES = config.edition === 'kids'
        ? [{ w: 360, h: 740, phone: true }, { w: 768, h: 1024 }, { w: 1024, h: 768 }, { w: 1024, h: 1366 }, { w: 1366, h: 1024 }, { w: 1280, h: 800 }, { w: 1920, h: 1080 }]
        : [{ w: 360, h: 740, phone: true }, { w: 768, h: 1024 }, { w: 1280, h: 800 }, { w: 1920, h: 1080 }];
      for (const sh of SHAPES) for (const road of quick ? ['first'] : ['first', 'last']) {
        const vp = { name: String(sh.w), width: sh.w, height: sh.h, deviceScaleFactor: sh.phone ? 2 : 1, isMobile: !!sh.phone, hasTouch: !!sh.phone };
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { fast: true, motion: 'reduce', begin: false });
        const scan = async (label) => { const r = await page.evaluate(scanPage, { minToken: 30 }).catch(() => ({ hits: [] })); looked++; for (const h of r.hits) (hits[`${h.kind}: ${h.selector}${h.detail && h.kind === 'split-word' ? ` ${h.detail}` : ''}`] ||= []).push(`${sh.w} px ${label}`); };
        try {
          await page.locator('#begin').click(); await sleep(450);
          const seen = new Set(); let ends = 0;
          for (let guard = 0; guard < 900; guard++) {
            const m = await mode(page);
            if (m === 'end') { ends++; await sleep(350); await scan(`the end card ${ends}`); if (!(await page.locator('#nextChapter').isVisible().catch(() => false))) break; await page.locator('#nextChapter').click(); await sleep(400); continue; }
            if (await page.locator('#povcard:not([hidden])').count()) { await scan('the narrator\'s card'); await page.mouse.click(20, 20); await sleep(200); continue; }
            const id = await page.evaluate(() => window.everyRoad.screen()); const key = `${id}|${m}`;
            if ((m === 'line' || m === 'choice') && !seen.has(key)) {
              seen.add(key);
              if (m === 'choice') await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {}); else await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
              await sleep(120); await scan(`${id}${m === 'choice' ? ' (its choice)' : ''}`);
              if (m === 'choice' && await page.locator('.choice.start').count()) {   // a game on its own screen: opened, and looked at too
                await page.locator('.choice.start').click({ timeout: 2000 }).catch(() => {});
                if (await page.waitForSelector('.fullgame', { timeout: 3000 }).then(() => true, () => false)) { await sleep(900); await scan(`${id} (its game, opened)`); }
              }
            }
            if (m === 'choice') { await page.evaluate((r) => { const all = window.everyRoad.listChoices(), open = all.filter((c) => !c.hidden); window.everyRoad.choose((r === 'last' ? open[open.length - 1] || all[0] : open[0] || all[0]).id); }, road); await sleep(140); continue; }
            if (await findAll(page)) await sleep(220);
            await page.locator('#panel').click({ position: { x: 40, y: 30 }, timeout: 4000 }).catch(() => {}); await sleep(40);
          }
          N.push(`${sh.w}×${sh.h}, the ${road} road: ${seen.size} screens and choices, ${ends} end card${ends === 1 ? '' : 's'}`);
          if (ends < contents.chapters.length) P.push(`${sh.w} px, the ${road} road: the story was not played to its end (${ends} of ${contents.chapters.length} end cards reached)`);
        } catch (e) { P.push(`the check itself failed at ${sh.w} px: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
      }
      for (const [k, v] of Object.entries(hits)) P.push(`${k} (${v.length}×: ${v.slice(0, 4).join('; ')}${v.length > 4 ? '; …' : ''})`);
      N.unshift(`${looked} looks in all: every passage, every choice, every game on the picture once opened, every end card`);
      results.push(result(config.edition === 'kids' ? 'every screen fits at 360, 768x1024 and 1024x768, 1024x1366 and 1366x1024, 1280 and 1920 px (L1)' : 'every screen fits at 360, 768, 1280 and 1920 px (L1)', { problems: P, notes: N }));
    }

    // R12: nothing moves while the words come, or when the choice under them shows.
    if (run('still')) {
      const P = [], N = [];
      const atOnce = config.edition === 'kids';
      const stills = Object.entries(states.stills || {});
      if (!stills.length) N.push('no choice without a clock in this story: nothing to measure');
      const SMALL = { name: 'small phone', width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
      const sampler = () => {
        window.__s = []; window.__stop = false;
        const $ = (id) => document.getElementById(id);
        const f = () => {
          const t = $('text'), paras = t ? [...t.querySelectorAll('.para')] : [], panel = $('panel'), cb = $('choicebox'), gate = $('gate');
          const shownOf = (p) => { const sp = [...p.children].find((e) => e.tagName === 'SPAN' && !e.classList.contains('who') && !e.classList.contains('rest')); return sp ? sp.textContent.length : 0; };
          const lens = paras.map((p) => { const r = p.querySelector('.rest'); return shownOf(p) + (r ? r.textContent.length : 0); });
          window.__s.push({ t: performance.now(), mode: $('app').dataset.mode, gate: !gate.hidden && !gate.classList.contains('out'), n: paras.length,
            top: paras.length ? paras[0].getBoundingClientRect().top : null, lastTop: paras.length ? paras[paras.length - 1].getBoundingClientRect().top : null,
            panelTop: panel.getBoundingClientRect().top, scroll: panel.scrollTop, over: panel.scrollHeight - panel.clientHeight,
            shown: paras.reduce((a, p) => a + shownOf(p), 0), total: lens.reduce((a, b) => a + b, 0), lens,
            box: cb.hidden ? 'none' : cb.classList.contains('reserved') ? 'held' : 'up', boxH: cb.hidden ? 0 : cb.getBoundingClientRect().height, ready: $('choices').classList.contains('ready') });
          if (!window.__stop) requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      };
      const spread = (xs) => (xs.length ? Math.max(...xs) - Math.min(...xs) : 0);
      const runOne = async (key, st, vp, speed, { tapAt = 0 } = {}) => {
        const at = `${key} @ ${vp.width}, ${speed}${tapAt ? ', tapped to finish' : ''}`;
        const { ctx, page, errors } = await open(browser, vp, GAME, base, { save: st.save }, { fast: false, motion: 'no-preference', begin: false, init: `try { localStorage.setItem(${JSON.stringify(prefs(GAME)('speed'))}, ${JSON.stringify(JSON.stringify(speed))}); } catch (e) {}` });
        try {
          await page.evaluate(sampler);
          await page.locator('#begin').click();
          if (tapAt) { await sleep(tapAt); if (await page.locator('#povcard:not([hidden])').count()) await page.mouse.click(20, 20); else await tapPanel(page); }
          for (let i = 0; i < 6 && (await page.locator('#povcard:not([hidden])').count()); i++) { await page.mouse.click(20, 20); await sleep(250); }
          const up = await page.waitForSelector('.choices.ready', { timeout: 60000 }).then(() => true).catch(() => false);
          await sleep(900);
          const S = await page.evaluate(() => { window.__stop = true; return window.__s; });
          if (!up) { P.push(`${at}: the choice never came up`); return null; }
          // From the first frame the screen's words are laid out (the gate may still be fading over them) to the end.
          const from = S.findIndex((x) => x.n > 0 && (x.mode === 'line' || x.mode === 'choice') && x.total === S[S.length - 1].total);
          const F = from < 0 ? [] : S.slice(from);
          if (F.length < 5) { P.push(`${at}: could not watch the screen (too few frames)`); return null; }
          const typingF = F.filter((x) => x.mode === 'line'), afterF = F.filter((x) => x.mode === 'choice');
          const typed = typingF.some((x) => x.shown < x.total);
          // The kids edition (K6): the words are up at once for a grown-up to read aloud, so there is nothing coming to
          // watch; what is measured is that they were whole from the first frame and nothing moved when the choice showed.
          if (atOnce) { if (typingF.filter((x) => x.shown < x.total).length > 2) P.push(`${at}: the words came in one by one; in the kids edition they are up at once (K6)`); }
          else {
            if (!typed && !tapAt) P.push(`${at}: the words were never seen coming (nothing was measured)`);
            if (typingF.length && typingF[0].box !== 'held') P.push(`${at}: the choice's room was not held when the words started (the box was ${typingF[0].box})`);
            if (typingF.some((x) => x.box !== 'held')) P.push(`${at}: the choice's room was let go while the words were still coming`);
            const heldH = typingF.length ? typingF[0].boxH : 0, upH = afterF.length ? afterF[afterF.length - 1].boxH : 0;
            if (Math.abs(heldH - upH) > 0.5) P.push(`${at}: the room held (${heldH.toFixed(1)} px) is not the choice's own height (${upH.toFixed(1)} px)`);
          }
          const fits = F[F.length - 1].over <= 1;
          const mv = (fr, k) => spread(fr.map((x) => x[k]).filter((v) => v !== null));
          const during = Math.max(mv(typingF, 'top'), mv(typingF, 'lastTop'), mv(typingF, 'panelTop'), mv(typingF, 'scroll'));
          const whole = Math.max(mv(F, 'top'), mv(F, 'lastTop'), mv(F, 'panelTop'), mv(F, 'scroll'));
          if (during > 0.5) { P.push(`${at}: the text moved ${during.toFixed(1)} px while the words were coming`); await shot(page, `still-${key}-${vp.width}-${speed}`); }
          else if (fits && whole > 0.5) { P.push(`${at}: the text moved ${whole.toFixed(1)} px when the choice showed`); await shot(page, `still-${key}-${vp.width}-${speed}`); }
          // The typewriter's own pace: from the first character to the last, against the numbers.
          let pace = null;
          if (typed && !tapAt) {
            const a = typingF.find((x) => x.shown > 0), b = F.find((x) => x.shown >= x.total);
            if (a && b && b.t > a.t) { const want = typeMs(a.lens.map((n) => 'x'.repeat(n)), speed), got = b.t - a.t; pace = { want, got }; if (Math.abs(got - want) > Math.max(400, want * 0.2)) P.push(`${at}: the words took ${(got / 1000).toFixed(1)} s to come; at this speed they should take ${(want / 1000).toFixed(1)} s`); }
          }
          return { fits, frames: F.length, pace };
        } finally { allErrors.push(...errors.map((e) => `${at}: ${e}`)); await ctx.close(); }
      };
      let fit = 0, tall = 0, runs = 0; const paces = [];
      const jobs = [];
      for (const vp of [PHONE, SMALL]) for (const [key, st] of stills) jobs.push([key, st, vp, 'fast', {}]);
      const wordiest = stills.slice().sort((a, b) => b[1].words - a[1].words)[0];
      if (wordiest && !quick) { jobs.push([wordiest[0], wordiest[1], PHONE, 'normal', {}], [wordiest[0], wordiest[1], PHONE, 'slow', {}], [wordiest[0], wordiest[1], PHONE, 'normal', { tapAt: 900 }]); }
      else if (wordiest) jobs.push([wordiest[0], wordiest[1], PHONE, 'normal', {}]);
      let ji = 0;
      const worker = async () => { while (ji < jobs.length) { const j = jobs[ji++]; const r = await runOne(...j); runs++; if (!r) continue; if (r.fits) fit++; else tall++; if (r.pace) paces.push(`${j[3]} ${(r.pace.got / 1000).toFixed(1)} s for ${(r.pace.want / 1000).toFixed(1)} s`); } };
      await Promise.all([worker(), worker()]);
      if (stills.length) {
        if (atOnce) N.push('the kids edition: the words are up at once (K6), so each screen is watched for words that come in one by one and for anything that moves when the choice shows');
        N.push(`${stills.length} choice${stills.length === 1 ? '' : 's'} with no clock (plain ones, a die, three stones, the button that opens a full-screen game) at 390 and 320 px wide, the words coming at fast${quick ? ' and normal' : ', normal and slow, and once tapped to finish'}: ${runs} runs watched frame by frame`);
        N.push(`${fit} fit their panel: the passage, the panel and the choice's room did not move by half a pixel from the first word to the choice; ${tall} ${tall === 1 ? 'is' : 'are'} taller than the panel: nothing moved while the words came, then the panel came down to the choice once`);
        if (paces.length) N.push(`the typewriter's pace against its numbers (${['slow', 'normal', 'fast'].map((k) => `${k} ${Math.round(charsPerSecond(k))} characters a second`).join(', ')}): ${uniq(paces).slice(0, 6).join('; ')}`);
      }
      results.push(result('text holds still (R12)', { problems: P, notes: N }));
    }

    // L5: the game's page lock stays on the game page. Every other page scrolls to its last line with real input (a
    // finger through the browser's touch pipeline on the phones, the wheel on the desktop), and never sideways.
    if (run('scroll')) {
      const P = [], N = [];
      const endState = states[`${contents.chapters[contents.chapters.length - 1].id}-end`];
      const plain = [];
      if (existsSync(join(dist, 'make/index.html'))) plain.push({ name: 'make', path: '/make/' });
      if (config.features.choiceMap && endState) plain.push({ name: 'choice map', path: `/map/?run=local&ch=${contents.chapters[0].id}`, state: endState });
      if (config.features.changes) plain.push({ name: 'what changed', path: '/changes/' });
      if (existsSync(join(dist, 'audition/index.html'))) plain.push({ name: 'audition', path: '/audition/' });
      // (WebKit: Playwright has no finger to drag there, and no wheel on a page marked mobile. The phone sizes are run
      // as plain narrow windows and scrolled with the wheel: WebKit's own scrolling at a phone's width, not a touch.)
      const VPS = [{ name: 'small phone', width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, PHONE, DESKTOP].map((v) => (engine === 'webkit' && v.hasTouch ? { ...v, isMobile: false, hasTouch: false, name: `${v.name} (a narrow window, the wheel)` } : v));
      // A real swipe: a finger down, dragged up and lifted, through the browser's own touch pipeline (the same one the
      // taps and holds of the other checks go through). If that moves nothing, the browser's own scroll gesture is
      // tried before the page is called stuck: some headless builds only scroll for one of the two.
      const gesture = async (ctx, page, vp, dy) => {
        if (vp.hasTouch) {
          const c = await ctx.newCDPSession(page); const y0 = await page.evaluate(() => Math.round(scrollY));
          const x = Math.round(vp.width / 2), from = Math.round(vp.height * 0.8), span = Math.min(dy, Math.round(vp.height * 0.6));
          const tp = (type, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: Math.round(y), id: 1 }] });
          await tp('touchStart', from); for (let d = 20; d <= span; d += 20) { await tp('touchMove', from - d); await sleep(12); } await tp('touchEnd'); await sleep(450);
          if ((await page.evaluate(() => Math.round(scrollY))) === y0) { await c.send('Input.synthesizeScrollGesture', { x, y: Math.round(vp.height / 2), yDistance: -dy, speed: 3000, gestureSourceType: 'touch' }).catch(() => {}); await sleep(350); }
          await c.detach().catch(() => {});
        } else { await page.mouse.move(vp.width / 2, vp.height / 2); await page.mouse.wheel(0, dy); await sleep(350); }
      };
      const measure = (page) => page.evaluate(() => {
        const de = document.documentElement; let last = null;
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.trim() && n.parentElement.getClientRects().length && !n.parentElement.closest('script,style,[hidden]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
        for (let n = w.nextNode(); n; n = w.nextNode()) last = n.parentElement;
        const r = last ? last.getBoundingClientRect() : null;
        return { y: Math.round(scrollY), x: Math.round(scrollX), tall: de.scrollHeight - innerHeight, wide: de.scrollWidth - de.clientWidth, lastBottom: r ? Math.round(r.bottom) : 0, vh: innerHeight, lastText: last ? last.textContent.trim().slice(0, 40) : '' };
      });
      let scrolled = 0, fits = 0;
      for (const pg of plain) for (const vp of VPS) {
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null, { path: '/' });
        if (pg.state) await seed(ctx, GAME, pg.state.save);
        await page.goto(base + pg.path, { waitUntil: 'load' }); await sleep(400);
        const at = `${pg.name} @ ${vp.width}`;
        const m0 = await measure(page);
        if (m0.wide > 1) P.push(`${at}: the page is ${m0.wide} px wider than the screen (it scrolls sideways)`);
        if (m0.tall <= 1) { fits++; if (m0.lastBottom > m0.vh + 1) P.push(`${at}: the last line ("${m0.lastText}") is below the screen and the page has nothing to scroll`); }
        else {
          await gesture(ctx, page, vp, Math.min(400, m0.tall));
          const m1 = await measure(page);
          if (m1.y <= 0) { P.push(`${at}: the page is ${m0.tall} px taller than the screen and a real ${vp.hasTouch ? 'swipe' : 'wheel turn'} does not scroll it`); await shot(page, `scroll-${pg.name.replace(/\W+/g, '-')}-${vp.width}`); }
          else {
            for (let k = 0; k < 40; k++) { const m = await measure(page); if (m.y >= m.tall - 1) break; await gesture(ctx, page, vp, Math.min(900, m.tall - m.y + 40)); }
            const m2 = await measure(page);
            if (m2.lastBottom > m2.vh + 1) P.push(`${at}: scrolled as far as it goes, the last line ("${m2.lastText}") is still ${m2.lastBottom - m2.vh} px below the screen`);
            else scrolled++;
            if (m2.x !== 0) P.push(`${at}: the page moved sideways while scrolling`);
          }
        }
        allErrors.push(...errors.map((e) => `${at}: ${e}`)); await ctx.close();
      }
      // The game itself stays locked: a swipe or a wheel turn on the title screen and on a line moves nothing.
      let locked = 0;
      for (const vp of VPS) for (const st of [null, states[Object.keys(states).find((k) => /first/.test(k)) || Object.keys(states)[0]]]) {
        const { ctx, page, errors } = await open(browser, vp, GAME, base, st);
        await gesture(ctx, page, vp, 300);
        const y = await page.evaluate(() => Math.round(scrollY) + Math.round(document.body.scrollTop));
        const cls = await page.evaluate(() => document.documentElement.classList.contains('game'));
        if (!cls) P.push(`game @ ${vp.width}: the game page is not marked <html class="game">, so nothing locks it`);
        if (y !== 0) P.push(`game @ ${vp.width} (${st ? 'a line' : 'the title screen'}): the game page scrolled ${y} px; it must stay locked`); else locked++;
        allErrors.push(...errors); await ctx.close();
      }
      N.push(`${plain.length} page${plain.length === 1 ? '' : 's'} (${plain.map((x) => x.name).join(', ')}) at ${VPS.map((v) => v.width).join(', ')} px: ${scrolled} scrolled to the last line with real input, ${fits} fit without scrolling; the game page stayed locked in ${locked} of ${VPS.length * 2} states`);
      results.push(result('pages scroll (L5)', { problems: P, notes: N }));
    }

    // L1: fit at nine widths, every state and page.
    if (run('fit')) {
      const P = [], N = [];
      const jobs = [];
      const names = Object.keys(states).filter((k) => !quick || /first|choice-tall|end$|card|timed/.test(k));
      for (const name of names) for (const w of WIDTHS) jobs.push({ name, w, state: states[name], path: '/' });
      const endState = states[`${contents.chapters[contents.chapters.length - 1].id}-end`];
      for (const w of WIDTHS) {
        jobs.push({ name: 'title screen', w, path: '/' });
        if (config.features.choiceMap) for (const c of contents.chapters) jobs.push({ name: `map ${c.id}`, w, path: `/map/?run=local&ch=${c.id}`, state: endState, raw: true });
        if (config.features.changes) jobs.push({ name: 'what changed', w, path: '/changes/' });
        if (existsSync(join(dist, 'audition/index.html'))) jobs.push({ name: 'audition', w, path: '/audition/' });
        if (existsSync(join(dist, 'make/index.html'))) jobs.push({ name: 'make', w, path: '/make/' });
      }
      let i = 0; const hits = [];
      const worker = async () => {
        while (i < jobs.length) {
          const j = jobs[i++];
          const { ctx, page, errors } = await open(browser, vpFor(j.w), GAME, base, j.raw ? null : j.state, { path: j.raw ? '/' : j.path });
          if (j.raw) { await seed(ctx, GAME, j.state.save); await page.goto(base + j.path, { waitUntil: 'load' }); await sleep(400); }
          const r = await page.evaluate(scanPage, { minToken: 30 });
          for (const h of r.hits) hits.push({ ...h, where: `${j.name} @ ${j.w}` });
          allErrors.push(...errors.map((e) => `${j.name} @ ${j.w}: ${e}`));
          await ctx.close();
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      const groups = {}; for (const h of hits) (groups[`${h.kind}: ${h.selector}${h.detail && h.kind === 'split-word' ? ` ${h.detail}` : ''}`] ||= []).push(h.where);
      for (const [k, v] of Object.entries(groups)) P.push(`${k} (${v.length}×: ${v.slice(0, 4).join(', ')}${v.length > 4 ? ', …' : ''})`);
      N.push(`${jobs.length} page loads: ${names.length} game states and ${jobs.length / WIDTHS.length - names.length} pages at ${WIDTHS.join(', ')} px`);
      results.push(result('fit at nine widths (L1)', { problems: P, notes: N }));
      // L6: every sheet (Settings, with its restart question open too; the chapter list; the save slots) fits the window
      // it is opened in, in both orientations, and everything on it can be reached: it scrolls inside itself, the way out
      // of Settings is always on the screen, and nothing is cut off at the top or the bottom.
      {
        const P6 = [], N6 = []; const first = states.first || Object.values(states)[0]; let scans = 0, ctl = 0;
        const sizes = quick ? SHEET_SIZES.filter((v, i) => [0, 1, 3, 7, 12].includes(i)) : SHEET_SIZES;
        let k = 0; const found = [];
        const sweep = async () => {
          while (k < sizes.length) {
            const vp = sizes[k++]; const at = `${vp.width}x${vp.height}`;
            const { ctx, page, errors } = await open(browser, vp, GAME, base, first);
            const scan = async (what, closer) => { const r = await page.evaluate(reachOnPage, { closer }); scans++; ctl += r.controls || 0; for (const h of r.hits) found.push({ ...h, at, what }); if (r.hits.length) await shot(page, `reach-${what.replace(/\W+/g, '-')}-${at}`); };
            const openSettings = async () => { await page.locator('#settingsBtn').click({ timeout: 4000 }).catch(() => {}); await sleep(250); };
            await openSettings(); await scan('settings', '#setClose');
            if (await page.locator('#setRestart').isVisible().catch(() => false)) { await page.locator('#setRestart').click().catch(() => {}); await sleep(200); await scan('settings with the restart question', '#setClose'); }
            await page.locator('#setClose').click().catch(() => {}); await sleep(200);
            await openSettings();
            if (await page.locator('#setChapters').isEnabled().catch(() => false)) { await page.locator('#setChapters').click().catch(() => {}); await sleep(300); await scan('the chapter list', null); await page.locator('#listClose').click().catch(() => {}); await sleep(200); await openSettings(); }
            if (await page.locator('#setSaves').isEnabled().catch(() => false)) { await page.locator('#setSaves').click().catch(() => {}); await sleep(300); await scan('the save slots', null); }
            allErrors.push(...errors.map((e) => `sheets @ ${at}: ${e}`)); await ctx.close();
          }
        };
        await Promise.all([sweep(), sweep(), sweep()]);
        const byKind = {}; for (const h of found) (byKind[`${h.what}: ${h.detail.replace(/-?\d+(\.\d+)?/g, 'N')}`] ||= []).push(h); 
        for (const hs of Object.values(byKind)) P6.push(`${hs[0].what} (${hs[0].kind}) ${hs[0].detail} [${hs.map((h) => h.at).join(', ')}]`);
        N6.push(`${scans} sheets opened at ${sizes.length} window sizes (${sizes.map((v) => `${v.width}x${v.height}`).join(', ')}): ${ctl} controls each scrolled into reach and found to be the thing under a finger; Settings keeps its way out on the screen at the top and the bottom of its scroll`);
        results.push(result('sheets fit and are reachable (L6)', { problems: P6, notes: N6 }));
      }
    }

    // L3: overlap, every state at a phone and a desktop, then the game played through at five sizes.
    if (run('overlap')) {
      const P = [], N = []; const hits = []; let screens = 0; const plays = [];
      for (const [name, state] of Object.entries(states)) for (const vp of [PHONE, DESKTOP]) {
        const { ctx, page } = await open(browser, vp, GAME, base, state);
        const r = await page.evaluate(overlapsOnPage, []); screens++;
        for (const h of r.hits) hits.push({ where: `state ${name} @ ${vp.width}x${vp.height}`, ...h });
        if (r.hits.length) await shot(page, `overlap-${name}-${vp.width}`);
        await ctx.close();
      }
      for (const vp of quick ? [SIZES[0], SIZES[4]] : SIZES) {
        const { ctx, page, errors } = await open(browser, vp, GAME, base, null);
        const r = await sweep(page, vp.road);
        screens += r.screens; for (const h of r.hits) hits.push({ where: `${r.where[h.at] || ''} @ ${vp.width}x${vp.height}`, ...h });
        plays.push(`${vp.width}x${vp.height} road ${vp.road}: ${r.screens} screens${r.ended ? '' : ', DID NOT REACH THE END'}`);
        if (!r.ended) P.push(`${vp.width}x${vp.height} road ${vp.road}: did not reach the end of the story`);
        allErrors.push(...errors); await ctx.close();
      }
      const groups = {}; for (const h of hits) (groups[h.key] ||= []).push(h);
      for (const [k, v] of Object.entries(groups)) P.push(`${k}: ${v[0].top} over ${v[0].under}, ${v[0].w}x${v[0].h} px (${v.length}×: ${v.slice(0, 3).map((x) => x.where).join('; ')})`);
      N.push(`${screens} screens measured; ${plays.join('; ')}`);
      results.push(result('overlap (L3)', { problems: P, notes: N }));
    }

    // The headless browser's own audio device can fail on a busy machine; that is the machine, not the story, so it is
    // a warning. Everything else is a failure.
    const DEVICE = /The AudioContext encountered an error from the audio device or the WebAudio renderer/;
    const real = uniq(allErrors.filter((e) => !DEVICE.test(e))), device = allErrors.filter((e) => DEVICE.test(e));
    if (only) results.push(result('partial run', { warnings: [`only ${only.join(', ')} ran (--only): not a full check`] }));
    results.push(result('page errors', { problems: real.slice(0, 20), warnings: device.length ? [`the test browser's audio device failed ${device.length} time${device.length === 1 ? '' : 's'} (the machine, not the story)`] : [], notes: real.length ? [] : ['none from the story in any page or state'] }));
  } catch (e) {
    // A check that threw must not lose the rest: what ran is still reported, and this is a failure of its own.
    results.push(result('the checks stopped part way', { problems: [`${String((e && e.message) || e).split('\n')[0]} (after ${results.length} results; the checks after it did not run)`] }));
  } finally { await browser.close(); server.close(); }
  writeFileSync(join(out, 'README.txt'), `every-road check --browser, ${new Date().toISOString()}, ${Math.round((Date.now() - t0) / 1000)} s\n${results.map((r) => `${r.ok ? 'PASS' : 'FAIL'} ${r.name}\n${[...r.problems.map((p) => `  x ${p}`), ...r.notes.map((n) => `  · ${n}`)].join('\n')}`).join('\n')}\n`);
  return results;

  // Plays the whole story from the title screen on one road, measuring every settled screen for overlaps.
  async function sweep(page, road) {
    let s = typeof road === 'number' ? road : 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    await page.locator('#begin').click(); await sleep(400);
    const out2 = { screens: 0, hits: [], where: [], ended: false };
    const measure = async (tag) => {
      const r = await page.evaluate(overlapsOnPage, []); out2.screens++;
      const w = `${await page.locator('#crumb').innerText().catch(() => '')}${tag}`;
      for (const h of r.hits) { out2.where.push(w); out2.hits.push({ ...h, at: out2.where.length - 1 }); }
    };
    for (let guard = 0; guard < 600; guard++) {
      if (await page.locator('#povcard:not([hidden])').count()) { await measure(' [narrator card]'); await page.mouse.click(20, 20); await sleep(250); continue; }
      const m = await mode(page);
      if (m === 'end') {
        await sleep(400); await measure(' [end card]');
        if (!(await page.locator('#nextChapter').isVisible())) { out2.ended = true; break; }
        await page.locator('#nextChapter').click(); await sleep(400); continue;
      }
      if (m === 'choice') {
        await page.waitForSelector('.choices.ready', { timeout: 5000 }).catch(() => {}); await sleep(150); await measure('');
        const all = await page.evaluate(() => window.everyRoad.listChoices().map((c) => ({ id: c.id, hidden: !!c.hidden })));
        const openC = all.filter((c) => !c.hidden);
        const c = road === 'first' ? (openC[0] || all[0]) : road === 'last' ? (openC[openC.length - 1] || all[0]) : all[Math.floor(rnd() * all.length)];
        await page.evaluate((x) => window.everyRoad.choose(x), c.id); await sleep(140); continue;
      }
      if (!(await page.evaluate(settledFn))) { await tapPanel(page); await page.waitForFunction(settledFn, null, { timeout: 15000 }).catch(() => {}); }
      if ((await mode(page)) !== 'line') continue;
      await sleep(80); await measure('');
      await tapPanel(page); await sleep(60);
    }
    return out2;
  }
}
