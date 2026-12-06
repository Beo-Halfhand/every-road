// Renderer: plain DOM + CSS + one canvas. All story logic lives in engine/core/; the renderer changes the game only
// through the engine's one door, act(). The story, its config and its art list are the author's: the build hands
// them in as every-road:data and every-road:art.
import data from 'every-road:data';
import art from 'every-road:art';
import { createGame } from '../core/engine.js';
import { recap } from '../core/system.js';
import { firstMatch } from '../core/rules.js';
import { placeByText } from '../core/legacy.js';
import { MINIGAMES } from '../minigames/index.js';
import { createArt } from './art.js';
import { runLayers } from './layers.js';
import { drawDie, tumble, drawStones, turnStones, runTrace, runGather } from './games.js';
import { runWhistle, runTug, runLift, runHerd, LEAD_MS } from './scene-games.js';
import { runCast } from './cast-ui.js';
import { createStickers } from './stickers.js';
import { createKidsTouch } from './kids-touch.js';
import { createBack } from './back.js';
import { parseStickers, cardsOf, cardFor } from '../core/stickers.js';
import { createAudio } from './audio.js';
import { createNarration } from './narration.js';
import { clocksPaused, setClocksPaused } from './pause.js';
import { createParticles } from './particles.js';
import { createSky } from './sky.js';
import { browserStore, keysFor, slotInfo, setSlotInfo, SLOTS, prefs } from '../ports/store.js';
import { prefixFor, playRoute } from '../core/route.js';
import { mainOf, narratorOf, povCard, sceneLabel } from '../core/pov.js';
import { createSavesUi } from './saves-ui.js';
import { createDevUi } from './dev.js';
import { createDevPlay } from './dev-play.js';
import { createSeatUi } from './seat-ui.js';
import { carryLine, gameLine, payoffNote, roadsFor } from '../core/demo.js';
import { carriedIn } from '../core/carried.js';
import { idFor } from '../core/screens.js';
import { readingOf, readMs, stillMs, wordsIn, TYPING } from '../core/reading.js';

const $ = (id) => document.getElementById(id);
const app = $('app'), stage = $('stage'), panel = $('panel'), textEl = $('text'), ctxEl = $('ctx'), speakerEl = $('speaker');
const choicebox = $('choicebox'), askEl = $('ask'), choicesEl = $('choices'), timerEl = $('timer'), timerBar = $('timerbar');
const moreEl = $('more'), gate = $('gate'), endEl = $('end'), sheet = $('settings');
const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const contents = { chapters: data.chapters };
const config = data.config;
// The kids edition (story.config.json "edition": "kids"; docs/KIDS.md): a picture book a grown-up and a child play
// together. The build leaves every line of the agent seat out of this file; here it means big targets, the words of a
// screen up at once for reading aloud (unless a voice reads them), and no clock anywhere.
const KIDS = config.edition === 'kids';
if (KIDS) app.classList.add('kids');
// What's new (rule W6): the newest line promote wrote, on the title screen and the Chapters screen, so a returning
// player knows to replay. content/shared/news.json: { "items": [{ "date": "2026-11-20", "text": "Chapter 2 is out." }] }
const NEWS = ((data.system.news && data.system.news.items) || []).slice(-1)[0] || null;
const GAME = config.game;
const MAIN = mainOf(config);
const pref = prefs(GAME);
const store = browserStore;
// The dev unlock: ?dev=1, or seven taps on the title screen's footer (?dev=0 leaves it). Preview builds only: the build sets
// __EVERY_ROAD_DEV__ to false for a public build, and then none of this exists. Dev plays in its own sandbox slot.
// Once a page has opened with ?dev=1, dev mode stays on whatever the address does afterwards: Back, Continue, a
// chapter change, a reload, back from the choice map or the make page, a page the game opened in a new tab (which
// gets a fresh sessionStorage), a bookmark made mid-game. The tab remembers it in sessionStorage, and this browser
// remembers it for DEV_KEEP_MS more (refreshed on every dev page), until a page opens with ?dev=0. Where storage is
// blocked, the address alone decides; every link the game and its pages make carries ?dev=1 while it is on.
// (A playtest, 2026-11-15: dev mode kept dropping; the make page opened in a new tab and its way back lost it.)
const DEV_KEEP_MS = 12 * 3600 * 1000;
// Since 0.0.33 (from a sister game: one preview, nothing to remember) a preview build opens in dev by default
// (features.devDefault, on unless a story turns it off): the plain address is the sandbox, with a chapter picker in the
// dev bar. ?dev=0 shows the game as a player sees it, for that tab, until ?dev=1 or the tab closes. A public build has
// none of this (__EVERY_ROAD_DEV__ is false there). The browser checks open the player's view unless they ask for dev
// (window.erPlayerView, lib/browser.mjs).
const DEV_DEFAULT = !!(config.features && config.features.devDefault !== false) && !window.erPlayerView;
const DEV = __EVERY_ROAD_DEV__ && (() => {
  const q = new URLSearchParams(location.search).get('dev'), key = `${GAME}-dev-tab`, devKey = `${GAME}-dev-device`;
  let on = q === '1' || (DEV_DEFAULT && q !== '0');
  try {
    if (q === '0') { sessionStorage.setItem(key, '0'); localStorage.removeItem(devKey); }
    else if (q !== '1' && DEV_DEFAULT) on = sessionStorage.getItem(key) !== '0';
    else if (!on) on = sessionStorage.getItem(key) === '1' || Date.now() - Number(localStorage.getItem(devKey) || 0) < DEV_KEEP_MS;
    if (on) { sessionStorage.setItem(key, '1'); localStorage.setItem(devKey, String(Date.now())); }
  } catch (e) { /* no storage: only the address counts */ }
  // While it is on, ?dev=1 is put back in the address, so a bookmark made mid-game opens the sandbox in a new tab.
  if (on && q !== '1') { try { const u = new URL(location.href); u.searchParams.set('dev', '1'); history.replaceState(history.state, '', u); } catch (e) {} }
  return on;
})();
// Save slots: which run this device is playing.
let slot = DEV ? 'dev' : slotInfo(store, GAME).active;
let SAVE_KEY = keysFor(GAME, slot).run, LAST_KEY = keysFor(GAME, slot).last;
function useSlot(n) { slot = n; SAVE_KEY = keysFor(GAME, n).run; LAST_KEY = keysFor(GAME, n).last; if (n !== 'dev') { const info = slotInfo(store, GAME); info.active = n; setSlotInfo(store, GAME, info); } }
{ // back from the choice map of one slot's run: that slot (see goFromMap)
  const q = new URLSearchParams(location.search), n = Number(q.get('slot'));
  if (!DEV && q.get('go') && SLOTS.includes(n) && n !== slot) useSlot(n);
}
// A side trip: a chapter replayed without touching the saved run. Nothing of it is stored.
let side = null;
const clock = () => Date.now();
const newId = () => { const a = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'; const r = new Uint8Array(20); crypto.getRandomValues(r); return 'r_' + [...r].map((x) => a[x % 62]).join(''); };

const SPEEDS = TYPING.speeds;   // [characters per tick, ms per tick] (engine/core/reading.js)
// Reading time (UX rule R1; engine/core/reading.js has the sums). A countdown starts only once the passage before it
// has had its reading time, counted from when it started to appear: the passage, the question and the options at
// reading speed (a long passage counts half past the knee, up to a cap), plus a grace. Until then the choices are up
// and the bar is full and still, then draining slowly. "Relaxed timing" doubles every countdown's own window.
// None of it changes which option a countdown falls to.
const READING = readingOf(config);
const GRACE_MS = READING.graceMs;
let relaxed = store.get(pref('timing')) === 'relaxed';
const fastReading = store.get(pref('test-fast-reading')) === true;   // the browser checks' own switch, for checks not about timing
let lastRead = { at: 0, words: 0 };   // the screen most recently put up: when it started, and how many words
let speed = SPEEDS[store.get(pref('speed'))] ? store.get(pref('speed')) : 'normal';

const audio = createAudio();
// Recorded beds (content/shared/sounds.json). A pick made on the audition page on this device overrides the default.
if (data.system.sounds) audio.beds(data.system.sounds, 'sound/', store.get(pref('beds')) || {});
// Narration (engine/ui/narration.js): a voice that reads each paragraph, where the story has one recorded.
const narr = createNarration({ audio, store, key: pref, config, onChange: () => { if (!sheet.hidden) renderSettings(); try { if (seatUi) seatUi.voice(narr.on() ? { playing: narr.playing() } : null); } catch (e) { /* the seat is not set up yet */ } } });
const particles = createParticles($('particles'), reduced);
// Weather and light over the picture (sky:<name>, UX rule A9). Lightning is seen first; its thunder follows.
const sky = createSky({ stage, before: $('flash'), reduced, onThunder: (ms, gain) => setTimeout(() => { if (mode !== 'gate') audio.play('thunder', { gain }); }, ms) });
const artUi = createArt({ stage, wrap: $('bgwrap'), spotsEl: $('spots'), onTouch: (id) => touchSpot(id), panel, tools: document.querySelector('.tools') });
// Sticker scenes (# stickers: friend1 at 24 86, ...; engine/core/stickers.js): the characters on the picture, live.
const CARDS = cardsOf(contents.chapters);
const stickers = createStickers({ stage, after: $('bgwrap'), panel, artUrl: (k) => artUrl(k), audio, reduced });
let game = null;
let mode = 'gate';                    // gate | line | choice | end
// The kids edition's two always-there helpers (docs/KIDS.md): every tap answers with a sound and a small motion (K7),
// and a big friendly Back on every screen but the title (K9). Neither exists in any other edition.
const touch = KIDS ? createKidsTouch({ app, audio, reduced }) : null;
const kback = KIDS ? createBack({ key: GAME, getGame: () => game, start: (sv, o) => start(sv, o) }) : null;
const kbackEl = KIDS ? (() => {
  const b = document.createElement('button'); b.type = 'button'; b.id = 'kidsBack'; b.className = 'kback'; b.setAttribute('aria-label', 'Back'); b.hidden = true;
  const a = document.createElement('span'); a.className = 'kback-arrow'; a.setAttribute('aria-hidden', 'true'); a.textContent = '◂';
  const w = document.createElement('span'); w.textContent = 'Back'; b.append(a, w); app.append(b); return b;
})() : null;
const DEFAULT_SOUND = (config.sound && config.sound.default) || 'hum';
const freshVisual = () => ({ bg: '', ctx: '', portrait: 'none', particles: 'off', sound: DEFAULT_SOUND, mood: '', bed: '', sky: 'off', stickers: '' });
let visual = freshVisual();
let typing = null;
let timed = null;
let pendingChoice = false;

// The portrait sits on top of the text panel; tell CSS how tall the panel is whenever its content changes.
// A screen taller than the panel scrolls; its top edge fades while text sits above it (style.css, .panel.scrolled).
// It fades at the bottom the same way while there is text below (.below).
const moreBelow = () => panel.scrollHeight - panel.scrollTop - panel.clientHeight;
function markScroll() { panel.classList.toggle('scrolled', panel.scrollTop > 4); panel.classList.toggle('below', moreBelow() > 4); }
panel.addEventListener('scroll', markScroll, { passive: true });
function measurePanel() {
  app.style.setProperty('--panel-h', `${app.clientHeight - panel.offsetTop}px`);   // from the foot of the screen to the panel's top (the agent window and the dev bar sit under it)
  // The portrait rides on the panel, but never climbs over the narrator's face and name in the top-left corner.
  let clear = 0;
  const e = $('pov'); if (e && !e.hidden && e.getClientRects().length) clear = Math.max(clear, e.getBoundingClientRect().bottom);
  const pl = $('demoPill'); if (pl && !pl.hidden && pl.getClientRects().length) clear = Math.max(clear, pl.getBoundingClientRect().bottom);
  app.style.setProperty('--portrait-clear', `${Math.round(Math.max(74, clear + 8) + ($('portrait').offsetHeight || 156))}px`);
  markScroll(); artUi.place(); stickers.place();   // spots and stickers keep clear of the panel
  placeNotice();                  // and so does a carry notice
}
window.addEventListener('resize', () => requestAnimationFrame(measurePanel));
// The top bar's width (Peek, the sound, Settings, and Recenter when it shows): what sits beside it at the top keeps clear.
{ const tl = document.querySelector('.tools'); const tw = () => app.style.setProperty('--tools-w', `${Math.ceil(tl.getBoundingClientRect().width)}px`); tw(); try { new ResizeObserver(tw).observe(tl); } catch (e) { window.addEventListener('resize', tw); } }
function setMode(m) { mode = m; app.dataset.mode = m; if (m !== 'choice') app.dataset.timed = '0'; if (kbackEl) kbackEl.hidden = m === 'gate'; if (peekOn && !peekHeld) setPeek(false); }

// ── Art, by key ──
const artUrl = (key) => { const it = art.items && art.items[key]; return it ? `art/${it.src}` : ''; };
const posOf = (key) => (key && art.items && art.items[`bg.${key}`] && art.items[`bg.${key}`].pos) || '';   // where a picture is cropped on a narrow screen
const bgEls = [$('bgA'), $('bgB')]; let bgOn = -1;
function setBg(key, instant) {
  if (!key || key === visual.bg) return;
  visual.bg = key; app.dataset.bg = key;
  const url = artUrl(`bg.${key}`);
  const nextIdx = bgOn === 0 ? 1 : 0; const el = bgEls[nextIdx], old = bgEls[bgOn];
  const it = (art.items && art.items[`bg.${key}`]) || {};
  let img = null;
  const show = () => {
    if (visual.bg !== key) return;
    el.style.backgroundImage = url ? `url("${url}")` : 'none';
    el.style.backgroundPosition = it.pos || '50% 50%';
    el.classList.add('on'); if (old) old.classList.remove('on'); bgOn = nextIdx;
    stickers.picture({ aspect: img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 0, pos: it.pos, ground: it.ground });   // the characters stand on this picture's ground
  };
  if (!url || instant) { show(); return; }
  img = new Image(); img.onload = show; img.onerror = show; img.src = url;
}
// The story says who is on screen; which picture that is comes from the state of the run (content/shared/portraits.json).
function portraitFor(who) {
  const rules = (data.system.portraits && data.system.portraits.people && data.system.portraits.people[who]) || null;
  const hit = rules && game ? firstMatch(rules, game.state().vars) : null;
  return hit ? { art: hit.art, look: hit.look || '' } : { art: `portrait.${who}`, look: '' };
}
function setPortrait(key) {
  visual.portrait = key || 'none';
  const fig = $('portrait');
  if (!key || key === 'none') { fig.classList.remove('on'); return; }
  const pick = portraitFor(key);
  const it = (art.items && art.items[pick.art]) || {};
  const url = artUrl(pick.art);
  fig.dataset.look = pick.look;
  $('portraitImg').style.backgroundImage = url ? `url("${url}")` : 'none';
  $('portraitImg').style.backgroundPosition = it.pos || '50% 18%';
  $('portraitName').textContent = it.name || key;
  fig.classList.add('on');
}
function preloadArt() {
  for (const key of Object.keys(art.items || {})) { const i = new Image(); i.src = artUrl(key); }
}

// ── Cues ──
// Sound kinds: "hum" and "chord" are made in the browser, "silence" is silence, and any kind named in
// content/shared/sounds.json plays its recorded beds (the hum plays under them until they load, and if they never do).
const BUILT_IN = ['hum', 'chord', 'silence'];
const isSoundKind = (k) => BUILT_IN.includes(k) || !!(data.system.sounds && data.system.sounds.kinds && k in data.system.sounds.kinds);
function setSound(kind) {
  if (kind !== visual.sound) { visual.mood = ''; visual.bed = ''; }
  visual.sound = kind;
  if (kind === 'silence') audio.hum(false);
  else if (kind === 'chord') audio.chord(true);
  else audio.hum(true);
  if (audio.bed) audio.bed(kind);   // the recorded beds for this kind of place, if any are listed
}
// Who stands where: the last stickers: tag, its names read from the run as it stands (a pick made since shows).
function setStickers(raw) { visual.stickers = raw === true ? '' : String(raw || ''); refreshStickers(); }
function refreshStickers() { const vars = game ? game.state().vars : {}; stickers.set(parseStickers(visual.stickers).list, (who) => cardFor(who, vars, CARDS)); }
function setSky(name, quiet) { visual.sky = name || 'off'; sky.set(config.theme && config.theme.sky === false ? 'off' : visual.sky, { quiet: !!quiet }); }
function setParticles(kind) { visual.particles = kind; particles.setMode(config.theme && config.theme.particles === false ? 'off' : kind); }
function restartAnim(el, cls, ms) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); if (ms) setTimeout(() => el.classList.remove(cls), ms); }
function shake() {
  if (reduced) return;
  restartAnim(app, 'shake', 900); restartAnim($('flash'), 'go');
  if (navigator.vibrate) { try { navigator.vibrate([60, 40, 120]); } catch (e) {} }
}
function tremor() {
  if (reduced) return;
  restartAnim(app, 'tremor', 2900);
  if (navigator.vibrate) { try { navigator.vibrate([30, 60, 30, 60, 30, 90, 30]); } catch (e) {} }
}
function flicker() { if (!reduced) restartAnim(stage, 'flicker', 1600); }

function applyTags(tags, quiet) {
  if (tags.bg) setBg(tags.bg, quiet);
  if (typeof tags.ctx === 'string' && !cueOf(tags)) { visual.ctx = tags.ctx; ctxEl.textContent = tags.ctx; }   // a cued place label waits for its paragraph
  if (tags.portrait) setPortrait(tags.portrait);
  if (typeof tags.sky === 'string' && !cueOf(tags)) setSky(tags.sky, quiet);   // (on a screen whose picture changes part way, the weather changes with it)
  if (tags.stickers !== undefined) setStickers(tags.stickers);
  for (const fx of tags.fx || []) {
    if (isSoundKind(fx)) setSound(fx);
    else if (fx.startsWith('particles-')) setParticles(fx.slice(10));
    else if (quiet) continue;
    else if (fx === 'shake') shake();
    else if (fx === 'tremor') tremor();
    else if (fx === 'flicker') flicker();
  }
  if (!quiet) for (const s of tags.sfx || []) audio.play(s);
  // Mood layers and a bed change mid-scene (UX rules A7, A8). Both last until changed, or until a new scene sound.
  if (typeof tags.bed === 'string') { visual.bed = tags.bed === 'back' ? '' : tags.bed; audio.bedChange(tags.bed); }
  if (typeof tags.mood === 'string') { visual.mood = tags.mood === 'off' ? '' : tags.mood; audio.mood(tags.mood); }
}
function applyVisual(v) {
  visual = freshVisual();
  setBg(v.bg || '', true);
  ctxEl.textContent = visual.ctx = v.ctx || '';
  setPortrait(v.portrait || 'none');
  setParticles(v.particles === 'high' ? 'mid' : (v.particles || 'off'));
  setSky(v.sky || 'off', true);
  setStickers(v.stickers || '');
  setSound(v.sound === 'silence' ? DEFAULT_SOUND : (v.sound || DEFAULT_SOUND));
  if (v.bed) { visual.bed = v.bed; audio.bedChange(v.bed); }   // back where a save left off: the same layers
  if (v.mood) { visual.mood = v.mood; audio.mood(v.mood); }
}
// On resume, the look of the screen is worked out from the beats already shown (the same steps applyTags and
// showLine take), so the save needs no copy of it.
function visualFrom(beats) {
  const v = freshVisual();
  for (const b of beats) {
    const t = b.tags || {};
    if (t.bg) v.bg = t.bg;
    if (typeof t.ctx === 'string') v.ctx = t.ctx;
    if (t.portrait) v.portrait = t.portrait;
    for (const fx of t.fx || []) {
      if (isSoundKind(fx)) { if (fx !== v.sound) { v.mood = ''; v.bed = ''; } v.sound = fx; }
      else if (fx.startsWith('particles-')) v.particles = fx.slice(10);
    }
    if (typeof t.bed === 'string') v.bed = t.bed === 'back' ? '' : t.bed;
    if (typeof t.mood === 'string') v.mood = t.mood === 'off' ? '' : t.mood;
    if (typeof t.sky === 'string') v.sky = t.sky;
    if (t.stickers !== undefined) v.stickers = t.stickers === true ? '' : String(t.stickers);
    for (const p of b.text.split(/\s*¶\s*/)) { const m = /^\^([a-z_]+) /.exec(p.trim()); if (m) v.portrait = m[1]; }   // the last portrait a paragraph asked for
    const c = cueOf(t); if (c) v.bg = c.bg;   // a paragraph cue (below) leaves its image on screen
  }
  return v;
}

// ── Paragraph cues (UX rules A7, A8) ──
// A screen's tags may change the art partway through it, on one paragraph: "cue:<bg>" swaps the image there,
// "hit:<bg>" also lands an impact there (a held silence, then the sound, the shake and the particles). "cueat:<n>"
// counts the paragraph from the end (1, the default, is the last). Tags only: the story's words and paths never move.
function cueOf(t) {
  const bg = typeof t.hit === 'string' ? t.hit : (typeof t.cue === 'string' ? t.cue : '');
  return bg ? { bg, hit: typeof t.hit === 'string', at: Math.max(1, Number(t.cueat) || 1), ctx: typeof t.ctx === 'string' ? t.ctx : null, sky: typeof t.sky === 'string' ? t.sky : null } : null;
}
const HIT_HOLD = TYPING.hitHoldMs;   // ms of silence before an impact lands
function fireCue(c, quiet) {
  if (!c || c.done) return; c.done = true;
  const before = visual.bg; setBg(c.bg, quiet); if (visual.bg !== before) artUi.reset();
  if (c.ctx !== null) { visual.ctx = c.ctx; ctxEl.textContent = c.ctx; }
  if (c.sky !== null) setSky(c.sky, quiet);
  if (!c.hit) return;
  setParticles('high');
  if (!quiet) { shake(); audio.play('impact'); }
}

// ── Typewriter ──
// A carried line (0.0.30): a thin edge, and a small "from Chapter 1" after its words; a tap says which choice put it
// there (the same words the end card's recap has for it). Light on purpose: no box on every line. It is still read
// aloud, as it is: the mark is not part of its words.
function markCarried(el, ch, values) {
  const vars = game ? game.state().vars : {};
  // The end card's own sentence for the choice where it has one; where it has none, the chapter the value comes from
  // (chapter.json "reads": ch1:door) and plain words: the line is marked either way.
  let n = values.map((v) => payoffNote(contents, data.recaps, ch, v, vars)).find(Boolean);
  if (!n) {
    const meta = (contents.chapters.find((c) => c.id === ch) || {}).meta || {};
    const src = ((meta.reads || []).find((r) => values.includes(r.value)) || {}).from || '';
    const k = contents.chapters.findIndex((c) => c.id === String(src).split(':')[0]);
    if (k < 0) return;
    n = { kicker: `From your Chapter ${k + 1}`, text: 'this comes from what you did there.' };
  }
  const from = (/Chapter (\d+)/.exec(n.kicker) || [])[1];
  el.classList.add('carried');
  const b = document.createElement('button'); b.type = 'button'; b.className = 'from'; b.textContent = from ? `from Chapter ${from}` : 'from before';
  b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', `This line comes from a choice in Chapter ${from || 'an earlier chapter'}. Show which`);
  const why = document.createElement('span'); why.className = 'from-why'; why.hidden = true; why.textContent = `${n.kicker.replace(/^From your /, 'Your ')}: ${n.text}`;
  b.addEventListener('click', (ev) => { ev.stopPropagation(); why.hidden = !why.hidden; b.setAttribute('aria-expanded', String(!why.hidden)); requestAnimationFrame(measurePanel); });
  b.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  el.append(b, why);
}
// One screen can hold several paragraphs (split on ¶). A paragraph that starts with ◆ is a consequence note.
const PAUSE = TYPING.pauseMs;   // ms of quiet between paragraphs
function type(full, onDone, instant, cue = null, note = null) {
  stopTyping();
  textEl.textContent = '';
  // Narration: read where it is on and this chapter's voice is recorded (its list may still be on its way after the
  // first tap: the first paragraph waits for it, a moment at most). Not for a screen put up again all at once.
  const ch = game ? game.chapter() : '';
  const voiced = !instant && !!game && narr.on() && (narr.ready(ch) || narr.pending(ch));
  const carriedPats = ((contents.chapters.find((c) => c.id === ch) || {}).carried) || null;
  // A paragraph may open with ^key (show that portrait from here) and then @Name: (spoken by Name; the name may be
  // more than one word: @Mr. Abara:).
  const demoAt = new Set((note || []).map((n) => Math.max(1, n.at) - 1));   // demo mode's own note sits above these: no second mark there
  const paras = full.split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean).map((p, idx) => {
    const raw = p; let portrait = ''; let who = '';
    let m = /^\^([a-z_]+) /.exec(p); if (m) { portrait = m[1]; p = p.slice(m[0].length); }
    m = /^@([\p{L}][\p{L}\p{N} .'’-]{0,38}?): /u.exec(p); if (m) { who = m[1]; p = `“${p.slice(m[0].length)}”`; }
    const note = p.startsWith('◆'); const text = note ? p.replace(/^◆\s*/, '') : p;
    const el = document.createElement('span'); el.className = 'para' + (note ? ' note' : '') + (who ? ' said' : '');
    const carries = !note && carriedPats && !demoAt.has(idx) ? carriedIn(carriedPats, raw) : [];   // its words come from an earlier chapter's choice (0.0.30)
    if (who) { const w = document.createElement('span'); w.className = 'who'; w.textContent = who; el.append(w); }
    const shown = document.createElement('span'), rest = document.createElement('span');
    rest.className = 'rest'; rest.textContent = text; el.append(shown, rest); textEl.append(el);
    if (carries.length) markCarried(el, ch, carries);
    return { text, shown, rest, el, portrait, raw, note };
  });
  if (cue) { const q = paras[Math.max(0, paras.length - cue.at)]; if (q) q.cue = cue; }
  for (const n of note || []) { const q = paras[Math.min(paras.length, Math.max(1, n.at)) - 1]; textEl.insertBefore(noteEl(n.lines, 'payoff'), q ? q.el : null); }   // demo mode (D3): each above its paragraph, from the first moment
  const enter = (q) => { q.el.classList.add('in'); if (q.portrait) setPortrait(q.portrait); if (q.cue) fireCue(q.cue); };
  typing = { p: 0, i: 0, wait: 0, timer: 0, done: false, onDone, sp: 0, t0: performance.now(), paras, voiced };   // sp: the first paragraph the voice has not started on
  const me = typing;
  // A paragraph's clip: undefined while the chapter's list is still coming, null for none (a ◆ note, or words not recorded).
  const waitList = () => voiced && narr.pending(ch) && performance.now() - me.t0 < narr.LOAD_MS;
  const clipOf = (q) => { if (!voiced || q.note) return null; if (q.clip === undefined) { if (narr.pending(ch)) return undefined; q.clip = narr.clipFor(ch, q.raw); if (!q.clip) narr.missing(q.raw); } return q.clip; };
  // The words are all up before the voice is through (Continue, a pick, or reduced motion): the voice reads the rest
  // of this screen all the same, until the reader moves on.
  const readRest = (from) => {
    if (!voiced) return;
    const go = () => { if (typing !== me) return; if (waitList()) { setTimeout(go, 80); return; } const rest = paras.slice(from).map(clipOf).filter(Boolean); if (me.askClip) rest.push(me.askClip); if (rest.length) narr.queue(rest); };
    go();
  };
  const finish = () => {
    if (!typing || typing.done) return;
    clearInterval(typing.timer); typing.done = true;
    for (const q of paras) { q.shown.textContent = q.text; q.rest.textContent = ''; q.el.classList.add('in', 'typed'); q.el.classList.remove('speaking'); }
    readRest(typing.sp);
    const lastP = paras.filter((q) => q.portrait).pop(); if (lastP) setPortrait(lastP.portrait);
    if (cue) fireCue(cue, instant || reduced);
    const cb = typing.onDone; if (cb) cb();
    if (seatUi) seatUi.redraw();   // the words are out: advice that was waiting for them may show
  };
  typing.finish = finish;
  if (instant || reduced || !paras.length) { finish(); return; }
  const [step, ms] = SPEEDS[speed];
  enter(paras[0]);
  typing.timer = setInterval(() => {
    if (typing.wait > 0) { if (--typing.wait === 0 && typing.onEnter) { const f = typing.onEnter; typing.onEnter = null; f(); } return; }
    const q = paras[typing.p];
    if (voiced && !q.note && !q.failed) {
      if (waitList()) return;   // the chapter's list of clips is on its way (not for long)
      const c = clipOf(q);
      if (c) {
        // Read aloud: this paragraph's words come in with the voice (they are its captions); the next one waits for it.
        if (!q.asked) { q.asked = true; typing.sp = typing.p + 1; narr.speak(c).then((h) => { q.h = h; q.ready = true; if (!h) q.failed = true; else if (typing === me && !me.done) q.el.classList.add('speaking'); }); return; }
        if (!q.ready) return;   // its clip is on its way (LOAD_MS at most)
        if (q.h) {
          const at = q.h.at(), frac = Math.min(1, at / Math.max(0.3, q.h.dur * 0.96));
          typing.i = Math.max(typing.i, Math.floor(q.text.length * frac));
          q.shown.textContent = q.text.slice(0, typing.i); q.rest.textContent = q.text.slice(typing.i);
          if (at < q.h.dur && !q.h.ended) return;
          q.shown.textContent = q.text; q.rest.textContent = ''; q.el.classList.remove('speaking'); typing.i = q.text.length;
        }
      }
    }
    typing.i = Math.min(q.text.length, typing.i + step);
    q.shown.textContent = q.text.slice(0, typing.i); q.rest.textContent = q.text.slice(typing.i);
    if (typing.i < q.text.length) return;
    q.el.classList.add('typed');
    const spoke = !!q.h;
    typing.p++; typing.i = 0;
    if (typing.p >= paras.length) finish();
    else { const q2 = paras[typing.p]; typing.wait = Math.max(1, Math.round(((spoke ? narr.gapMs() : PAUSE[speed]) + (q2.cue && q2.cue.hit ? HIT_HOLD : 0)) / ms)); if (q2.cue && q2.cue.hit) { const at = typing.p; typing.onEnter = () => { if (typing && typing.p === at) enter(q2); }; } else enter(q2); }
  }, ms);
}
function stopTyping() { narr.stop(); if (typing) { clearInterval(typing.timer); typing = null; } }

// ── Beats ──
function save() {
  if (!game || !(config.features && config.features.saves !== false) || side) return;
  store.set(SAVE_KEY, { schema: 1, run: game.run(), cursor: game.cursor() });
}
// Every move the person makes goes through act(): the local game, and, while an agent sits in the together seat,
// the held run on the Worker too (engine/ui/seat-ui.js), in order.
function act(action, o = {}) {
  // A step that only brings this screen up to where the held run already stands is the screen catching up, not the
  // person's move: it is not sent, and it is allowed even where the person may not act (the agent drives).
  const catching = action.type === 'advance' && seatUi && seatUi.catchingUp(game);
  const r = game.act(action, catching ? { ...o, by: 'engine' } : o);
  if (__EVERY_ROAD_DEV__ && DEV && seatUi) { try { (window.__seatSends = window.__seatSends || []).push({ t: Math.round(performance.now()), path: 'LOCAL', a: action.type + (action.id ? ':' + action.id : ''), catching: !!catching, seated: seatUi.seated(), applying: seatUi.isApplying(), ok: r.ok !== false, now: `${game.run().events.length}/${game.cursor().beats}` }); } catch (e) { /* the checks' log only */ } }
  if (seatUi && r.ok !== false && !catching && !side) seatUi.mirror(action, o.by);   // (a side trip: nothing of it reaches the held run)
  if (seatUi && r.ok !== false) seatUi.logScreen(screenNow(r.beat));
  return r;
}
const screenNow = (beat) => { try { return beat && (beat.type === 'line' || beat.type === 'end' || beat.type === 'choice') ? idFor(contents, game, beat) : ''; } catch (e) { return ''; } };
// Back (K9): one screen back, a choice unmade; from the first page, the title. Never a dead end.
function goBack() {
  if (!kback || mode === 'gate') return;
  if (!sheet.hidden) { closeSettings(); return; }
  if (!kback.back()) backToGate();
}
if (kbackEl) kbackEl.addEventListener('click', (e) => { e.stopPropagation(); audio.play('boop'); goBack(); });
function pull() {
  save();
  const beat = act({ type: 'advance' }).beat;
  if (beat.type === 'end') return showEnd();
  if (beat.type === 'choice') return showChoices(beat);
  showLine(beat, false);
}
// Where you are: "Chapter 1 · Scene 2 · Mid-river"; in a chapter someone else tells, "Chapter 2 · Odalys · The road
// in" (engine/core/pov.js). Titles come from the chapter's data.
const chapterNo = (id) => Number(String(id).replace(/\D/g, '')) || 1;
function setCrumb(beat) {
  $('crumb').textContent = sceneLabel(chapterNo(beat.chapter), game.meta(), beat.scene, MAIN);
  syncPov();
}
// Who is telling this chapter. A chapter not told by the main narrator keeps its narrator in the top-left corner
// from its first screen to its end card: the face from the portrait set, the name under it.
const narratorArt = (who) => { const pick = portraitFor(String(who).toLowerCase()); return (art.items && art.items[pick.art]) ? artUrl(pick.art) : ''; };
// A mark, not a face (0.0.33, from a sister game: "mark": true on the art item): the round badges show it whole, not
// cropped to a face. A narrator with no picture at all gets a badge of their initial, never an empty circle.
const narratorMark = (who) => { const pick = portraitFor(String(who).toLowerCase()); return !!(art.items && art.items[pick.art] && art.items[pick.art].mark); };
const initialOf = (who) => (String(who).trim().match(/\p{L}|\p{N}/u) || [''])[0].toUpperCase();
function badge(img, who) { const url = narratorArt(who); img.style.backgroundImage = url ? `url("${url}")` : 'none'; img.dataset.mark = url && narratorMark(who) ? '1' : ''; img.dataset.initial = url ? '' : initialOf(who); return url; }
function syncPov() {
  const who = game ? narratorOf(game.meta(), MAIN) : MAIN; const on = !!game && who !== MAIN && mode !== 'end' && mode !== 'gate';
  const el = $('pov'); el.hidden = !on; app.classList.toggle('has-pov', on);
  if (on && el.dataset.who !== who) {
    el.dataset.who = who; badge($('povImg'), who);
    $('povName').textContent = who; $('povName').style.setProperty('--n', String(who.length)); el.setAttribute('aria-label', `Told by ${who}`);
  }
}
function hidePov() { $('pov').hidden = true; app.classList.remove('has-pov'); }
// The title card: a chapter someone other than the main narrator tells opens on one, and so does the first main
// chapter after it (engine/core/pov.js says when). Held until a tap or a key; it is not a game action, so no path
// can change because of it.
let povThen = null;
function showPovCard(c, then) {
  $('povcardKicker').textContent = `Chapter ${c.n}`; $('povcardTitle').textContent = c.title;
  $('povcardName').textContent = c.narrator; $('povcardName').style.setProperty('--n', String(c.narrator.length)); $('povcardLine').textContent = c.line;
  badge($('povcardImg'), c.narrator);
  povThen = then; $('povcard').hidden = false; app.dataset.card = 'pov';
  requestAnimationFrame(() => $('povcard').focus({ preventScroll: true }));
}
function closePovCard(go = true) {
  if (!povThen) return; const then = povThen; povThen = null;
  $('povcard').hidden = true; delete app.dataset.card;
  if (go) { audio.play('pick'); then(); }
}
// While the card is up, any tap or Continue key closes it and goes no further: caught before anything else sees it.
window.addEventListener('click', (e) => { if (!povThen || (e.target && e.target.closest && e.target.closest('.tools, .sheet'))) return; e.preventDefault(); e.stopPropagation(); closePovCard(); }, true);   // (the top bar and a sheet are their own: Settings opens over a title card, 0.0.30)
window.addEventListener('keydown', (e) => {
  if (!povThen || e.metaKey || e.ctrlKey || e.altKey || sheetUp()) return;   // (Settings opened over the card keeps its keys)
  if ([' ', 'Enter', 'ArrowRight', 'Escape'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) closePovCard(); }
}, true);
// Things on the art that can be touched. Touching one is logged; it never moves the story on.
function setSpots(beat) {
  const it = (art.items && art.items[`bg.${visual.bg}`]) || {};
  const list = (beat && beat.spots ? beat.spots : []).map((sp) => ({ ...sp, label: (game.spot(sp.id) || {}).label, say: (game.spot(sp.id) || {}).line }));
  // A find: the ones already found on this picture stay, dimmed, with their line on them.
  if (beat && beat.type === 'line' && list.some((sp) => sp.need) || (beat && findHere)) {
    const ch = contents.chapters.find((c) => c.id === game.chapter()) || {}, touched = new Set(game.run().events.filter((e) => e.point && e.point.startsWith('spot.')).map((e) => e.point.slice(5)));
    for (const sp of ch.spots || []) if (sp.need && sp.bg === visual.bg && touched.has(sp.id)) list.push({ id: sp.id, x: sp.x, y: sp.y, need: true, found: true, label: sp.label, say: sp.line });
  }
  artUi.setSpots(list, it.pos || '50% 50%', { whole: !!(beat && beat.type === 'line' && (beat.find || findHere)) });
}
let spotTimer = 0;
function touchSpot(id) {
  if (mode !== 'line' || !game) return;
  const sp = game.spot(id); let res;
  try { res = act({ type: 'touch', id }); } catch (e) { return; }
  audio.play('tick'); save();
  if (sp && sp.need) { if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) {} } setSpots(res.beat); showFind(res.beat); return; }   // a find: its line stays on the thing
  const el = $('spotline'); el.textContent = sp ? sp.line : ''; el.hidden = false;
  clearTimeout(spotTimer); spotTimer = setTimeout(() => { el.hidden = true; }, 6500);
  setSpots(res.beat);
}
// ── A find (a playtest, 2026-11-15, Storm Night 2·2·2): every glint on the picture is touched before the screen moves on.
// No timer. The ask line says what to find and how many are left; Continue shows once they are all found. After
// about 3 s with nothing done, a ghost hand taps the nearest one.
let findHere = false, findGhost = 0;
function showFind(beat) {
  const f = beat && beat.find; let line = $('findline');
  if (!line) { line = document.createElement('p'); line.id = 'findline'; line.className = 'findline'; line.setAttribute('aria-live', 'polite'); textEl.after(line); }
  clearTimeout(findGhost); document.querySelectorAll('.spots .sg-ghost').forEach((g) => g.remove());
  if (!f) { findHere = false; line.hidden = true; if (mode === 'line' && typing && typing.done) moreEl.classList.add('on'); return; }
  findHere = true; line.hidden = false; moreEl.classList.remove('on');
  const all = f.left + ((contents.chapters.find((c) => c.id === game.chapter()) || {}).spots || []).filter((sp) => sp.need && sp.bg === visual.bg && game.run().events.some((e) => e.point === `spot.${sp.id}`)).length;
  line.textContent = f.ask || 'Find them.'; const sm = document.createElement('small'); sm.textContent = `${all - f.left} of ${all} found`; line.append(sm);
  findGhost = setTimeout(function nudge() {
    if (!findHere || mode !== 'line') return;
    const sp = document.querySelector('.spots .spot.need:not(.found)'); if (!sp) return;
    const g = document.createElement('span'); g.className = 'sg-ghost press'; g.setAttribute('aria-hidden', 'true'); g.style.left = sp.style.left; g.style.top = sp.style.top; g.style.position = 'absolute'; sp.parentNode.append(g);
    setTimeout(() => g.remove(), 1200); findGhost = setTimeout(nudge, 3600);
  }, 3000);
}
function showLine(beat, instant) {
  setMode('line');
  if (__EVERY_ROAD_DEV__ && devPlay) devPlay.onScreen(beat);
  if (kback) kback.onScreen(beat);
  unreserve(); choicebox.hidden = true; moreEl.classList.remove('on');
  const bgBefore = visual.bg;
  applyTags(beat.tags, instant);
  if (visual.bg !== bgBefore) artUi.reset();
  findHere = !!beat.find; if ($('findline')) $('findline').hidden = true;
  setCrumb(beat); setSpots(beat); $('spotline').hidden = true; refreshStickers();
  panelScene(`${beat.chapter || ''}:${beat.scene || visual.bg || ''}`);   // a moved window goes back at a new scene
  const t = beat.tags;
  textEl.className = 'text' + (t.consequence ? ' consequence' : '') + (t.speaker ? ' spoken' : '');
  if (t.speaker) { speakerEl.hidden = false; speakerEl.textContent = t.speaker; } else speakerEl.hidden = true;
  const full = t.speaker ? `“${beat.text}”` : beat.text;
  pendingChoice = beat.choiceNext;
  panel.scrollTop = 0;
  requestAnimationFrame(measurePanel);
  // A choice against the clock (a countdown, a press-and-hold) is on screen from the start of its passage, so the
  // reader sees it while the words come and can time it (UX rule R11). Its countdown counts from the start of the
  // passage, once. A tap on the words then only finishes them: it never touches the choice, its clock or its input.
  const againstClock = beat.choiceNext && (Number(t.timed) > 0 || Number(t.hold) > 0);
  const payoff = DEMO && typeof t.payoff === 'string' ? demoPayoff(beat, t) : null;
  const go = () => {
    lastRead = { at: performance.now(), words: wordsIn(beat.text) };
    let early = null;
    // The choice that follows is laid out under the words before the first of them comes: there, taking its room,
    // not yet seen. So the panel has its full height from the start and nothing moves when the choice shows, at any
    // text speed (UX rule R12). A choice against the clock is put up for real, below; a full-screen game's room is
    // the button that opens it.
    if (pendingChoice && !againstClock) { const cp0 = game.peek(); if (cp0) reserveChoices(cp0); }
    type(full, () => {
      if (early) { if (early.wait) { const cp = early.wait; early.wait = null; showChoices(cp); } return; }   // already up
      if (pendingChoice) { pendingChoice = false; const nb = act({ type: 'advance' }).beat; if (nb.type === 'choice') showChoices(nb); else if (nb.type === 'end') showEnd(); else moreEl.classList.add('on'); }   // (a step refused, in a seat where it is not the person's: the screen stays, and the held run's next word re-plays it)
      else if (mode === 'line' && beat.find) showFind(game.observe());
      else if (mode === 'line') moreEl.classList.add('on');
    }, instant || (KIDS && !narr.on()), cueOf(t), payoff);
    if (pendingChoice && againstClock) {   // still typing: put the choice up now
      pendingChoice = false; early = {};
      const cp = act({ type: 'advance' }).beat;
      const plugin = cp.game ? MINIGAMES[cp.game.id] : null;
      if (plugin && plugin.fullscreen) early.wait = cp;   // a full-screen game covers the words: it waits for them
      else showChoices(cp, { reading: true });
    }
  };
  const card = game.seen().length === 1 ? povCard(contents.chapters, game.chapter(), MAIN) : null;   // the chapter's first screen
  if (card) showPovCard(card, go); else go();
}
// A choice point may be run by a mini-game plug-in (engine/minigames/): it can dress a button (press and hold) and
// start the shared countdown. What the gesture means is decided by the engine, not here.
let current = null;
let fullUi = null;
let lastDie = null;   // the die on screen, so a throw the agent made (a hand-off) can be shown tumbling
const fullDone = (input) => { fullUi = null; audio.play('pick'); pick(null, true, input); };   // a full-screen game's result goes back through the same door as every other pick
const ui = {
  countdown: (ms, o) => startTimer(ms, o), makeHold: (b, c, need, live = true, cp = null) => makeHold(b, c, need, live, cp), makeGrip: (b, c, slack, live = true, cp = null) => makeGrip(b, c, slack, live, cp),
  // The die: thrown once; the engine says what it shows (pick), then it tumbles and lands before the story moves.
  die: (cp, live) => {
    const g = cp.game || {};
    const die = lastDie = drawDie(choicesEl, { sides: g.sides || 6, faces: g.faces || 0, label: g.label, fine: window.matchMedia('(pointer: fine)').matches, live, onThrow: (flick) => {
      if (mode !== 'choice' || !choicesEl.classList.contains('ready')) return false;
      pick(null, false, { kind: 'roll' }, 'human', (res, done) => { const ev = (res.events || []).find((e) => e.data && Number.isInteger(e.data.face)) || { data: { face: 1, total: 1 } }; audio.play('tick'); tumble(die, { face: ev.data.face, total: ev.data.total, shown: ev.data.shown || 0, reduced, flick }, done); });
      return true;
    } });
  },
  // Three stones: one is taken, then all three turn (what was passed up), then the story moves.
  stones: (cp, live) => {
    const g = cp.game || {}, faces = ((game.meta().games || {})[cp.point] || {}).faces || {};
    const stones = drawStones(choicesEl, cp.choices.filter((c) => !c.hidden), { glint: g.glint, noun: g.noun, live, onPick: (id) => pick(id, false, undefined, 'human', (res, done) => turnStones(stones, id, faces, { reduced }, done)) });
  },
  layers: (cp) => { fullUi = runLayers({ host: app, game: cp.game, artUrl: artUrl(`bg.${visual.bg}`), reduced, onDone: fullDone }); },
  trace: (cp) => { fullUi = runTrace({ host: app, game: cp.game, choices: cp.choices, artUrl: artUrl(`bg.${visual.bg}`), picture: cp.game.art ? artUrl(`bg.${cp.game.art}`) : null, pos: posOf(cp.game.art) || '50% 50%', audio, reduced, onDone: fullDone }); },
  gather: (cp) => {
    const tg = cp.game.targets && cp.game.targets[visual.bg];   // the animals painted in this picture
    fullUi = tg ? runHerd({ host: app, game: cp.game, targets: tg, artUrl: artUrl(`bg.${visual.bg}`), audio, reduced, relaxed, onDone: fullDone }) : runGather({ host: app, game: cp.game, artUrl: artUrl(`bg.${visual.bg}`), reduced, relaxed, onDone: fullDone });
    gameClock(cp);
  },
  // On the picture (engine/ui/scene-games.js): a picture named by the chapter, or the scene's own.
  whistle: (cp, from) => { fullUi = runWhistle({ host: app, game: { ...cp.game, art: (cp.game.art && cp.game.art.length ? cp.game.art : [visual.bg]) }, artUrl: (k) => artUrl(`bg.${k}`), posOf, audio, reduced, relaxed, from, onDone: fullDone }); gameClock(cp); },
  tug: (cp) => { fullUi = runTug({ host: app, game: cp.game, artUrl: (k) => artUrl(`bg.${k}`), posOf, audio, reduced, relaxed, onDone: fullDone }); gameClock(cp); },
  lift: (cp) => { fullUi = runLift({ host: app, game: cp.game, artUrl: (k) => artUrl(`bg.${k}`), posOf, audio, reduced, relaxed, onDone: fullDone }); gameClock(cp); },
  // Pick your cast (engine/ui/cast-ui.js): big picture cards, no clock.
  cast: (cp) => { fullUi = runCast({ host: app, game: cp.game, ask: cp.ask, artUrl: (k) => artUrl(k), audio, reduced, onDone: fullDone, onBack: () => { fullUi = null; choicebox.hidden = false; } }); },
};
// A game on the picture keeps its own clock, from its own press: the agent in the seat is told how long it has.
function gameClock(cp) { const sec = Number(cp.game && cp.game.seconds) || 0; if (seatUi && sec) seatUi.clock(sec * (relaxed ? 2 : 1) * 1000 + LEAD_MS); }
// The question and its options, drawn into the box. live: the real thing (a plug-in may dress a button); not live:
// the same words in the same boxes, to hold the room (reserveChoices).
// Co-op: a button under the options hands this one choice to the agent ("Let Scout roll"). It is drawn with the
// room held for the choice too (live or not), so nothing moves when the choice shows. Not at a choice against the clock.
function drawHandOff(cp, live) {
  if (!seatUi || !seatUi.canHandOff(cp) || app.dataset.card === 'pov') return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'handoff'; b.id = 'handOff'; b.dataset.label = seatUi.handOffLabel(cp);
  const w = document.createElement('span'); w.className = 'handoff-words'; w.textContent = b.dataset.label; const sm = document.createElement('small'); sm.textContent = 'one tap: this one choice is theirs';
  b.append(w, sm);
  if (live) b.addEventListener('click', (ev) => {
    ev.stopPropagation(); if (mode !== 'choice' || current !== cp || !choicesEl.classList.contains('ready') || fullUi) return;
    let r; try { r = act({ type: 'handoff' }); } catch (e) { return; }
    if (r && r.ok !== false) { audio.play('tick'); save(); seatUi.handedOver(cp); }
  });
  choicesEl.append(b);
}
function drawChoices(cp, plugin, live) { drawOptions(cp, plugin, live); drawHandOff(cp, live); if (seatUi) seatUi.redraw(); }
function drawOptions(cp, plugin, live) {
  askEl.textContent = cp.ask || 'What do you do?';
  choicesEl.textContent = ''; choicesEl.className = 'choices';
  timerEl.hidden = !cp.timed || !!(plugin && plugin.fullscreen);   // a game on its own screen keeps its own clock, from its own press
  timerBar.style.transform = 'scaleX(1)';
  // A full-screen game never covers words the reader has not finished: it opens on their own press (UX rule M5).
  if (plugin && plugin.fullscreen) {
    choicesEl.classList.add('single');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'choice start'; b.dataset.id = 'start';
    const k = document.createElement('kbd'); k.textContent = '1';
    b.append(k, document.createTextNode((cp.game && cp.game.start) || plugin.start || 'Begin'));
    if (live) {
      const open = (from) => { if (mode !== 'choice' || !choicesEl.classList.contains('ready') || fullUi) return; audio.play('tick'); choicebox.hidden = true; plugin.mount(ui, cp, from); if (seatUi) seatUi.redraw(); };
      b.addEventListener('click', (ev) => { ev.stopPropagation(); open(null); });
      // A game played by a drag (the whistle) starts on the press itself: press the button and drag, in one go. A
      // plain tap on it only opens the picture (a playtest, 2026-11-16: the open-then-drag step was easy to miss).
      if (plugin.pressStarts) { b.classList.add('press'); b.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse' && ev.button !== 0) return; ev.stopPropagation(); open({ x: ev.clientX, y: ev.clientY, id: ev.pointerId }); }); }
    }
    choicesEl.append(b); return;
  }
  if (plugin && plugin.render && plugin.render(ui, cp, live)) return;   // a game that draws its own (the die, the stones)
  const visible = cp.choices.filter((c) => !c.hidden);
  choicesEl.classList.toggle('single', visible.length === 1);
  visible.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'choice'; b.dataset.id = c.id;
    if (plugin && plugin.decorate && plugin.decorate(ui, b, c, i, cp, live)) { choicesEl.append(b); return; }
    const k = document.createElement('kbd'); k.textContent = String(i + 1);
    b.append(k, document.createTextNode(c.text));
    if (live) b.addEventListener('click', (ev) => { ev.stopPropagation(); pick(c.id); });
    choicesEl.append(b);
  });
}
// Room held for a choice while the words above it come (R12). The demo note for it is worked out once, here, and
// kept for when the choice shows.
let reserved = null;
function reserveChoices(cp) {
  reserved = { key: `${cp.chapter}:${cp.point}:${cp.choices.map((c) => c.id).join(',')}`, note: demoChoiceNote(cp) };
  drawChoices(cp, cp.game ? MINIGAMES[cp.game.id] : null, false); fillNote(reserved.note);
  choicebox.classList.add('reserved'); choicebox.inert = true; choicebox.setAttribute('aria-hidden', 'true'); app.classList.add('reserving');
  choicebox.hidden = false;
}
function unreserve() { reserved = null; choicebox.classList.remove('reserved'); choicebox.inert = false; choicebox.removeAttribute('aria-hidden'); app.classList.remove('reserving'); }
function showChoices(cp, { reading = false } = {}) {
  current = cp;
  if (__EVERY_ROAD_DEV__ && devPlay) devPlay.onScreen(cp);
  if (kback) kback.onScreen(cp);
  const plugin = cp.game ? MINIGAMES[cp.game.id] : null;
  setSpots(null); $('spotline').hidden = true; setCrumb(cp); refreshStickers();
  const held = reserved && reserved.key === `${cp.chapter}:${cp.point}:${cp.choices.map((c) => c.id).join(',')}` ? reserved : null;
  unreserve();
  setMode('choice');
  app.dataset.timed = cp.timed ? '1' : '0';
  moreEl.classList.remove('on');
  drawChoices(cp, plugin, true);
  // Narration: the question is read after the passage above it (the options are not read: they are buttons).
  // A choice that is up from the first word (against the clock, R11) waits for its passage's voice: the question is
  // read when the passage has been.
  if (cp.ask && narr.on() && game) { const c = narr.clipFor(game.chapter(), cp.ask); if (c) { if (typing && !typing.done) typing.askClip = c; else narr.add(c); } }
  // The together seat: a choice may be the agent's (it decides, or it is playing). Then no clock runs here, and a tap
  // on an option suggests it to the agent instead of taking it.
  const turn = seatUi ? seatUi.atChoice(cp) : { yours: true, countdown: true };
  app.dataset.choiceMine = turn.yours ? '1' : '0';
  if (!turn.yours) { const w = document.createElement('p'); w.className = 'seat-waiting'; w.id = 'seatWaiting'; w.textContent = turn.suggest ? 'Your agent is deciding. Tap an option to suggest it.' : 'Your agent is playing this one.'; choicesEl.append(w); }
  fillNote(held ? held.note : demoChoiceNote(cp));   // demo mode (D2): laid out with the choice, so nothing moves when it shows
  choicebox.hidden = false;
  // Brought into view. While the words above are still coming (reading), the panel stays where the words start; it
  // is laid out in full from the start (words not yet shown keep their place), so nothing moves under a finger.
  // A screen that fits has nothing to scroll: the room was held, so nothing moves. One taller than the panel is
  // brought down to its choice once, after the words are out (eased, unless motion is reduced).
  requestAnimationFrame(() => { if (!reading && moreBelow() > 4) panel.scrollTo({ top: panel.scrollHeight, behavior: reduced ? 'auto' : 'smooth' }); measurePanel(); });
  // Buttons arm after a short beat so a "continue" tap can't land on one by accident.
  setTimeout(() => {
    if (mode !== 'choice') return;
    choicesEl.classList.add('ready');
    if (app.dataset.choiceMine === '0') return;   // the agent's choice: nothing of ours runs
    // What starts now: a countdown, or a game's own (a game on its own screen opens on the reader's press, drawChoices).
    const arm = () => {
      if (mode !== 'choice' || current !== cp || (plugin && plugin.fullscreen)) return;
      if (plugin && plugin.mount) plugin.mount(ui, cp); else if (cp.timed) startTimer(cp.timed * 1000);
    };
    // Co-op, with the agent there: "<name> is thinking…" for a few seconds, or until its advice lands. The options
    // are live all the while (a tap goes through); the clock starts only after it (engine/ui/seat-ui.js, holdFor).
    if (seatUi) seatUi.holdFor(arm); else arm();
  }, 380);
}
// How long the bar holds before it starts: what is left of the reading time for the screen above the choice, the
// question and the options, then the grace. Counted from when that screen started to appear (it is fully on screen
// by the time the choices are).
// Read aloud, the voice finishes first (0.0.33, from a sister game's voice-speed check, 2026-11-21: a countdown's reading
// time counted only the words, so on a screen of several voiced paragraphs the bar could run before the voice was
// through): what it is saying and has queued (engine/ui/narration.js), and, while the words are still coming in with it,
// the paragraphs it has not started yet, all in real time at the voice's speed.
function voiceLeftMs() {
  let ms = narr.remainingMs();
  if (narr.on() && typing && !typing.done && typing.voiced && typing.paras) {
    for (const q of typing.paras.slice(typing.sp)) if (q.clip && !q.failed && !q.note) ms += q.clip.ms / narr.rate() + narr.gapMs();
    if (typing.askClip) ms += typing.askClip.ms / narr.rate() + narr.gapMs();
  }
  return Math.round(ms);
}
function readingWait(cp) {
  if (fastReading) return 0;
  const words = lastRead.words + wordsIn(cp && cp.ask) + ((cp && cp.choices) || []).reduce((a, c) => a + wordsIn(c.text), 0);
  return Math.round(Math.max(0, lastRead.at + readMs(words, READING) - performance.now(), voiceLeftMs()) + GRACE_MS);
}
// The countdown, end to end: reading time (readingWait), then the story's own window (its timed: tag, doubled by
// Relaxed timing). The bar is full and still for the first part of the reading time (stillMs: half of it, and never
// more than reading.stillMaxMs); through the rest of it it
// drains to half; in the story's window it turns urgent and drains the other half, faster, with a beat each second.
// Where the bar ends and what the countdown falls to are unchanged: no path can move.
// No countdown starts before what it is about can be seen (UX rule R13): the options are in the page, shown and
// armed. They always are by the time a plug-in asks for the countdown; if ever they are not, it waits for them.
const targetsUp = () => !choicebox.hidden && !choicebox.classList.contains('reserved') && choicesEl.classList.contains('ready') && choicesEl.children.length > 0;
function startTimer(ms, { relax = true, tries = 0 } = {}) {
  if (KIDS) return;   // the kids edition has no clock anywhere (the config check refuses one; this is the second lock)
  if (!targetsUp() && tries < 120) { const cp = current; requestAnimationFrame(() => { if (mode === 'choice' && current === cp && !timed) startTimer(ms, { relax, tries: tries + 1 }); }); return; }
  stopCountdown();   // not stopTimer(): a press-and-hold button may already be armed and must survive
  if (relaxed && relax) ms *= 2;   // a grip's pull keeps its length; Relaxed timing gives its grip more slack instead
  const wait = readingWait(current), lead = stillMs(wait, READING), t = performance.now();
  timed = { t0: t + lead, tWin: t + wait, ms, wait, lead, lastBeat: -1, raf: 0, timeout: 0, started: t, targets: targetsUp() };
  const share = wait > lead ? 0.5 : 0;   // how much of the bar the reading part takes (none when there is no reading part)
  timerEl.classList.toggle('held', lead > 0); timerEl.classList.remove('urgent');
  const step = (now) => {
    if (!timed) return;
    if (now < timed.t0) { timerBar.style.transform = 'scaleX(1)'; timed.raf = requestAnimationFrame(step); return; }   // still reading: full and still
    timerEl.classList.remove('held');
    let left;
    if (now < timed.tWin) left = 1 - share * ((now - timed.t0) / (timed.tWin - timed.t0));   // the reader has to pick up pace
    else {
      if (!timerEl.classList.contains('urgent')) timerEl.classList.add('urgent');   // now it is real
      const p = Math.min(1, (now - timed.tWin) / ms); left = (1 - share) * (1 - p);
      const sec = Math.floor((now - timed.tWin) / 1000);
      if (sec !== timed.lastBeat && p < 1) { timed.lastBeat = sec; audio.play('beat'); }
    }
    timerBar.style.transform = `scaleX(${Math.max(0, left).toFixed(4)})`;
    if (left > 0) timed.raf = requestAnimationFrame(step);
  };
  timed.step = step;
  timed.raf = requestAnimationFrame(step);
  timed.timeout = setTimeout(timeUp, wait + ms);   // setTimeout, so it still fires in a background tab
  if (seatUi) seatUi.clock(wait + ms);   // the agent in the seat is told how long is left
  if (clockPaused) stopFor(timed, performance.now());   // it came up behind a sheet: it waits there until the last one closes
}
// Settings on a countdown's screen (0.0.33, from a sister game: mute and Settings top-right on every screen, a
// countdown's and a full-screen game's included). While any sheet is open over the screen (Settings, the Saves and
// Chapters sheets reached from it, the choice map, a dev sheet, the seat panel) every clock stands still
// (engine/ui/pause.js): the countdown (its bar and its deadline), a keep hold's pull, the full-screen games' clocks. When
// the last sheet closes they go on from where they were; a keep hold gets its whole slack back (the hand that opened
// Settings let go of it). A countdown that comes up while a sheet is open waits from its first moment. Nothing else
// changes: where the bar ends and what it falls to are the same.
var clockPaused = 0;   // var: a boot path can reach startTimer before this line runs
function stopFor(T, now) { if (!T || T.stoppedAt) return; T.stoppedAt = now; cancelAnimationFrame(T.raf); clearTimeout(T.timeout); }
function pauseClock() { if (clockPaused) return; clockPaused = performance.now(); setClocksPaused(true); if (timed && mode === 'choice') stopFor(timed, clockPaused); }
function resumeClock() {
  if (!clockPaused) return; clockPaused = 0; setClocksPaused(false);
  const T = timed; if (!T || !T.stoppedAt) return; const now = performance.now(), dt = now - T.stoppedAt; T.stoppedAt = 0;
  if (mode !== 'choice' || T.fired) return;   // over already: nothing to start again (and never a second fire)
  for (const k of ['t0', 'tWin', 'started']) if (typeof T[k] === 'number') T[k] += dt;
  if (hold && hold.grip) {
    if (hold.pic) { if (hold.pullAt) { hold.pullAt = now; hold.took = false; } hold.upAt = 0; }   // the whole slack again to take hold
    else { hold.held = hold.need; hold.last = 0; }
  }
  const left = Math.max(0, T.started + T.wait + T.ms - now);
  T.timeout = setTimeout(timeUp, left);
  if (T.step) T.raf = requestAnimationFrame(T.step);
  if (seatUi) seatUi.clock(left);
}
// Every sheet's coming and going lands here, once the click that caused it is done (Settings > Saves closes one sheet
// and opens another in the same click: the clocks stay stopped through it).
let clockSync = false;
const anySheetUp = () => sheetUp() || !!mapSheet;
function syncClock() { if (clockSync) return; clockSync = true; queueMicrotask(() => { clockSync = false; if (anySheetUp()) pauseClock(); else resumeClock(); }); }
// The countdown has run out. A press that is under way is never cut off (UX rule R9): while a finger, the mouse or a
// key is down on the hold button, or on any option, the countdown waits. Letting go decides it: a full meter or a
// tap that lands takes that option; anything else takes the fallback, as it would have.
function timeUp() {
  if (mode !== 'choice' || !timed) return;
  timed.fired = true;   // once fired, a resume never arms it again
  if (hold && hold.grip) { const kept = hold.held > 0; if (kept) audio.play('pick'); pick(kept ? hold.id : null, true, kept ? { kind: 'held' } : { kind: 'timeout' }); return; }   // the pull is over: a grip that lasted has held
  if ((hold && hold.by.size) || pressing.size) { timed.over = true; timerEl.classList.add('over'); return; }
  pick(null, true, { kind: 'timeout' });
}
function stopCountdown() { if (timed) { cancelAnimationFrame(timed.raf); clearTimeout(timed.timeout); clearTimeout(timed.late); timed = null; } timerEl.classList.remove('over'); }
function stopTimer() { stopCountdown(); pressing.clear(); react.clear(); if (hold) { cancelAnimationFrame(hold.raf); hold = null; } if (fullUi) { fullUi.destroy(); fullUi = null; } audio.stopGameSounds(); }   // every screen change comes through here: nothing of the last screen's game may still sound
// Pointers that went down on an option and have not come up yet. A tap is taken on the way up (the click), so a
// countdown that ends while a finger is still down gives the click a moment to land before the fallback is taken.
const pressing = new Set();
choicesEl.addEventListener('pointerdown', (ev) => { if (mode === 'choice' && ev.target.closest('.choice')) pressing.add(ev.pointerId); });
choicesEl.addEventListener('click', (ev) => {   // the agent's choice: a tap suggests (together, it decides) or does nothing (watch)
  if (!seatUi || app.dataset.choiceMine !== '0') return;
  ev.stopPropagation(); ev.preventDefault();
  const b = ev.target.closest('.choice'); if (!b || !b.dataset.id || seatUi.mode() === 'watch') return;
  seatUi.suggest(b.dataset.id).then((ok) => { if (ok) { for (const x of choicesEl.querySelectorAll('.choice')) x.classList.toggle('suggested', x === b); } });
}, true);
function pointerGone(ev) {
  if (hold) hold.release(`p${ev.pointerId}`, ev.type);
  if (!pressing.delete(ev.pointerId) || pressing.size) return;
  if (timed && timed.over && !(hold && hold.by.size)) { clearTimeout(timed.late); timed.late = setTimeout(timeUp, 160); }
}
window.addEventListener('pointerup', pointerGone, true); window.addEventListener('pointercancel', pointerGone, true);
// A press cannot outlive the page losing the screen or the keyboard: the key-up or finger-up would never arrive.
window.addEventListener('blur', () => { if (hold) hold.releaseAll(); pressing.clear(); if (timed && timed.over) timeUp(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && hold) hold.releaseAll(); });

// Press and hold. The bar fills while the button is held and drains (faster) when it is let go.
// Filling it takes the choice; if the countdown runs out first, the hidden fallback is taken instead.
//
// What counts as holding (each is a source; the button is down while any source is): a finger or the mouse on the
// button (pointer events, and touch events beside them, so a browser that cancels one still has the other), and
// Space, Enter or 1 on the keyboard, wherever the focus is. A press counts from the moment the button is on the page:
// it does not wait for the options to arm, because a press that began a moment early and is still down is a press.
// A source is let go only by its own up or cancel; a lost pointer capture by itself lets nothing go.
let hold = null;
const HOLD_KEYS = new Set([' ', 'Enter', '1']);
function holdButton(b, c, hintText, cls = '') {
  b.classList.add('hold'); if (cls) b.classList.add(cls);
  const fill = document.createElement('span'); fill.className = 'hold-fill';
  const label = document.createElement('span'); label.className = 'hold-label'; label.textContent = c.text;
  const hint = document.createElement('small'); hint.textContent = hintText;
  b.append(fill, label, hint);
  return fill;
}
// What counts as holding, for a hold and a grip alike: st.by is the set of sources that are down.
function armPress(b, st, live, also = null) {
  const all = also ? [b, also] : [b];   // the button, and the ring on the picture when there is one: either is the press
  // Dev sandbox only: say what the page saw, so a press that did nothing on a real device can be told apart.
  const say = (t) => { if (__EVERY_ROAD_DEV__ && devUi) devUi.note(`${st.grip ? 'grip' : 'hold'} · ${t} · meter ${Math.round((st.held / st.need) * 100)}%`); };
  const NAMES = { p: 'pointer', t: 'touch', k: 'key' };
  st.press = (src, what = '') => {
    if (!live() || st.by.has(src)) return;
    if (!st.by.size) { st.downAt = performance.now(); for (const x of all) x.classList.add('down'); if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) {} } }
    st.by.add(src); say(`down: ${NAMES[src[0]]}${what ? ` (${what})` : ''}`);
  };
  st.release = (src, why = '') => {
    if (!st.by.delete(src)) return;
    if (!st.by.size) {
      for (const x of all) x.classList.remove('down');
      // A tap, not a hold, while the words are still coming is Continue, as on any other screen (a joint play, 2026-11-17:
      // Space and Enter did nothing on a grip). Once the pull has begun a press is the grip, never Continue.
      if (mode === 'choice' && hold === st && typing && !typing.done && performance.now() - (st.downAt || 0) < 300 && !(timed && performance.now() >= timed.tWin)) { typing.finish(); requestAnimationFrame(markScroll); }
    }
    say(`up: ${NAMES[src[0]]}${why ? ` (${why})` : ''}${st.by.size ? ', still held' : ''}`);
  };
  st.releaseAll = () => { st.by.clear(); for (const x of all) x.classList.remove('down'); };
  for (const b of all) armOne(b, st);
}
function armOne(b, st) {
  b.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    st.press(`p${ev.pointerId}`, ev.pointerType);
    if (b.setPointerCapture) { try { b.setPointerCapture(ev.pointerId); } catch (e) {} }   // so the up arrives even if the finger slides off
  });
  // Touch events beside the pointer events. Stopping a touchstart is also what keeps a phone's own long-press
  // (selection, callout, magnifier) from taking the finger away half-way through.
  b.addEventListener('touchstart', (ev) => { ev.preventDefault(); ev.stopPropagation(); st.press('touch', 'touchstart'); }, { passive: false });
  for (const name of ['touchend', 'touchcancel']) b.addEventListener(name, (ev) => { if (!ev.targetTouches || !ev.targetTouches.length) st.release('touch', name); });
  b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); });
  b.addEventListener('contextmenu', (ev) => ev.preventDefault());
}
// The picture reacts (2026-11-16). Where the chapter gives the point a place on the picture (chapter.json "games":
// { "<point>": { "ring": [x, y] } }), an amber ring sits on that thing, the ring is one more way to press, and the
// picture pushes slowly in toward it as the hold fills (by a fifth at full) and eases back when it is let go. No
// new art: the same picture, scaled about that point. With motion reduced nothing moves and the bar says it all.
const react = {
  ring: null,
  place(cp, label) { const r = cp && cp.game && Array.isArray(cp.game.ring) ? cp.game.ring : null; if (!r) return null; react.ring = artUi.setRing({ x: Number(r[0]), y: Number(r[1]), label }, posOf(visual.bg)); app.classList.add('ringing'); return react.ring; },
  push(p) { if (reduced) return; const w = $('bgwrap'); w.classList.add('reacting'); w.style.setProperty('--rz', (1 + 0.2 * Math.max(0, Math.min(1, p))).toFixed(4)); },
  tremble(on) { if (!reduced) $('bgwrap').classList.toggle('trembling', !!on); },
  // The flinch: a short hard recoil, when a keep-hold is let go.
  // A quiet beat (a keep-hold's "soft": true, 0.0.33): nothing moves; the picture glows once, slowly. Reduced motion: nothing.
  glow() { react.tremble(false); react.push(0); if (reduced) return; const w = $('bgwrap'); w.classList.remove('glow'); void w.offsetWidth; w.classList.add('glow'); setTimeout(() => w.classList.remove('glow'), 1900); },
  jerk() { react.tremble(false); if (reduced) return; const w = $('bgwrap'); w.classList.add('reacting', 'jerk'); w.style.setProperty('--rz', '0.97'); setTimeout(() => { w.classList.remove('jerk'); w.style.setProperty('--rz', '1'); }, 320); },
  clear() {
    const w = $('bgwrap'); if (react.ring) { artUi.setRing(null); react.ring = null; } app.classList.remove('ringing'); w.classList.remove('trembling');
    if (!w.classList.contains('jerk')) w.style.setProperty('--rz', '1');
    setTimeout(() => { if (!react.ring && !w.classList.contains('jerk')) w.classList.remove('reacting'); }, 700);
  },
  state: () => { const w = $('bgwrap'); return { ring: !!react.ring && !react.ring.hidden, push: Math.round((Number(w.style.getPropertyValue('--rz')) || 1) * 1000) / 1000, trembling: w.classList.contains('trembling'), jerk: w.classList.contains('jerk'), glow: w.classList.contains('glow') }; },
};
function makeHold(b, c, need, isLive = true, cp = null) {
  const fill = holdButton(b, c, window.matchMedia('(pointer: fine)').matches ? 'press and hold · or hold Space' : 'press and hold');
  if (!isLive) return;
  const ring = react.place(cp, c.text);
  const st = hold = { id: c.id, need, held: 0, by: new Set(), last: 0, raf: 0 };
  const live = () => hold === st && mode === 'choice';
  const loop = (now) => {
    if (!live()) return;
    if (clocksPaused()) { st.last = now; st.raf = requestAnimationFrame(loop); return; }   // a sheet is open: the meter stands still (outside review L5)
    const dt = st.last ? Math.min(100, now - st.last) : 0; st.last = now;
    st.held = st.by.size ? Math.min(need, st.held + dt) : Math.max(0, st.held - dt * 1.6);
    fill.style.transform = `scaleX(${(st.held / need).toFixed(4)})`;
    if (ring) react.push(st.held / need);
    if (st.held >= need) { b.classList.add('done'); pick(c.id, true, { kind: 'held' }); audio.play('pick'); return; }
    if (timed && timed.over && !st.by.size) { pick(null, true, { kind: 'timeout' }); return; }   // let go short of full, after time was up
    st.raf = requestAnimationFrame(loop);
  };
  armPress(b, st, live, ring);
  st.raf = requestAnimationFrame(loop);
}
// Keep hold. The reverse of a press-and-hold: the meter is the reader's grip. It starts full, and runs down only
// while they are not holding, and only once the pull has begun (the reading time is over: the bar has turned). It
// forgives `slack` ms of letting go in all (twice that with Relaxed timing); holding wins a little back. A grip that
// lasts to the end of the pull has held (timeUp); one that runs out lets go, and the hidden fallback is taken.
// A press counts from the moment the button is on the page, like a hold's.
// On the picture (2026-11-16; chapter.json "games": { "<point>": { "ring": [x, y], "pull": "Keep holding. Don't let
// go." } }): there is no bar. At the pull the ask line says the chapter's "pull" words. While it is held the picture
// pushes in on the thing with a slight tremble. Letting go for more than FLINCH_MS is the flinch: the picture jerks
// back and the let-go option is taken at once, so the result shows and nothing is won back. A finger's bounce shorter
// than that is not a flinch. Before the first press, the grip's slack is the time allowed to take hold. With motion
// reduced it is the bar, as it always was.
const FLINCH_MS = 150;
function makeGrip(b, c, slack, isLive = true, cp = null) {
  const fill = holdButton(b, c, window.matchMedia('(pointer: fine)').matches ? 'press and keep hold · or hold Space' : 'press and keep hold', 'grip');
  fill.style.transform = 'scaleX(1)';
  if (!isLive) return;
  if (relaxed) slack *= 2;
  const ring = reduced ? null : react.place(cp, c.text);
  if (ring) {
    b.classList.add('nobar'); fill.hidden = true;
    const st = hold = { id: c.id, grip: true, pic: true, need: slack, held: slack, by: new Set(), last: 0, raf: 0, pullAt: 0, upAt: 0, took: false };
    const live = () => hold === st && mode === 'choice';
    const bounce = FLINCH_MS * (relaxed ? 2 : 1);
    const loop = (now) => {
      if (!live()) return;
      if (clocksPaused()) { st.raf = requestAnimationFrame(loop); return; }   // a sheet is open: the pull stands still
      const pulling = !!timed && now >= timed.tWin, down = st.by.size > 0;
      if (pulling && !st.pullAt) { st.pullAt = now; st.took = down; st.upAt = down ? 0 : now; if (cp.game.pull) askEl.textContent = cp.game.pull; b.classList.add('pulling'); }
      if (down) { st.took = st.took || pulling; st.upAt = 0; } else if (!st.upAt) st.upAt = now;
      if (pulling) {
        st.held = down ? slack : 0;   // (what the countdown's end reads: held to the end, it has held)
        if (down) { react.push(0.25 + 0.75 * Math.min(1, (now - timed.tWin) / timed.ms)); react.tremble(true); }
        else {
          react.tremble(false);
          // Let go: after a bounce's grace it is a flinch. Never taken hold of: the slack is the time there was to.
          if (st.took ? now - st.upAt > bounce : now - st.pullAt > slack) { const soft = !!(cp.game && cp.game.soft); b.classList.add('slipping'); if (soft) react.glow(); else { react.jerk(); audio.play('miss'); } if (navigator.vibrate) { try { navigator.vibrate(soft ? 12 : [70, 40, 70]); } catch (e) {} } pick(null, true, { kind: 'timeout' }); return; }
        }
      } else if (down) react.push(0.25); else react.push(0);
      st.raf = requestAnimationFrame(loop);
    };
    armPress(b, st, live, ring);
    st.raf = requestAnimationFrame(loop);
    return;
  }
  const st = hold = { id: c.id, grip: true, need: slack, held: slack, by: new Set(), last: 0, raf: 0 };
  const live = () => hold === st && mode === 'choice';
  const loop = (now) => {
    if (!live()) return;
    if (clocksPaused()) { st.last = now; st.raf = requestAnimationFrame(loop); return; }   // a sheet is open: the pull stands still
    const dt = st.last ? Math.min(100, now - st.last) : 0; st.last = now;
    const pulling = !!timed && now >= timed.tWin;
    if (st.by.size) st.held = Math.min(slack, st.held + dt * 0.5);
    else if (pulling) st.held = Math.max(0, st.held - dt);
    fill.style.transform = `scaleX(${(st.held / slack).toFixed(4)})`;
    b.classList.toggle('slipping', pulling && !st.by.size); b.classList.toggle('pulling', pulling);
    if (st.held <= 0) { pick(null, true, { kind: 'timeout' }); return; }   // it is gone
    st.raf = requestAnimationFrame(loop);
  };
  armPress(b, st, live);
  st.raf = requestAnimationFrame(loop);
}
// Dev sandbox only: a press that lands anywhere but the hold button while one is up is named in the dev strip.
if (__EVERY_ROAD_DEV__) window.addEventListener('pointerdown', (ev) => {
  if (!devUi || !hold || mode !== 'choice' || !ev.target || !ev.target.closest || ev.target.closest('.choice.hold, .devbar, .tools')) return;
  const t = ev.target; devUi.note(`hold · a ${ev.pointerType} press landed on ${t.id ? `#${t.id}` : `${t.tagName.toLowerCase()}.${String(t.className).split(' ')[0]}`}, not on the hold button`);
}, true);
// The keyboard holds too, from anywhere on the page: Space, Enter or 1 (the hold is always the first option).
const sheetUp = () => !sheet.hidden || savesUi.isOpen() || (devUi && devUi.isOpen()) || (seatUi && seatUi.isOpen());
window.addEventListener('keydown', (e) => {
  if (!hold || mode !== 'choice' || !HOLD_KEYS.has(e.key) || e.metaKey || e.ctrlKey || e.altKey || sheetUp()) return;
  if (e.key !== '1' && e.target && e.target.closest && e.target.closest('.tools button, #recenterBtn')) return;   // a key on Settings, the sound, Peek or Recenter is that button's (outside review L6)
  e.preventDefault(); e.stopPropagation();
  if (!e.repeat) hold.press(`k${e.key}`, e.key === ' ' ? 'Space' : e.key);
}, true);
window.addEventListener('keyup', (e) => { if (hold && HOLD_KEYS.has(e.key)) hold.release(`k${e.key}`, 'keyup'); }, true);
// ── Carry notices (UX rule W7) ──
// Optional (features.carryNotices). When a choice that a later chapter reads is made, a short line in the interface's
// own look says so ("This will be remembered.", or the point's own "notice" in chapter.json). It sits at the top of
// the picture, clear of the text panel, the buttons and the narrator's corner; it takes no taps and goes by itself.
// Where there is no room for it clear of everything, it is not shown at all: it never covers words or a button.
const NOTICES = !!(config.features && config.features.carryNotices);
const noticeCfg = config.carryNotice || { line: 'This will be remembered.', seconds: 4 };
let noticeEl = null, noticeTimer = 0;
const readsLater = (ch) => {
  const at = contents.chapters.findIndex((c) => c.id === ch);
  return contents.chapters.slice(at + 1).flatMap((c) => (c.meta.reads || []).map((r) => (typeof r === 'string' ? { value: r, from: '' } : r)));
};
function carriesOn(ev) {
  if (!ev || !ev.point || ev.point.startsWith('spot.')) return false;
  const later = readsLater(ev.ch); if (!later.length) return false;
  const vals = new Set((ev.effects || []).map((e) => e.set || e.add));
  return later.some((r) => r.from === `${ev.ch}:${ev.point}` || vals.has(r.value));
}
function noticeLine(ev) {
  const pt = ((game.meta() || {}).points || []).find((p) => p.id === ev.point) || {};
  const own = typeof pt.notice === 'string' ? pt.notice : pt.notice && typeof pt.notice === 'object' ? pt.notice[ev.id] : '';
  return own || noticeCfg.line;
}
function placeNotice() {
  if (!noticeEl || noticeEl.hidden) return;
  const r = (el) => (el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null);
  const tools = r(document.querySelector('.tools')), pov = r($('pov')), strip = r(document.querySelector('.devstrip')), pr = panel.getBoundingClientRect();
  const left = 10; let top = Math.max(10, tools ? 0 : 10);
  if (pov) top = Math.max(top, pov.bottom + 8);
  if (strip) top = Math.max(top, strip.bottom + 8);
  const pill = r($('demoPill')); if (pill) top = Math.max(top, pill.bottom + 8);
  const right = tools && (!pov || tools.left > left + 120) ? tools.left - 12 : innerWidth - 10;
  noticeEl.style.left = `${left}px`; noticeEl.style.top = `${Math.round(top)}px`; noticeEl.style.maxWidth = `${Math.max(120, Math.round(right - left))}px`;
  const n = noticeEl.getBoundingClientRect();
  const hits = (a) => a && n.left < a.right && n.right > a.left && n.top < a.bottom && n.bottom > a.top;
  const face = $('portrait').classList.contains('on') ? r($('portrait')) : null;   // the speaker's face, riding on the panel
  if (n.bottom > pr.top - 6 || hits(tools) || hits(face) || n.right > innerWidth) { noticeEl.hidden = true; noticeEl.dataset.skipped = 'no room'; }   // no room clear of everything: not shown
}
function showNotice(text) {
  if (!noticeEl) { noticeEl = document.createElement('div'); noticeEl.id = 'carryNotice'; noticeEl.className = 'carrynote'; noticeEl.setAttribute('role', 'status'); noticeEl.hidden = true; app.append(noticeEl); }
  noticeEl.textContent = text; delete noticeEl.dataset.skipped; noticeEl.hidden = false; noticeEl.classList.remove('out'); restartAnim(noticeEl, 'in');
  placeNotice();
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { if (!noticeEl) return; noticeEl.classList.add('out'); noticeTimer = setTimeout(() => { if (noticeEl) noticeEl.hidden = true; }, 500); }, noticeCfg.seconds * 1000);
}
window.addEventListener('resize', () => requestAnimationFrame(placeNotice));

// ── Demo mode (UX rules D1 to D5) ──
// One switch in story.config.json (features.demo). The pill, top left on every screen, opens the page about making
// your own (demo.make); the intro is one line under the title (D1). A note sits in the panel above the question at a
// choice a later chapter reads, and at the first small game of each kind (D2), and above the paragraph where a carry
// pays off, a "# payoff:<value>" screen (D3). Each is in the layout from the first moment of its screen, so nothing
// moves when it shows; its × hides it and keeps its room until the next screen; each shows once a run. The end cards
// carry "Your roads" and, on the last, "Now make yours" (D4). A player hides the notes and the cards from Settings,
// and the device remembers it (D5). The words come from the story's own data (engine/core/demo.js).
const DEMO = !!(config.features && config.features.demo);
const demoCfg = config.demo || {};
let demoNotes = DEMO && store.get(pref('demo-notes')) !== 'off';
const DEMO_KEY = pref('demo-seen');
const demo = { id: '', seen: new Set(), paid: {} };   // this run's notes already shown, and where its carries came back
function demoRun() {
  const id = game ? game.run().run : '';
  if (demo.id === id) return demo;
  demo.id = id; demo.seen = new Set(); demo.paid = {};
  const all = side ? null : store.get(DEMO_KEY); const me = all && typeof all === 'object' ? all[id] : null;   // a side trip keeps nothing
  if (me) { demo.seen = new Set(me.seen || []); demo.paid = me.paid && typeof me.paid === 'object' ? me.paid : {}; }
  return demo;
}
function demoKeep() {
  if (side || !demo.id) return;
  let all = store.get(DEMO_KEY); if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
  delete all[demo.id]; all[demo.id] = { seen: [...demo.seen], paid: demo.paid };
  const ks = Object.keys(all); for (const k of ks.slice(0, Math.max(0, ks.length - 6))) delete all[k];   // the last few runs only
  store.set(DEMO_KEY, all);
}
// A note's box: its lines (a kicker line, then the words) and its ×. Used in the panel, in the text and by a
// full-screen small game.
function noteEl(lines, kind = '') {
  const box = document.createElement('span'); box.className = `demonote${kind ? ` ${kind}` : ''}`; box.setAttribute('role', 'note');
  const body = document.createElement('span'); body.className = 'demonote-lines';
  for (const l of lines) { const p = document.createElement('span'); p.className = `demonote-line${l.kicker ? ' kicker' : ''}`; p.textContent = l.text; body.append(p); }
  const x = document.createElement('button'); x.type = 'button'; x.className = 'demonote-x'; x.setAttribute('aria-label', 'Hide this note'); x.textContent = '×';
  x.addEventListener('click', (ev) => { ev.stopPropagation(); box.classList.add('gone'); });
  box.append(body, x); return box;
}
// The lines for a choice: the small game's, the first time its kind comes up, and the carry's. Null for none.
function demoChoiceNote(cp) {
  if (!DEMO || !demoNotes || !game || !cp) return null;
  const d = demoRun(), lines = [];
  const kind = cp.game && cp.game.id; const pt = ((game.meta().points || []).find((x) => x.id === cp.point)) || {};
  const gl = kind ? gameLine(kind, typeof pt.verb === 'string' ? pt.verb : '', ![...d.seen].some((k) => k.startsWith('game:'))) : null;
  if (gl && !d.seen.has(`game:${kind}`)) lines.push({ key: `game:${kind}`, text: gl });
  const cl = cp.point ? carryLine(contents, cp.chapter, cp.point) : null, ck = `carry:${cp.chapter}:${cp.point}`;
  if (cl && !d.seen.has(ck)) lines.push({ key: ck, text: cl });
  if (!lines.length) return null;
  for (const l of lines) d.seen.add(l.key); demoKeep();
  return lines;
}
const noteBox = $('demoNote');
function fillNote(lines) {
  const body = $('demoNoteText'); body.textContent = ''; noteBox.classList.remove('gone');
  if (!lines) { noteBox.hidden = true; return; }
  for (const l of lines) { const p = document.createElement('span'); p.className = 'demonote-line'; p.textContent = l.text; body.append(p); }
  noteBox.hidden = false;
}
$('demoNoteX').addEventListener('click', (ev) => { ev.stopPropagation(); noteBox.classList.add('gone'); });
// A payoff screen: "# payoff:<value>", or several ("# payoff:pushed,asked") when more than one carry lands on it;
// "# payoffat:2,3" says which paragraph each note sits above (the first value above the first paragraph, the second
// above the second, unless it says otherwise). Where each came back is kept for the end card whether or not notes are
// on; a note shows the first time this run reaches that carry's payoff. Returns the notes to show, or null.
function demoPayoff(beat, t) {
  if (!game) return null;
  const d = demoRun(), sid = idFor(contents, game, beat), out = [];
  const ats = String(t.payoffat === undefined ? '' : t.payoffat).split(',').map((x) => Number(x));
  String(t.payoff).split(',').map((x) => x.trim()).filter(Boolean).forEach((v, i) => {
    const key = `${beat.chapter}:${v}`;
    const list = d.paid[key] || (d.paid[key] = []); if (!list.includes(sid)) list.push(sid);
    if (!demoNotes || d.seen.has(`payoff:${key}`)) return;
    const n = payoffNote(contents, data.recaps, beat.chapter, v, game.state().vars); if (!n) return;
    d.seen.add(`payoff:${key}`); out.push({ at: ats[i] >= 1 ? ats[i] : i + 1, lines: [{ kicker: true, text: n.kicker }, { text: n.text }] });
  });
  demoKeep(); return out.length ? out : null;
}
function demoEnd(ch, vars) {
  const on = DEMO && demoNotes && !side;
  const paid = {}; for (const [k, ids] of Object.entries(demoRun().paid)) { const [c, v] = k.split(':'); if (c === ch) paid[v] = ids; }
  const rows = on ? roadsFor(contents, data.recaps, ch, vars, paid) : [];
  const list = $('demoRoadsList'); list.textContent = '';
  for (const r of rows) {
    const li = document.createElement('li'); li.className = r.kind;
    const a = document.createElement('span'); a.className = 'did'; a.textContent = r.label;
    li.append(a);
    if (r.line) { const b = document.createElement('span'); b.className = 'got'; b.textContent = r.line; li.append(b); }
    const c = document.createElement('span'); c.className = 'lands'; c.textContent = r.lands; li.append(c);
    list.append(li);
  }
  $('demoRoads').hidden = !rows.length;
  const map = $('mapLink'); $('demoRoadsMap').hidden = map.hidden; $('demoRoadsMap').href = map.getAttribute('href');
  $('demoMake').hidden = !(on && contents.chapters[contents.chapters.length - 1].id === ch);
}
function demoSetup() {
  if (!DEMO) return;
  app.classList.add('demo');
  const make = (demoCfg.make || 'make/') + (DEV && !/^[a-z]+:/i.test(demoCfg.make || '') ? '?dev=1' : '');   // the make page opens in a new tab: dev goes with it
  for (const a of [$('demoPill'), $('demoMakeLink')]) a.href = make;
  $('demoPillText').textContent = $('demoMakeText').textContent = demoCfg.pill || 'Build your own story';
  $('demoPill').hidden = false;
  $('demoIntro').textContent = demoCfg.intro || ''; $('demoIntro').hidden = !demoCfg.intro;
  $('demoRow').hidden = false;
}
function setDemoNotes(on) {
  demoNotes = on; store.set(pref('demo-notes'), on ? 'on' : 'off');
  if (!on) { noteBox.classList.add('gone'); for (const n of textEl.querySelectorAll('.demonote')) n.classList.add('gone'); if (fullUi && fullUi.el) for (const n of fullUi.el.querySelectorAll('.demonote')) n.classList.add('gone'); }
}
demoSetup();

// input: { kind: 'pick', id } (a tap), { kind: 'held' } (the hold bar filled), { kind: 'timeout' } (the countdown ran out)
// show: a game that plays its result out before the story moves (a die that tumbles, stones that turn). It is
// called with what the engine made of the pick and a `done` to call when it has finished. Nothing can stop it or
// start it again: the pick is already taken and the page is busy until done (UX rule M4).
function pick(id, auto, input, by = 'human', show = null) {
  if (by === 'human' && seatUi && seatUi.holding()) return;   // held for a chat agent: Skip first (engine/ui/seat-ui.js)
  if (mode !== 'choice') return;
  if (!auto && (!choicesEl.classList.contains('ready') || shifting())) return;
  if (typing && !typing.done) { typing.onDone = null; typing.finish(); }   // picked before the words were all out
  stopTimer();
  if (!auto) audio.play('pick');
  const how = input || { kind: 'pick', id };
  let res;
  if (by === 'script' && id && current && current.game && current.game.id === 'cast') res = act({ type: 'play', input: { kind: 'cast', ids: current.game.cards.slice(0, current.game.pick).map((c) => c.id) } }, { by });   // the test seam at a cast: the first cards, as a reader would pick them
  else if (by === 'script' && id) res = act({ type: 'choose', id }, { by });   // the test seam names an option outright, whatever game runs the point (through act(), so a held run is told too)
  else if (current && current.game) res = act({ type: 'play', input: how }, { by });
  else if (how.kind === 'timeout') res = act({ type: 'wait' }, { by: 'timer' });
  else res = act({ type: 'choose', id }, { by });
  if (seatUi) seatUi.leftChoice();
  if (devUi) devUi.showEvents(res.events);
  if (NOTICES) { const ev = (res.events || []).find((e) => e.point && !e.point.startsWith('spot.')); if (carriesOn(ev)) showNotice(noticeLine(ev)); }
  const done = () => {
    choicebox.hidden = true;
    // After the pick, and only then, the passage steps back: contrast only, never size (UX rule R4).
    textEl.classList.add('past'); setMode('busy');
    if (reduced) pull(); else setTimeout(pull, 260);
  };
  if (show) { setMode('busy'); show(res, done); } else done();
}
function advance() {
  if (shifting()) return;   // aimed at the screen that has just been replaced
  if (mode !== 'line' || !typing || !sheet.hidden || savesUi.isOpen() || (devUi && devUi.isOpen()) || (seatUi && (seatUi.isOpen() || seatUi.blocksAdvance()))) return;
  if (!typing.done) { typing.finish(); requestAnimationFrame(markScroll); return; }
  if (findHere) { const o = game.observe(); if (o.find) { const l = $('findline'); if (l) { l.classList.remove('nudged'); void l.offsetWidth; l.classList.add('nudged'); } audio.play('miss'); return; } }   // a find is not read past
  // On a screen taller than the panel, a tap shows the part that has not been seen before it moves on, so no
  // text is skipped (UX rule L4).
  if (moreBelow() > 12) { panel.scrollBy({ top: Math.max(80, panel.clientHeight - 96), behavior: reduced ? 'auto' : 'smooth' }); return; }
  audio.play('tick');
  pull();
}

// ── The choice map, while an agent is seated ──
// It opens over the story, in this page (a playtest, 2026-11-16: "you shouldn't lose your seat just because I'm looking at
// the site map"). The game page never unloads, so the seat, the agent's window under the map and its connection all
// stay as they are, and the agent is told the person is looking at the map (it can read the same map: GET …/map).
// With nobody seated the link is an ordinary link, as before.
let mapSheet = null;
function closeMapSheet() { if (!mapSheet) return; mapSheet.remove(); mapSheet = null; if (seatUi) seatUi.where('story'); }
function openMapSheet(href) {
  if (mapSheet) return;
  mapSheet = document.createElement('section'); mapSheet.className = 'mapsheet'; mapSheet.id = 'mapSheet'; mapSheet.setAttribute('role', 'dialog'); mapSheet.setAttribute('aria-modal', 'true'); mapSheet.setAttribute('aria-label', 'Your choice map');
  const bar = document.createElement('div'); bar.className = 'mapsheet-bar';
  const back = document.createElement('button'); back.type = 'button'; back.className = 'sheet-btn primary'; back.id = 'mapSheetClose'; back.textContent = 'Back to the story'; back.addEventListener('click', (ev) => { ev.stopPropagation(); closeMapSheet(); });
  const frame = document.createElement('iframe'); frame.className = 'mapsheet-frame'; frame.id = 'mapSheetFrame'; frame.title = 'Your choice map'; frame.src = `${href}${href.includes('?') ? '&' : '?'}embed=1`;
  bar.append(back); mapSheet.append(frame, bar); app.append(mapSheet);
  mapSheet.addEventListener('click', (ev) => ev.stopPropagation());
  mapSheet.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeMapSheet(); });
  if (seatUi) seatUi.where('map'); back.focus();
}
for (const id of ['mapLink', 'demoRoadsMap']) $(id).addEventListener('click', (ev) => { if (!seatUi || !seatUi.seated()) return; ev.preventDefault(); ev.stopPropagation(); openMapSheet($(id).getAttribute('href')); });

// ── End card (one for each chapter, from the chapter's data) ──
function showEnd() {
  stopTyping(); stopTimer();
  audio.release(2.5);   // a chapter's end: the music fades and the sound lets go of the earbuds and the lock screen, until the next chapter or a side trip asks for it again (0.0.30)
  if (__EVERY_ROAD_DEV__ && devPlay) devPlay.onScreen({ type: 'end' });
  if (kback) kback.onScreen({ type: 'end' });
  setMode('end'); setSpots(null); $('spotline').hidden = true; hidePov();
  const ch = game.chapter(), n = chapterNo(ch), meta = game.meta(), end = meta.end || {};
  const run = game.run();
  // A side trip is never stored: the saved run stays exactly as it was.
  const kept = !side && store.set(SAVE_KEY, { schema: 1, run, cursor: game.cursor() }) && store.set(LAST_KEY, { schema: 1, run });   // the run goes on into the next chapter; the finished run is what the map draws
  // The map reads the run from this browser's storage. With storage blocked, the first chapter's picks ride in the link instead.
  const first = contents.chapters[0].id;
  const ids = run.events.filter((e) => e.ch === first && e.point && !e.point.startsWith('spot.')).map((e) => e.id).join('.');
  const sl = slot === 1 ? '' : `&slot=${slot}`;
  $('mapLink').href = kept ? (ch === first ? `map/?run=local${sl}` : `map/?run=local&ch=${ch}${sl}`) : `map/?run=ids#${first}:${ids}`;
  $('mapLink').hidden = !!side || !(config.features && config.features.choiceMap !== false); $('backRun').hidden = !side;
  setPortrait('none');
  $('endKicker').textContent = end.kicker || `End of Chapter ${n}`;
  $('endTitle').textContent = end.title || '';
  $('endNext').textContent = end.next || '';
  $('endHint').textContent = end.hint || '';
  $('again').textContent = KIDS ? 'Read it again' : `Replay Chapter ${n}`;
  $('againNote').textContent = KIDS ? '' : side ? 'This was a side trip. Your saved run is as you left it.' : 'Replays it as a side trip: your run stays as it is.';
  const more = !side && game.actions().length > 0;   // a next chapter exists (a side trip is one chapter)
  $('nextChapter').hidden = !more; if (more) $('nextChapter').textContent = `Continue to Chapter ${n + 1}`;
  const vars = game.state().vars;
  $('recapTitle').textContent = end.recapTitle || 'What you carry with you';
  const list = $('recap'); list.textContent = '';
  for (const [label, line] of recap(vars, data.recaps[ch])) {
    const li = document.createElement('li');
    const a = document.createElement('span'); a.className = 'did'; a.textContent = label;
    const b = document.createElement('span'); b.className = 'got'; b.textContent = line;
    li.append(a, b); list.append(li);
  }
  $('recapTitle').hidden = !list.children.length;
  demoEnd(ch, vars);
  endEl.hidden = false; endEl.scrollTop = 0;
  if (touch) touch.celebrate(); else audio.play('chime');   // the kids edition's one small celebration (K8): stars come down and bells ring, once
}

// ── Start, resume, restart ──
// opts.into: the saved run stands at the end of a chapter; go straight on into the next one.
// A screen being replaced (Back, a jump, a re-play from the agent seat, a new start): a tap or a key in the next moment
// was aimed at the screen that has just gone, so it is let fall (a joint play, 2026-11-17).
const SHIFT_MS = 160; let shiftedAt = -1e9; const shifting = () => performance.now() - shiftedAt < SHIFT_MS;
function start(saved, opts = {}) {
  shiftedAt = performance.now();
  // The dev sandbox: every re-start of the screen, with what asked for it (test/stress-back.mjs prints these beside a
  // screen that moved the wrong way). The last 40 only.
  if (__EVERY_ROAD_DEV__ && DEV) { try { const L = (window.__starts = window.__starts || []); L.push({ t: Math.round(performance.now()), opts: Object.keys(opts).join(','), from: new Error().stack.split('\n').slice(2, 5).map((l) => l.trim().replace(/\(?https?:\/\/[^)]*\)?/g, '')).join(' / ') }); if (L.length > 40) L.shift(); } catch (e) { /* the checks' log only */ } }
  stopTyping(); stopTimer(); closePovCard(false); hidePov();
  // Dev: a resume (from the title screen, after a reload, from the map) picks up the Back history it left off with.
  if (__EVERY_ROAD_DEV__ && devPlay && !opts.keepHist) { if (opts.resume && saved && saved.run) devPlay.restore(saved.run); else devPlay.reset(); }
  if (kback && !opts.keepHist) { if (opts.resume && saved && saved.run) kback.restore(saved.run); else kback.reset(); }
  if (!opts.side) side = null;
  $('sidetag').hidden = !side;
  game = createGame({ contents, config, clock, newId, run: saved && saved.run, cursor: saved && saved.cursor });
  endEl.hidden = true;
  textEl.textContent = ''; speakerEl.hidden = true; choicebox.hidden = true; $('crumb').textContent = ''; $('spotline').hidden = true;
  const atEnd = game.observe().type === 'end';
  if (saved && saved.run && !(atEnd && opts.into)) applyVisual(visualFrom(game.seen()));
  else { visual = freshVisual(); setPortrait('none'); refreshStickers(); }
  artUi.reset();
  if (seatUi) { if (side) seatUi.pause(); else { seatUi.resume(); if (opts.rewind) seatUi.rewind(); } }   // a side trip is played without the agent: it stays seated in the saved run (0.0.30)   // an agent seat this slot already has (after a reload, or coming back later); a step back takes the held run with it
  if (atEnd && !opts.into) { showEnd(); return; }   // back where they left it: on the end card
  setMode('line');
  pull();
}
function nextChapter() {
  closeMapSheet();
  endEl.hidden = true; visual = freshVisual(); setPortrait('none'); artUi.reset(); refreshStickers();
  textEl.textContent = ''; ctxEl.textContent = ''; setMode('line'); audio.play('pick');
  pull();   // advancing past a chapter's end starts the next one, carrying everything the log holds
}
function restartChapter() {
  const ch = game.chapter(); const keepSide = !!side;
  if (ch === contents.chapters[0].id) { if (!keepSide) store.del(SAVE_KEY); start(null, { side: keepSide }); return; }
  const run = game.run(); const k = run.events.findIndex((e) => e.type === 'chapter.start' && e.ch === ch);
  run.events = run.events.slice(0, k);   // keep every earlier chapter exactly as it was played
  start({ run, cursor: null }, { into: true, side: keepSide, rewind: true });
}
// ── Chapters, side trips, save slots, Start over ──
const savesUi = createSavesUi({ app });
const seatOn = !!(__EVERY_ROAD_DEV__ && config.agents && config.agents.enabled && config.agents.outside);
const devUi = __EVERY_ROAD_DEV__ && DEV ? createDevUi({ app, tools: document.querySelector('.tools'), chapters: contents.chapters.map((c, i) => ({ n: i + 1, title: c.meta.title || c.id })), onChapter: (n) => { const ch = contents.chapters[n - 1]; const s = ch && ch.meta.scenes && ch.meta.scenes[0]; if (s) jumpTo({ id: ch.id, n }, s.id); }, onBack: () => { if (game && !atGate() && !shifting()) devPlay.back(); }, onTestMap: () => devUi.sheet('devTestMapSheet', 'Test map (dev)', (body) => devPlay.testMap(body)), onJournal: () => devUi.sheet('devJournalSheet', 'Journal (dev)', (body) => { if (game) devPlay.journal(body); else body.append(document.createTextNode('Start the story first.')); }), onLog: seatOn ? () => devUi.sheet('devLogSheet', 'Play log (dev)', (body) => seatUi.openLog(body)) : null, onFlags: () => { if (game) devUi.flags(game.state().vars, game.run().events.filter((e) => e.point && !e.point.startsWith('spot.')).map((e) => `${e.ch}:${e.id}`)); } }) : null;
// Dev: Back, the screen ID and Screens (engine/ui/dev-play.js). A jump leaves the title screen and any open sheet behind.
const devPlay = __EVERY_ROAD_DEV__ && DEV ? createDevPlay({ contents, config, clock, newId, getGame: () => game, start: (sv, o) => { if (atGate() || !endEl.hidden) enter(() => start(sv, o)); else start(sv, o); }, devUi, chapterNo, onJumped: () => { devUi.close(); savesUi.close(); closeSettings(); } }) : null;
// The together seat: preview builds, and only when the story turns agents on (story.config.json agents).
const seatUi = seatOn ? createSeatUi({ app, panel, title: () => config.title || '', inPage: config.agents.inPage === true,
  // Held for a chat agent: the options and the game on the choice wait (Continue is held by blocksAdvance).
  onHold: (on) => { app.classList.toggle('seat-holding', !!on); if (!choicebox.classList.contains('reserved')) choicebox.inert = !!on; }, settingsCard: sheet.querySelector('.sheet-card') || sheet, store, game: GAME, getGame: () => game, getSlot: () => slot, canSeat: () => !!game && !side, closeSettings: () => closeSettings(), dev: !!DEV, screenId: () => (game ? screenNow(game.observe()) : ''),
  rebuild: (run, cursor) => { start({ run, cursor }, { resume: true }); save(); if (__EVERY_ROAD_DEV__ && DEV) { try { (window.__seatSends = window.__seatSends || []).push({ t: Math.round(performance.now()), path: 'REPLAY', events: run.events.length, cursor: `${cursor && cursor.ch}/${cursor && cursor.beats}`, shows: screenNow(game.observe()) }); } catch (e) { /* the checks' log only */ } } },
  // Advice shows with the options, never over words still coming (a playtest, 2026-11-16): the choice is up and its words are out.
  adviceOk: () => mode === 'choice' && (!!fullUi || (!choicebox.hidden && !choicebox.classList.contains('reserved'))) && !(typing && !typing.done),
  onPoint: (id, who) => (mode === 'line' ? artUi.point(id, who) : false),
  onNew: () => audio.play('tick'),
  // The agent took this choice (handed to it, or its own to take): shown on the choice before the screen goes on.
  // The die tumbles and lands on what it threw; a plain option is marked as its pick for a moment.
  onAgentMove: (ev, who) => new Promise((done) => {
    if (mode !== 'choice' || !current || current.point !== ev.point) { done(); return; }
    stopCountdown(); setMode('busy');
    if (current.game && current.game.id === 'dice' && lastDie && ev.data && Number.isInteger(ev.data.face)) { lastDie.name.textContent = `${who} throws`; audio.play('tick'); tumble(lastDie, { face: ev.data.face, total: ev.data.total, shown: ev.data.shown || 0, reduced }, done); return; }
    const b = [...choicesEl.querySelectorAll('.choice')].find((x) => x.dataset.id === ev.id); if (b) { b.classList.add('advised', 'taken'); b.dataset.advisor = `${who} chose this`; }
    audio.play('pick'); setTimeout(done, b ? 900 : 300);
  }),
  onLayout: () => requestAnimationFrame(measurePanel),
  holdMs: Number(config.agents && config.agents.holdSeconds) > 0 ? Number(config.agents.holdSeconds) * 1000 : undefined,
  onSeatChange: () => {} }) : null;
const savedRun = (n = slot) => { const k = keysFor(GAME, n); const sv = store.get(k.run), last = store.get(k.last); return validSave(sv) ? sv : validSave(last) ? { schema: 1, run: last.run, cursor: null } : null; };
function chapterStates(run) {
  const evs = run ? run.events : []; const done = new Set(evs.filter((e) => e.type === 'chapter.end').map((e) => e.ch));
  const startedLast = [...evs].reverse().find((e) => e.type === 'chapter.start');
  let open = true;
  return contents.chapters.map((c, i) => {
    let state = 'locked';
    if (done.has(c.id)) state = 'finished';
    else if (startedLast && startedLast.ch === c.id) state = 'current';
    else if (open) state = 'next';
    if (state !== 'finished') open = false;
    return { id: c.id, n: i + 1, title: c.meta.title, state, scenes: c.meta.scenes };
  });
}
function summaryOf(sv) {
  if (!sv) return 'Empty';
  const st = chapterStates(sv.run); const picks = sv.run.events.filter((e) => e.point && !e.point.startsWith('spot.')).length;
  const cur = st.find((c) => c.state === 'current'), fin = st.filter((c) => c.state === 'finished').pop();
  const where = cur ? `Chapter ${cur.n} in progress` : fin ? `Finished Chapter ${fin.n}` : 'Just started';
  return `${where} · ${picks} ${picks === 1 ? 'choice' : 'choices'}`;
}
const atGate = () => !gate.hidden && !gate.classList.contains('out');
// From the title screen, go into the game first (sound unlocks on this tap); from inside it, just do it.
function enter(fn) { endEl.hidden = true; if (atGate()) { audio.unlock(); gate.classList.add('out'); setTimeout(() => { gate.hidden = true; }, 700); preloadArt(); } closeSettings(); savesUi.close(); fn(); }
function backToGate() { stopTyping(); stopTimer(); closePovCard(false); hidePov(); side = null; $('sidetag').hidden = true; endEl.hidden = true; gate.hidden = false; gate.classList.remove('out'); setMode('gate'); readSave(); }
function sideTrip(c) {
  const real = savedRun();
  const p = prefixFor({ contents, config, run: real ? real.run : null, chapterId: c.id, clock, newId });
  const filled = p.filled.map((id) => `Chapter ${contents.chapters.findIndex((x) => x.id === id) + 1}`);
  const lines = [{ text: `You will play Chapter ${c.n}, ${c.title}, as a side trip. Your saved run (${DEV ? 'the dev sandbox' : slotInfo(store, GAME).names[slot]}) stays exactly as it is, and nothing you choose here is kept.` }];
  if (c.n > 1) lines.push(filled.length ? { cls: 'listnote warn', text: `${filled.join(' and ')} ${filled.length > 1 ? 'have' : 'has'} no saved choices here, so this uses the story's own road for ${filled.length > 1 ? 'them' : 'it'}.` } : { cls: 'listnote', text: 'It starts from your own choices in the chapters before it.' });
  savesUi.notice(`Replay Chapter ${c.n}`, lines, { go: 'Start the side trip', onGo: () => enter(() => { side = { ch: c.id }; start(p.run ? { run: p.run, cursor: null } : null, { into: true, side: true }); }) });
}
// From the voice samples page (?go=listen&voice=<id>): the first chapter from its first line, read in that voice, as
// a side trip, so the saved run is not touched. The Start button is the tap the sound needs.
function listenFromStart() {
  try { const u = new URL(location.href); u.searchParams.delete('go'); u.searchParams.delete('voice'); history.replaceState(null, '', u); } catch (e) {}
  const first = contents.chapters[0];
  savesUi.notice('Hear it read', [{ text: `Chapter 1 from the first line, read by ${narr.label() || 'the voice'}. Your saved run stays exactly as it is, and nothing you choose here is kept.` }], { go: 'Start', onGo: () => enter(() => { side = { ch: first.id }; start(null, { into: true, side: true }); }) });
}
function playChapter(c) {
  if (c.state === 'finished') { sideTrip(c); return; }
  const sv = savedRun();
  if (c.state === 'current' || (c.state === 'next' && c.n > 1 && sv)) { enter(() => start(sv, { into: true })); return; }
  if (c.state === 'next') { enter(() => { if (!DEV) store.del(SAVE_KEY); start(null); }); return; }
  if (!(__EVERY_ROAD_DEV__ && DEV)) return;
  // Dev: a locked chapter from its first screen, earlier chapters on the author's road where the sandbox has none.
  const p = prefixFor({ contents, config, run: sv ? sv.run : null, chapterId: c.id, clock, newId });
  const lines = [{ text: `Chapter ${c.n} in the dev sandbox.` }]; if (p.filled.length) lines.push({ cls: 'listnote warn', text: `The story's own road for: ${p.filled.join(', ')}.` });
  savesUi.notice(`Chapter ${c.n} (dev)`, lines, { go: 'Start', onGo: () => enter(() => start({ run: p.run, cursor: null }, { into: true })) });
}
function jumpTo(c, sceneId, prefsIn = {}) {
  if (!(__EVERY_ROAD_DEV__ && DEV)) return;
  const g = playRoute({ contents, config, prefs: prefsIn, clock, newId, stop: (o, gg) => o.type === 'line' && gg.chapter() === c.id && o.scene === sceneId });
  if (g.chapter() !== c.id || g.observe().type !== 'line') { savesUi.notice('Not reached', [{ text: 'That scene is not on this route.' }], { go: 'Back', onGo: () => {} }); return; }
  const cur = g.cursor(); const sv = { schema: 1, run: g.run(), cursor: { ...cur, beats: Math.max(0, cur.beats - 1) } };
  store.set(SAVE_KEY, sv); store.del(LAST_KEY);   // the sandbox slot only: SAVE_KEY is the dev key here
  enter(() => start(sv));
}
function openChapters() {
  savesUi.chapters(chapterStates(savedRun() && savedRun().run), {
    dev: __EVERY_ROAD_DEV__ && DEV, onPick: playChapter, news: NEWS ? NEWS.text : '',
    onScene: (c, s) => jumpTo(c, s),
    onRoute: (c, s) => {
      if (!(__EVERY_ROAD_DEV__ && DEV)) return;
      const real = (() => { const k = keysFor(GAME, slotInfo(store, GAME).active); const a = store.get(k.run) || store.get(k.last); return a && a.run ? a.run : null; })();
      const picked = {}; for (const e of real ? real.events : []) if (e.point && !e.point.startsWith('spot.')) picked[`${e.ch}:${e.point}`] = e.id;   // read only: the player's own picks as the starting route
      const upTo = contents.chapters.findIndex((x) => x.id === c.id); const scene = c.scenes.findIndex((x) => x.id === s);
      const points = [];
      const graphOptions = optionsByPoint();
      contents.chapters.slice(0, upTo + 1).forEach((ch, i) => { for (const pt of ch.meta.points) { if (i === upTo && ch.meta.scenes.findIndex((x) => x.id === pt.scene) >= scene) continue; const opts = (graphOptions[ch.id] || {})[pt.id] || []; if (opts.length) points.push({ ch: ch.id, n: i + 1, id: pt.id, title: pt.title, road: pt.road || '', options: opts }); } });
      savesUi.close(); devUi.route({ n: c.n, sceneTitle: `Scene ${scene + 1}, ${c.scenes[scene].title}` }, { points, picked, onStart: (p2) => jumpTo(c, s, p2) });
    },
  });
}
// The options at every choice point, for the dev route editor: worked out once, the first time it opens, by
// playing the engine itself on a few hundred random roads (a hidden option is only seen when a road waits for it).
let optionsCache = null;
function optionsByPoint() {
  if (!__EVERY_ROAD_DEV__) return {};
  if (optionsCache) return optionsCache;
  const graphOptions = optionsCache = {};
  for (const c of contents.chapters) graphOptions[c.id] = {};
  for (let i = 0; i < 120; i++) {
    let s = i * 7919 + 13; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const g = createGame({ contents, config, enforcePace: false });
    for (let guard = 0; guard < 9000; guard++) {
      const acts = g.actions(); if (!acts.length) break; const o = g.observe();
      if (o.type === 'choice') { const all = g.listChoices(); const m = (graphOptions[o.chapter][o.point] = graphOptions[o.chapter][o.point] || []); for (const ch of all) if (!m.some((x) => x.id === ch.id)) m.push({ id: ch.id, label: ch.text, hidden: ch.hidden }); if (o.game && MINIGAMES[o.game.id] && MINIGAMES[o.game.id].fullscreen) { g.act(acts.find((a) => a.type === 'play'), { by: 'script' }); continue; } g.act({ type: 'choose', id: all[Math.floor(rnd() * all.length)].id }, { by: 'script' }); continue; }
      g.act({ type: 'advance' });
    }
  }
  return graphOptions;
}
function openSaves() {
  if (DEV) return;
  const info = slotInfo(store, GAME);
  savesUi.saves(SLOTS.map((n) => { const sv = savedRun(n); return { slot: n, name: info.names[n], summary: summaryOf(sv), active: n === slot, empty: !sv }; }), {
    onRename: (n, name) => { const i2 = slotInfo(store, GAME); i2.names[n] = String(name || '').trim().slice(0, 32) || `Run ${n}`; setSlotInfo(store, GAME, i2); readSave(); },
    onPlay: async (n) => {
      savesUi.close(); useSlot(n); await replaceOldCursor(); readSave();
      if (!atGate()) { if (canResume) start(existing, { into: false }); else start(null); }
    },
    onClear: (n) => {
      store.del(keysFor(GAME, n).run); store.del(keysFor(GAME, n).last); savesUi.close();
      if (n === slot) backToGate(); else { readSave(); openSaves(); }
    },
  });
}
function startOver() {
  const info = slotInfo(store, GAME); const sv = savedRun();
  if (!sv) { leaveGate(null); return; }
  const empty = DEV ? null : SLOTS.find((n) => n !== slot && !savedRun(n));
  savesUi.startOver({ name: DEV ? 'the dev sandbox' : info.names[slot], summary: summaryOf(sv), emptySlot: empty ? { slot: empty, name: info.names[empty] } : null }, {
    onReplay: () => { savesUi.close(); openChapters(); },
    onEmptySlot: (n) => { savesUi.close(); useSlot(n); readSave(); leaveGate(null); },
    onWipe: () => { store.del(SAVE_KEY); store.del(LAST_KEY); savesUi.close(); readSave(); leaveGate(null); },
  });
}
const validSave = (x) => !!(x && x.schema === 1 && x.run && Array.isArray(x.run.events) && x.run.events.length);
let existing = null, canResume = false;
function readSave() {
  existing = store.get(SAVE_KEY);
  canResume = validSave(existing);
  if (!canResume) {   // no game in progress, but a finished chapter with a next one waiting: carry that run on
    const last = store.get(LAST_KEY);
    if (validSave(last) && last.run.events[last.run.events.length - 1].type === 'chapter.end') {
      const done = last.run.events[last.run.events.length - 1].ch;
      if (contents.chapters.findIndex((c) => c.id === done) < contents.chapters.length - 1) { existing = { schema: 1, run: last.run, cursor: null }; canResume = true; }
    }
  }
  $('begin').textContent = canResume ? 'Continue' : 'Tap to begin';
  if (NEWS) { $('news').textContent = `What's new: ${NEWS.text}`; $('news').hidden = false; }
  $('restart').hidden = !savedRun();
  const info = slotInfo(store, GAME);
  $('slotBtn').textContent = DEV ? 'Dev sandbox' : `Save slot: ${info.names[slot]}`; $('slotBtn').disabled = DEV;
  $('slotSum').textContent = DEV ? 'Nothing here touches a real save.' : savedRun() ? summaryOf(savedRun()) : '';
}
// A save made on an older version of a chapter counts its screens in that version's screens. Find the same place
// in today's story by text, using the version it was played on (kept by content hash under content/).
async function replaceOldCursor() {
  const sv = store.get(SAVE_KEY);
  if (!validSave(sv) || !sv.cursor || !(sv.cursor.beats > 0)) return;
  const ch = sv.cursor.ch, c = contents.chapters.find((x) => x.id === ch), was = sv.run.content && sv.run.content[ch];
  if (!c || !was || was === c.hash) return;
  let beats = 0;
  try {
    const r = await fetch(`content/${ch}-${was.slice(0, 16)}.json`);
    if (r.ok) {
      const oldJson = await r.text();
      const probe = createGame({ contents, config, clock, newId, run: sv.run });
      const ids = sv.run.events.filter((e) => e.ch === ch && e.point && !e.point.startsWith('spot.')).map((e) => e.id);
      beats = placeByText({ oldJson, ids, oldBeats: sv.cursor.beats, game: probe });
      sv.run = probe.run();
    }
  } catch (e) { beats = 0; }
  sv.cursor.beats = beats; store.set(SAVE_KEY, sv);
}
let migrating = false;
{
  const sv = store.get(SAVE_KEY);
  const stale = validSave(sv) && sv.cursor && sv.cursor.beats > 0 && contents.chapters.some((c) => c.id === sv.cursor.ch && sv.run.content && sv.run.content[c.id] && sv.run.content[c.id] !== c.hash);
  if (stale) {
    migrating = true; $('begin').disabled = true;
    replaceOldCursor().finally(() => { migrating = false; $('begin').disabled = false; readSave(); goFromMap(); });
  } else { readSave(); setTimeout(goFromMap, 0); }
}

function leaveGate(saved, opts = {}) {
  if (!opts.noTap) audio.unlock();   // (a page that goes in by itself has had no tap: its sound waits for one)
  gate.classList.add('out');
  setTimeout(() => { gate.hidden = true; }, 700);
  preloadArt();
  try { start(saved, { ...opts, resume: !!saved }); } catch (e) { store.del(SAVE_KEY); start(null); }
}
// Back from the choice map: ?go=story goes straight back into the run where it stands (an end card stays an end
// card); ?go=next goes on into the next chapter when the run stands at the end of one. The title screen is skipped,
// the address loses the ?go so a reload is an ordinary load, and sound starts on the first tap (a page may not
// start sound by itself). With no run to go back to, it is the title screen as usual.
const GO = new URLSearchParams(location.search).get('go');
let goDone = false;
function goFromMap() {
  if (!goDone && GO === 'listen' && narr.any()) { goDone = true; listenFromStart(); return; }
  if (goDone || (GO !== 'story' && GO !== 'next')) return; goDone = true;
  try { const u = new URL(location.href); u.searchParams.delete('go'); u.searchParams.delete('slot'); history.replaceState(null, '', u); } catch (e) {}
  if (!canResume) return;
  const firstTap = () => { window.removeEventListener('pointerdown', firstTap, true); window.removeEventListener('keydown', firstTap, true); audio.unlock(); };
  window.addEventListener('pointerdown', firstTap, true); window.addEventListener('keydown', firstTap, true);
  leaveGate(existing, { into: GO === 'next', noTap: true });
}
$('begin').addEventListener('click', (e) => { e.stopPropagation(); if (migrating) return; leaveGate(canResume ? existing : null); });
// Start over never wipes a run silently: it asks first, and offers a side trip or an empty slot instead.
$('restart').addEventListener('click', (e) => { e.stopPropagation(); startOver(); });
$('chaptersBtn').addEventListener('click', (e) => { e.stopPropagation(); openChapters(); });
$('slotBtn').addEventListener('click', (e) => { e.stopPropagation(); openSaves(); });
$('again').addEventListener('click', (e) => { e.stopPropagation(); audio.play('pick'); const ch = game.chapter(); const c = chapterStates(null).find((x) => x.id === ch); sideTrip({ ...c, state: 'finished' }); });
$('backRun').addEventListener('click', (e) => { e.stopPropagation(); audio.play('pick'); side = null; readSave(); start(canResume ? existing : null); });
$('setChapters').addEventListener('click', (e) => { e.stopPropagation(); closeSettings(); openChapters(); });
$('endChapters').addEventListener('click', (e) => { e.stopPropagation(); openChapters(); });
$('setSaves').addEventListener('click', (e) => { e.stopPropagation(); closeSettings(); openSaves(); });
// The hidden way into the dev unlock (preview builds only): seven taps on the footer of the title screen.
if (__EVERY_ROAD_DEV__) { let taps = 0, tt = 0; $('gateFoot').addEventListener('click', (e) => { e.stopPropagation(); clearTimeout(tt); tt = setTimeout(() => { taps = 0; }, 1500); if (++taps >= 7) location.search = '?dev=1'; }); }
if (DEV) { document.title = `${config.title || 'Story'} (dev sandbox)`; app.classList.add('dev'); }
$('nextChapter').addEventListener('click', (e) => { e.stopPropagation(); nextChapter(); });

// ── Settings: sound, text speed, timing, chapters, save slot, restart chapter. Nothing else. ──
function renderSettings() {
  for (const b of $('setSound').children) b.setAttribute('aria-pressed', String((b.dataset.v === 'off') === audio.isMuted()));
  for (const b of $('setVolume').children) b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.v) - audio.volume()) < 0.01));
  // Narration: three plain rows, only where the story has a voice (a playtest of a sister game, 2026-11-17: its
  // settings took a minute to make out). Volume is "Music volume" beside "Voice volume".
  const hasVoice = narr.any();
  $('narrRow').hidden = !hasVoice; $('voiceVolRow').hidden = !hasVoice;
  $('volumeLabel').textContent = hasVoice ? 'Music volume' : 'Volume';
  for (const b of $('setNarr').children) b.setAttribute('aria-pressed', String((b.dataset.v === 'on') === narr.wanted()));
  for (const b of $('setVoiceVol').children) b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.v) - audio.voiceVolume()) < 0.01));
  $('voiceVolRow').classList.toggle('dim', !narr.wanted());
  // The voice's speed (0.0.33): only with a voice that is on. 2x is not offered on iOS or Safari (narration.js ratesFor).
  $('narrSpeedRow').hidden = !hasVoice || !narr.wanted();
  for (const b of $('setNarrSpeed').children) { b.hidden = !narr.rates().includes(Number(b.dataset.v)); b.setAttribute('aria-pressed', String(Number(b.dataset.v) === narr.rate())); }
  renderMute();
  for (const b of $('setSpeed').children) b.setAttribute('aria-pressed', String(b.dataset.v === speed));
  for (const b of $('setTiming').children) b.setAttribute('aria-pressed', String((b.dataset.v === 'relaxed') === relaxed));
  $('setTiming').closest('.sheet-row').hidden = KIDS;   // no clock in the kids edition: nothing to relax
  for (const b of $('setDemo').children) b.setAttribute('aria-pressed', String((b.dataset.v === 'on') === demoNotes));
  $('restartConfirm').hidden = true; $('restartRow').hidden = false;
  $('setSlotName').textContent = DEV ? 'Dev sandbox' : slotInfo(store, GAME).names[slot]; $('setSaves').disabled = DEV || !!side;
  const n = game ? chapterNo(game.chapter()) : 1;
  $('setChapter').textContent = `Chapter ${n}`;
  $('restartText').textContent = n === 1 ? 'Go back to the first line of Chapter 1? Your place and your choices will be lost.' : `Go back to the first line of Chapter ${n}? Your place and your choices in this chapter will be lost. Chapter ${n - 1} stays as you played it.`;
}
// Settings opens from every screen (0.0.30, from a Storm Night play: no Settings or mute on the end screen): whatever
// sheet is up (the seat's window or its code screen, the saves, the map, a dev sheet) goes first.
function openSettings() {
  try { if (seatUi && seatUi.isOpen()) seatUi.closeSheet(); if (savesUi.isOpen()) savesUi.close(); closeMapSheet(); if (devUi && devUi.isOpen() && devUi.close) devUi.close(); } catch (e) { /* Settings opens anyway */ }
  renderSettings(); sheet.hidden = false; syncClock(); const body = sheet.querySelector('.sheet-body'); if (body) body.scrollTop = 0; $('setClose').focus({ preventScroll: true }); }
function closeSettings() { sheet.hidden = true; syncClock(); }
// Any sheet coming or going (Settings, Saves and Chapters, the choice map, a dev sheet, the seat's): the clocks follow.
new MutationObserver(syncClock).observe(app, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
// Sound: on or off (Settings, and the mute button beside it) and how loud (Settings: Quiet, Medium, Full). Both are
// the reader's own and are kept on the device. Nothing sounds before their first tap.
if (store.get(pref('muted')) === true) audio.setMuted(true);
{ const v = Number(store.get(pref('volume'))); if (v > 0 && v <= 1) audio.setVolume(v); }
{ const v = Number(store.get(pref('voice-volume'))); if (v > 0 && v <= 1) audio.setVoiceVolume(v); }
function renderMute() { const b = $('muteBtn'), off = audio.isMuted(); b.setAttribute('aria-pressed', String(off)); b.setAttribute('aria-label', off ? 'Sound is off. Turn it on' : 'Sound is on. Turn it off'); b.title = off ? 'Sound off' : 'Sound on'; }
function setMutedByReader(off) {
  audio.setMuted(off); store.set(pref('muted'), audio.isMuted());
  if (!audio.isMuted()) { audio.unlock(); audio.play('tick'); }
  renderSettings();
}
$('muteBtn').addEventListener('click', (e) => { e.stopPropagation(); setMutedByReader(!audio.isMuted()); });
// The lock screen and an earbud's tap: pause and play are the sound button (0.0.30).
audio.remote((off) => { setMutedByReader(off); renderMute(); }, config.title || '');
renderMute();
$('setVolume').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  audio.setVolume(Number(b.dataset.v)); store.set(pref('volume'), audio.volume());
  if (!audio.isMuted()) { audio.unlock(); audio.play('pick'); }
  renderSettings();
});
$('setNarr').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  narr.setWanted(b.dataset.v === 'on'); if (narr.wanted() && !audio.isMuted()) audio.unlock();
  renderSettings();
});
// The voice's speed: 1x to 2x, pitch kept, kept on this device. A new speed says the line playing now again at once, at
// that speed (never a silent voice); everything paced by the voice follows it (engine/ui/narration.js).
$('setNarrSpeed').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const was = narr.rate(); narr.setRate(b.dataset.v); if (narr.rate() !== was) narr.restart();
  renderSettings();
});
$('setVoiceVol').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  audio.setVoiceVolume(Number(b.dataset.v)); store.set(pref('voice-volume'), audio.voiceVolume());
  renderSettings();
});
$('settingsBtn').addEventListener('click', (e) => { e.stopPropagation(); openSettings(); });
$('setClose').addEventListener('click', closeSettings);
sheet.addEventListener('click', (e) => { e.stopPropagation(); if (e.target === sheet) closeSettings(); });
$('setSound').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  setMutedByReader(b.dataset.v === 'off');
});
$('setSpeed').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  speed = b.dataset.v; store.set(pref('speed'), speed); renderSettings();
});
$('setTiming').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  relaxed = b.dataset.v === 'relaxed'; store.set(pref('timing'), relaxed ? 'relaxed' : 'normal'); renderSettings();
});
$('setDemo').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !DEMO) return;
  setDemoNotes(b.dataset.v === 'on'); renderSettings();
});
$('setRestart').addEventListener('click', () => { $('restartConfirm').hidden = false; $('restartRow').hidden = true; $('restartConfirm').scrollIntoView({ block: 'nearest' }); });   // on a short screen the question is brought into view
$('restartNo').addEventListener('click', renderSettings);
$('restartYes').addEventListener('click', () => { closeSettings(); restartChapter(); });

// ── Peek, and the window moved (0.0.33, from a sister game, 2026-11-21/22) ──
// Peek: the window and what rides on it fade so the whole picture shows, for as long as the eye in the top bar is held,
// a still press on the picture is held, or Space is held. Let go and they come back. From the keyboard (Tab to the eye,
// Enter) it is a switch. A new screen ends it. Nothing is paused or skipped: it is only a peek. (Not in the kids
// edition: its picture is all taps.)
var peekOn = false, peekHeld = false;   // var: setMode can run before this line
function setPeek(on, held = false) { if (KIDS) on = false; peekOn = !!on; peekHeld = peekOn && held; app.classList.toggle('peeking', peekOn); const b = $('peekBtn'); if (b) b.setAttribute('aria-pressed', String(peekOn)); }
{ const b = $('peekBtn'); let pid = null;
  b.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button !== 0) return; e.preventDefault(); e.stopPropagation(); pid = e.pointerId; try { b.setPointerCapture(pid); } catch (er) {} setPeek(true, true); });
  const up = () => { if (pid === null) return; pid = null; setPeek(false); };
  b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  b.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) setPeek(!peekOn); });   // a key on the eye: a switch
  b.addEventListener('contextmenu', (e) => e.preventDefault()); }
// A still press on the picture: after a moment it is Peek. A press that moves is not; a press on a thing in the picture
// (a glint, a ring) is that thing's; while a game is on the picture the press is the game's.
{ let t = 0, sx = 0, sy = 0, pid = null, held = false;
  stage.addEventListener('pointerdown', (e) => {
    if (KIDS || (e.pointerType === 'mouse' && e.button !== 0) || !(mode === 'line' || mode === 'choice')) return;
    if (e.target.closest('button, a, .spot, .iring, .layers, .fullgame, .sg-view') || document.getElementById('iring') || fullUi || hold) return;
    sx = e.clientX; sy = e.clientY; pid = e.pointerId; clearTimeout(t); t = setTimeout(() => { if (pid === null) return; held = true; setPeek(true, true); }, 380);
  });
  window.addEventListener('pointermove', (e) => { if (e.pointerId !== pid || held) return; if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) { clearTimeout(t); pid = null; } }, { passive: true });
  const up = (e) => { if (e.pointerId !== pid && !held) return; clearTimeout(t); pid = null; if (held) { held = false; setPeek(false); } };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); }
// Space held: Peek; a press: Continue (on the way up, so a hold never also moves the story on). A hold on screen takes
// Space first (its own listener, above).
let spaceT = 0, spacePeek = false, spaceAdv = false;
function spaceDown(canAdvance) { clearTimeout(spaceT); spacePeek = false; spaceAdv = canAdvance; spaceT = setTimeout(() => { spacePeek = true; setPeek(true, true); }, 260); }
window.addEventListener('keyup', (e) => {
  if (e.key !== ' ') return; clearTimeout(spaceT);
  if (spacePeek) { spacePeek = false; setPeek(false); }
  else if (spaceAdv) { if (mode === 'line') advance(); else if (mode === 'choice' && typing && !typing.done) { typing.finish(); requestAnimationFrame(markScroll); } }
  spaceAdv = false;
});
// The window loses the keyboard while Space is held (another window, another tab): its release never comes, so the hold
// ends here, never left on and never a Continue.
const spaceLost = () => { clearTimeout(spaceT); spaceAdv = false; if (spacePeek) { spacePeek = false; setPeek(false); } };
window.addEventListener('blur', spaceLost); document.addEventListener('visibilitychange', () => { if (document.hidden) spaceLost(); });
// The window moved (a wide screen with a mouse): its top edge is a handle. It may go partly off the screen (enough of it
// stays to take hold of again); it keeps its place until the scene changes; Recenter puts it back. Everything in it
// works wherever it is: it is the same window, only drawn elsewhere. (Not in the kids edition: its page is full width.)
var DESK = window.matchMedia('(min-width: 1040px) and (min-height: 560px) and (pointer: fine)');   // var: the first screen can be shown before this line runs
var pOff = { x: 0, y: 0 }, pScene = '', pDrag = null, pSwallow = false;
function setPanelOff(x, y) { pOff = { x: Math.round(x), y: Math.round(y) }; app.style.setProperty('--pdx', `${pOff.x}px`); app.style.setProperty('--pdy', `${pOff.y}px`); $('recenterBtn').hidden = !(DESK.matches && (pOff.x || pOff.y)); }
function panelScene(key) { if (key !== pScene) { pScene = key; if (pOff && (pOff.x || pOff.y)) setPanelOff(0, 0); } }
// The handle is the window's top 18 px, and only that: a press lower down (on its words, its Continue) is never a grab,
// and neither is a press on a button or a link in that strip, or a press with no place (from a script or assistive tech).
const GRIP_PX = 18; const onGrip = (e) => { const y = e.clientY - panel.getBoundingClientRect().top; return y >= 0 && y < GRIP_PX && !(e.target && e.target.closest && e.target.closest('button, a, input, select')); };
const canDrag = () => !KIDS && DESK.matches;
panel.addEventListener('pointermove', (e) => {
  if (pDrag) {
    const dx = e.clientX - pDrag.sx, dy = e.clientY - pDrag.sy, r = pDrag.r;
    if (Math.hypot(dx, dy) > 3) pDrag.moved = true;
    const cx = Math.max(120 - r.right, Math.min(innerWidth - 120 - r.left, dx)), cy = Math.max(-r.top, Math.min(innerHeight - 44 - r.top, dy));   // 120 px across and the handle stay on the screen
    setPanelOff(pDrag.ox + cx, pDrag.oy + cy); return;
  }
  panel.classList.toggle('grip', canDrag() && onGrip(e));
});
panel.addEventListener('pointerleave', () => { if (!pDrag) panel.classList.remove('grip'); });
panel.addEventListener('pointerdown', (e) => { if (!canDrag() || e.button !== 0 || !onGrip(e)) return; e.preventDefault(); e.stopPropagation(); pDrag = { sx: e.clientX, sy: e.clientY, ox: pOff.x, oy: pOff.y, r: panel.getBoundingClientRect(), moved: false }; try { panel.setPointerCapture(e.pointerId); } catch (er) {} panel.classList.add('dragging'); }, true);
const endDrag = () => { if (!pDrag) return; if (pDrag.moved) pSwallow = true; pDrag = null; panel.classList.remove('dragging'); requestAnimationFrame(measurePanel); };
panel.addEventListener('pointerup', endDrag); panel.addEventListener('pointercancel', endDrag); panel.addEventListener('lostpointercapture', endDrag);
panel.addEventListener('click', (e) => { if (pSwallow) { pSwallow = false; e.stopPropagation(); e.preventDefault(); } }, true);   // a drag is never also Continue
$('recenterBtn').addEventListener('click', (e) => { e.stopPropagation(); setPanelOff(0, 0); requestAnimationFrame(measurePanel); });
DESK.addEventListener('change', () => { if (!DESK.matches) setPanelOff(0, 0); });

// Only the text panel and the Continue button move the story on. The art is for looking at and touching.
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button, a');
  if (b && b !== moreEl) return;
  if (!sheet.hidden) return;
  if (mode === 'line') advance();
  else if (mode === 'choice' && typing && !typing.done) { typing.finish(); requestAnimationFrame(markScroll); }   // Continue at a choice: the words, nothing else
});
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!sheet.hidden) { if (e.key === 'Escape') closeSettings(); return; }
  if (seatUi && seatUi.isOpen()) { if (e.key === 'Escape') seatUi.closeSheet(); return; }   // the agent window, opened: its keys are its own
  if (savesUi.isOpen()) { if (e.key === 'Escape') savesUi.close(); return; }
  if (devUi && devUi.isOpen()) { if (e.key === 'Escape') devUi.close(); return; }
  if (mode === 'gate' && (e.key === 'Enter' || e.key === ' ') && !(e.target && e.target.closest && e.target.closest('button, a, input, summary'))) { e.preventDefault(); $('begin').click(); return; }   // a key on a button (Settings, the sound) is that button's
  if (kback && !fullUi && (e.key === 'Backspace' || e.key === 'ArrowLeft')) { e.preventDefault(); audio.play('boop'); goBack(); return; }   // the kids edition's Back, from a keyboard
  if (__EVERY_ROAD_DEV__ && devPlay && mode !== 'gate' && (e.key === 'Backspace' || e.key === 'ArrowLeft')) { e.preventDefault(); if (!shifting()) devPlay.back(); return; }   // dev only: one screen back
  // Space: a press is Continue, as always; held, it is Peek (the whole picture until it is let go).
  if (e.key === ' ' && (mode === 'line' || mode === 'choice') && !(e.target && e.target.closest && e.target.closest('button, input, textarea, select, summary, a'))) { e.preventDefault(); spaceDown(mode === 'line' || (mode === 'choice' && !!typing && !typing.done)); return; }
  // Enter on a top-bar button (Peek, the sound, Settings) or Recenter is that button's own, never Continue
  if (e.key === 'Enter' && e.target && e.target.closest && e.target.closest('.tools button, #recenterBtn')) return;
  if (mode === 'line' && (e.key === 'Enter' || e.key === 'ArrowRight')) { e.preventDefault(); advance(); return; }
  if (mode === 'choice' && typing && !typing.done && (e.key === 'Enter' || e.key === 'ArrowRight')) { e.preventDefault(); typing.finish(); return; }
  if (mode === 'choice' && /^[1-9]$/.test(e.key)) {
    const b = choicesEl.querySelectorAll('.choice')[Number(e.key) - 1];
    if (b) { e.preventDefault(); b.click(); }
  }
});
if (!reduced && window.matchMedia('(pointer: fine)').matches) {
  window.addEventListener('pointermove', (e) => {
    const s = stage.querySelector('.bgwrap').style;
    s.setProperty('--px', ((e.clientX / window.innerWidth - 0.5) * -1.6).toFixed(3));
    s.setProperty('--py', ((e.clientY / window.innerHeight - 0.5) * -1.2).toFixed(3));
  }, { passive: true });
}

// The test seam: the browser checks read getState(). It holds hidden values, so it is a test hook, not an agent
// seat; an agent goes through observe() and actions(), which hold only what a person sees.
window.everyRoad = {
  getState: () => (game ? game.getState() : null),
  listChoices: () => (game ? game.listChoices() : []),
  choose: (id) => pick(id, true, { kind: 'pick', id }, 'script'),
  observe: () => (game ? game.observe() : null),   // what a player sees: no hidden values
  sound: () => audio.bedState(),                    // which recorded beds are playing, whether sound is on, how loud
  remote: (a) => audio.pressRemote(a),              // the lock screen or an earbud pressed: 'pause' or 'play' (the checks)
  audio: () => audio.debug(),                       // the buses, the switch, the ducking, the game sounds going (test/stress-back.mjs)
  sfx: (name) => audio.play(name),                  // play one sound effect, as the story would (is the effects sound alive)
  narration: () => narr.state(),                    // the voice: on, which voice, speaking, what is queued, clips late or missing
  meter: () => audio.meter(),                       // the level of the beds, the sounds and the voice, in dBFS (the mix check)
  screen: () => (game ? screenNow(game.observe()) : ''),   // which screen this is (1·2·4), as the dev bar and the agent door name it
  sky: () => sky.state(),                           // the weather and light over the picture
  skyFlash: () => sky.flashNow(),                   // (the checks: a flash of lightning now, where the sky has any)
  timing: () => (timed ? { targets: !!timed.targets, wait: timed.wait, ms: timed.ms, lead: timed.lead, startsIn: Math.round(timed.t0 - performance.now()), windowIn: Math.round(timed.tWin - performance.now()), over: !!timed.over, fired: !!timed.fired, paused: !!timed.stoppedAt, startedAt: Math.round(timed.started), endsIn: Math.round(timed.started + timed.wait + timed.ms - performance.now()) } : null),
  clocksPaused: () => clocksPaused(),
  peek: () => ({ on: peekOn, held: peekHeld }),
  badge: (who) => { const d = document.createElement('div'); const url = badge(d, who); return { url, mark: d.dataset.mark === '1', initial: d.dataset.initial }; },   // the narrator's round badge, as it would be drawn
  panelOff: () => ({ ...pOff, desk: DESK.matches, recenter: !$('recenterBtn').hidden }),
  typing: () => !!(typing && !typing.done),        // the words of this screen are still coming
  notice: () => (noticeEl && !noticeEl.hidden ? noticeEl.textContent : (noticeEl && noticeEl.dataset.skipped) ? `(${noticeEl.dataset.skipped})` : ''),   // the carry notice on screen, if any
  demo: () => (DEMO ? { notes: demoNotes, seen: [...demoRun().seen], paid: { ...demo.paid }, note: noteBox.hidden ? null : { text: $('demoNoteText').innerText, gone: noteBox.classList.contains('gone') } } : null),   // demo mode's state
  holding: () => (hold ? { id: hold.id, need: hold.need, held: Math.round(hold.held), down: hold.by.size > 0, by: [...hold.by], grip: !!hold.grip, pic: !!hold.pic } : null),
  react: () => react.state(),                       // the picture's own answer to a hold: the ring, how far it has pushed in, the tremble, the flinch
  full: () => (fullUi ? (fullUi.state ? fullUi.state() : fullUi.progress ? fullUi.progress() : true) : null),   // the full-screen game that is open, if any   // the press-and-hold on screen, if any
  slot: () => slot, side: () => !!side,             // which save slot is playing; whether this is a side trip
  seat: () => (seatUi ? { ...seatUi.state(), fit: artUi.fitted() } : null),   // the agent seat: who sits, what its window shows
  spots: () => ({ fit: artUi.fitted(), list: artUi.spots() }),   // the things on the picture: whether the whole picture is shown, and how far each glint is off its thing
  stickers: () => stickers.state(),                 // the characters on the picture: who, where, moved, wiggling
  kids: () => KIDS,                                 // the kids edition
  back: () => (kback ? kback.depth() : 0),         // the kids edition's Back: how many screens it can go back through
  touch: () => (touch ? touch.answered() : 0),     // the kids edition: taps answered so far
};
