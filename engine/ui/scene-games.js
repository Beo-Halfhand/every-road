import { clocksPaused } from './pause.js';
// Small games played on the picture itself (a playtest, 2026-11-15: "interactions", not button pushes). The scene's
// picture takes the screen, and the thing the reader works on is in it: the dog they whistle to, the gate they hold
// against the wind, the post they lift, the animals they bring in. What a gesture means is the engine's
// (engine/minigames/); this file draws and listens. Every one keeps the same rules (the interaction rules from a playtest, 2026-11-15):
//
//   one look        an amber ring on the thing itself, and nowhere else
//   the ask line    names the action ("Drag up to whistle")
//   a ghost hand    shows the gesture after about 3 s with nothing done
//   a tap           still does something: the fallback is never "nothing happens"
//   misses are felt the picture answers, a soft sound, a buzz where the phone has one; never a punishment screen
//   readable first  a clock only starts once the picture and the ask line have been up a moment (LEAD_MS)
//   targets first   no countdown starts before what it is about is drawn (UX rule R13; a playtest, 2026-11-16: the lights
//                   on the horses did not show until the clock was half gone). The frame's clock does not move, and
//                   its lead does not count, until the picture is in and the game says its things are on screen
//   it finishes     once begun it runs to its end; nothing on the words can reset it (UX rules M4, R9)
//
// Shared: sceneFrame() lays the picture out (cover, or fitted to a box so every target shows on a phone) and maps
// picture percentages to the screen, so rings, panels and sprites stay on their things at any size.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const LEAD_MS = 1200;   // the picture and its ask line are up this long before any clock moves
const IDLE_MS = 3000;          // the ghost hand shows after this long with nothing done
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* no vibration here */ } };
const images = new Map();
export function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (!images.has(url)) images.set(url, new Promise((res) => { const i = new Image(); i.decoding = 'async'; i.onload = () => res(i); i.onerror = () => res(null); i.src = url; }));
  return images.get(url);
}
// A picture painted on flat paper, cut out: the paper's colour goes, the thing stays. For a thing that moves on its
// own (a post that is lifted, a gate that swings). keep(r, g, b) says how much of a pixel is the thing (0 to 1).
export function cutOut(img, { box = null, keep } = {}) {
  const [x0, y0, x1, y1] = box ? [box[0] / 100 * img.naturalWidth, box[1] / 100 * img.naturalHeight, box[2] / 100 * img.naturalWidth, box[3] / 100 * img.naturalHeight].map(Math.round) : [0, 0, img.naturalWidth, img.naturalHeight];
  const c = document.createElement('canvas'); c.width = Math.max(1, x1 - x0); c.height = Math.max(1, y1 - y0);
  const g = c.getContext('2d'); g.drawImage(img, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  try {
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) p[i + 3] = Math.round(255 * clamp(keep(p[i], p[i + 1], p[i + 2]), 0, 1));
    g.putImageData(d, 0, 0);
  } catch (e) { /* a picture from elsewhere cannot be read: it stays whole */ }
  return c;
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Warm wood and straw on cold blue paper: how warm a pixel is decides whether it is the thing.
export const warm = (lo = 0.0, hi = 0.12) => (r, g, b) => smooth(lo, hi, (r - b) / 255 + (g - b) / 510);
// Anything that is not the blue of the paper: a grey post, a pale stone.
export const paperGone = (lo = -0.24, hi = -0.11) => (r, g, b) => smooth(lo, hi, (r - b) / 255);
// A cut-out turned a quarter: a thing painted lying down, stood up (deg: 90 turns it clockwise, -90 the other way).
export function quarterTurn(c, deg) {
  const o = document.createElement('canvas'); o.width = c.height; o.height = c.width; const g = o.getContext('2d');
  if (deg > 0) { g.translate(o.width, 0); g.rotate(Math.PI / 2); } else { g.translate(0, o.height); g.rotate(-Math.PI / 2); }
  g.drawImage(c, 0, 0); return o;
}

// ── The frame ──
// host: where it goes (the app). box: [x0, y0, x1, y1] in percent of the picture that must all be on screen (the
// picture is then fitted to it, not cropped); otherwise the picture covers the screen at `pos`.
export function sceneFrame({ host, cls = '', label, artUrl, pos = '50% 50%', box = null, hint = '', audio = null, reduced = false }) {
  const root = el('section', `fullgame scenegame ${cls}`); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', label || hint || 'A small game');
  const view = el('div', 'sg-view'); const back = el('div', 'sg-back'); const img = el('div', 'sg-img'); const over = el('div', 'sg-over');
  back.setAttribute('aria-hidden', 'true'); view.append(back, img, over);   // back: the same picture, soft, behind a picture fitted to a box
  const top = el('div', 'sg-top'); const ask = el('p', 'fullgame-hint sg-ask', hint); ask.setAttribute('aria-live', 'polite');
  const bar = el('div', 'sg-bar'); const fill = el('div', 'sg-fill'); bar.append(fill); bar.hidden = true;
  top.append(ask, bar);
  const foot = el('p', 'fullgame-foot sg-foot'); foot.hidden = true;
  const flashEl = el('div', 'sg-flash'); flashEl.setAttribute('aria-hidden', 'true');
  root.append(view, flashEl, top, foot);
  root.addEventListener('click', (ev) => ev.stopPropagation());
  host.append(root);
  let nat = [1280, 800], posXY = [0.5, 0.5], geo = { s: 1, ox: 0, oy: 0, w: 0, h: 0 };
  const m = /(-?[\d.]+)%\s+(-?[\d.]+)%/.exec(pos || ''); if (m) posXY = [Number(m[1]) / 100, Number(m[2]) / 100];
  const onLayout = new Set();
  function layout() {
    const W = view.clientWidth, H = view.clientHeight; if (!W || !H) return;
    const [iw, ih] = nat; let s, ox, oy;
    if (box) {
      const bw = ((box[2] - box[0]) / 100) * iw, bh = ((box[3] - box[1]) / 100) * ih;
      s = Math.min(W / bw, H / bh);   // the box fits; the rest of the picture shows round it where there is room
      const cx = ((box[0] + box[2]) / 200) * iw, cy = ((box[1] + box[3]) / 200) * ih, sw = iw * s, sh = ih * s;
      ox = sw >= W ? clamp(W / 2 - cx * s, W - sw, 0) : (W - sw) / 2;
      oy = sh >= H ? clamp(H / 2 - cy * s, H - sh, 0) : (H - sh) / 2;
    } else { s = Math.max(W / iw, H / ih); ox = (W - iw * s) * posXY[0]; oy = (H - ih * s) * posXY[1]; }
    geo = { s, ox, oy, w: W, h: H };
    Object.assign(img.style, { width: `${iw * s}px`, height: `${ih * s}px`, transform: `translate(${ox.toFixed(1)}px, ${oy.toFixed(1)}px)` });
    for (const f of onLayout) f(geo);
  }
  const at = (x, y) => [geo.ox + (x / 100) * nat[0] * geo.s, geo.oy + (y / 100) * nat[1] * geo.s];   // picture % -> px in the view
  const fromPx = (px, py) => [((px - geo.ox) / (nat[0] * geo.s)) * 100, ((py - geo.oy) / (nat[1] * geo.s)) * 100];
  const local = (ev) => { const r = view.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  function setArt(url, { fade = 0 } = {}) {
    if (!url) return;
    if (fade && !reduced) { const ghost = img.cloneNode(); ghost.classList.add('sg-old'); view.insertBefore(ghost, img.nextSibling); requestAnimationFrame(() => { ghost.style.opacity = '0'; ghost.style.transitionDuration = `${fade}ms`; }); setTimeout(() => ghost.remove(), fade + 60); }
    img.style.backgroundImage = back.style.backgroundImage = `url("${url}")`;
  }
  setArt(artUrl);
  let pictureIn = false;   // the picture has loaded (or failed to: a game is never stuck on a picture) and has had a frame to be painted
  loadImage(artUrl).then((i) => { if (i) { nat = [i.naturalWidth, i.naturalHeight]; layout(); } requestAnimationFrame(() => requestAnimationFrame(() => { pictureIn = true; })); });
  const onSize = () => layout(); window.addEventListener('resize', onSize);
  requestAnimationFrame(layout);

  // One look: the amber ring, on the thing.
  function ring(x, y, { size = 54, cls: c = '' } = {}) {
    const r = el('span', `sg-ring ${c}`); r.setAttribute('aria-hidden', 'true'); over.append(r);
    const o = { el: r, x, y, size, place() { const [px, py] = at(o.x, o.y); r.style.left = `${px}px`; r.style.top = `${py}px`; r.style.width = r.style.height = `${o.size}px`; }, move(nx, ny) { o.x = nx; o.y = ny; o.place(); } };
    onLayout.add(o.place); o.place(); return o;
  }
  // The ghost hand: after IDLE_MS with nothing done, a soft hand shows the gesture along pts() (px in the view).
  let idle = 0, ghostOn = false, ghostTimer = 0;
  const hand = el('span', 'sg-ghost'); hand.setAttribute('aria-hidden', 'true'); hand.hidden = true; over.append(hand);
  let ghostPath = null;
  function ghostLoop() {
    if (!ghostOn || !ghostPath) { hand.hidden = true; return; }
    const pts = ghostPath(); if (!pts || pts.length < 1) { hand.hidden = true; return; }
    hand.hidden = false; const t0 = performance.now(), dur = pts.length > 1 ? 1300 : 900;
    const step = (now) => {
      if (!ghostOn) { hand.hidden = true; return; }
      const p = Math.min(1, (now - t0) / dur), f = p * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - Math.max(0, i);
      const a = pts[Math.max(0, i)], b = pts[Math.min(pts.length - 1, Math.max(0, i) + 1)] || a;
      hand.style.transform = `translate(${(a[0] + (b[0] - a[0]) * k).toFixed(1)}px, ${(a[1] + (b[1] - a[1]) * k).toFixed(1)}px)`;
      hand.classList.toggle('press', p > 0.02 && p < 0.98);
      if (p < 1) requestAnimationFrame(step); else ghostTimer = setTimeout(ghostLoop, 900);
    };
    requestAnimationFrame(step);
  }
  function ghost(path) { ghostPath = path; poke(); }
  // A showing: the hand makes the gesture once, at the very start, before the clock (a playtest, 2026-11-16, on the lift:
  // the player was not sure what the goal was or which way to move). path() gives the points once the game's things are
  // drawn (null until then). A game that asks for one keeps its clock still until it is over (showing.done), the
  // same way no countdown starts before its targets (UX rule R13). A finger or a key down ends it at once: the
  // reader has it. Reduced motion: the hand is shown where the gesture starts, then where it ends; it does not travel.
  let demo_ = null;
  function demo(path, { dur = 1700, before = 350, after = 450 } = {}) {
    const d = { done: false, began: false }; demo_ = d;
    d.end = () => { if (d.done) return; d.done = true; hand.hidden = true; hand.classList.remove('press', 'showing'); if (demo_ === d) demo_ = null; poke(); };
    let t0 = 0;
    const at = (pts, f) => { const i = Math.min(pts.length - 2, Math.floor(f)), k = f - i, a = pts[i], b = pts[i + 1]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    const step = (now) => {
      if (d.done) return; if (over_) { d.end(); return; }
      const pts = pictureIn && geo.w > 0 ? path() : null;
      if (!pts || pts.length < 2) { requestAnimationFrame(step); return; }
      if (!t0) { t0 = now; d.began = true; clearTimeout(idle); clearTimeout(ghostTimer); ghostOn = false; hand.hidden = false; hand.classList.add('showing'); }
      const t = now - t0, travel = reduced ? 700 : dur, p = clamp((t - before) / travel, 0, 1), e = reduced ? (p < 0.5 ? 0 : 1) : p * p * (3 - 2 * p);
      const [x, y] = at(pts, e * (pts.length - 1));
      hand.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; hand.classList.toggle('press', t > before * 0.6 && t < before + travel + after * 0.5);
      if (t >= before + travel + after) { d.end(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    return d;
  }
  // Idle means nothing pressed: while a finger (or a key) is down the hand never shows; it may after it lifts.
  const downs = new Set();
  function poke() { if (demo_ && !demo_.done) return; ghostOn = false; hand.hidden = true; clearTimeout(idle); clearTimeout(ghostTimer); if (ghostPath && !over_ && !downs.size) idle = setTimeout(() => { ghostOn = true; ghostLoop(); }, IDLE_MS); }
  root.addEventListener('pointerdown', (ev) => { downs.add(`p${ev.pointerId}`); if (demo_) demo_.end(); poke(); }, true);
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, (ev) => { if (downs.delete(`p${ev.pointerId}`)) poke(); }, true);
  window.addEventListener('keydown', (ev) => { if (root.isConnected && !ev.repeat) { downs.add(`k${ev.key}`); if (demo_) demo_.end(); poke(); } }, true);
  window.addEventListener('keyup', (ev) => { if (downs.delete(`k${ev.key}`)) poke(); }, true);
  // A miss, felt: the picture flinches, a soft sound, a buzz. Never a buzzer, never a screen of its own.
  function felt(kind = 'miss') {
    if (!reduced) { root.classList.remove('sg-flinch'); void root.offsetWidth; root.classList.add('sg-flinch'); }
    if (audio) audio.play(kind); buzz(kind === 'impact' ? [60, 40, 120] : 35);
  }
  // Thunder that reads with the sound off: a white flash and a hard shake, as well as the sound.
  function thunder() {
    flashEl.classList.remove('on'); void flashEl.offsetWidth; flashEl.classList.add(reduced ? 'soft' : 'on');
    if (!reduced) { root.classList.remove('sg-shake'); void root.offsetWidth; root.classList.add('sg-shake'); }
    if (audio) audio.play('impact'); buzz([80, 50, 160]);
  }
  // The clock. No countdown starts before what it is about can be seen (UX rule R13): nothing counts, not even the
  // lead, until the picture is in and the game says its things are drawn (ready()). Then it waits LEAD_MS (the
  // picture is readable first), then runs `ms` of time on screen (a hidden tab does not use it up). tick(left 0..1);
  // done() once. timing() says when the things were first seen and when the clock began, for the checks.
  let over_ = false, timing_ = { shown: false, started: false, gap: null };
  function clock(ms, { tick = () => {}, done = () => {}, lead = LEAD_MS, ready = () => true } = {}) {
    bar.hidden = false; let last = 0, left = ms, wait = reduced ? Math.min(lead, 600) : lead, raf = 0, stopped = false, shownAt = 0;
    const loop = (now) => {
      if (stopped || over_) return;
      const dt = last && !clocksPaused() ? Math.min(100, now - last) : 0; last = now;
      if (!shownAt) { if (pictureIn && geo.w > 0 && ready()) { shownAt = now; timing_ = { shown: true, started: false, gap: null }; } }
      else if (wait > 0) { wait -= dt; if (wait <= 0) timing_ = { shown: true, started: true, gap: Math.round(now - shownAt) }; }
      else left -= dt;
      fill.style.transform = `scaleX(${clamp(left / ms, 0, 1).toFixed(4)})`; bar.classList.toggle('urgent', left < ms * 0.3); bar.classList.toggle('held', wait > 0);
      tick(clamp(left / ms, 0, 1), wait > 0);
      if (left <= 0) { stopped = true; done(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return { stop() { stopped = true; cancelAnimationFrame(raf); }, left: () => Math.max(0, left), started: () => wait <= 0, shown: () => shownAt > 0 };
  }
  function close(after = 0, then = null) { over_ = true; ghostOn = false; clearTimeout(idle); clearTimeout(ghostTimer); setTimeout(() => { destroy(); if (then) then(); }, after); }
  function destroy() { over_ = true; ghostOn = false; clearTimeout(idle); clearTimeout(ghostTimer); window.removeEventListener('resize', onSize); root.remove(); }
  return { root, view, img, over, ask, foot, bar, at, fromPx, local, where: local, ring, ghost, demo, poke, felt, thunder, clock, setArt, layout, onLayout, close, destroy, geo: () => geo, nat: () => nat, isOver: () => over_, timing: () => ({ ...timing_ }), pictureIn: () => pictureIn };
}

// ── Whistle: drag to shape a sound ──
// Press anywhere and drag up along the amber line. The whistle rises in pitch and loudness with the finger; the
// picture answers (ears at half way, the head at the top). Let go at the top: the call. Low, or too slow over it:
// the wind swallows it, and they may go again while the time lasts. A tap: a short, weak whistle. The Up arrow held
// down whistles too. With motion reduced, a slider does the same, and the picture only cuts.
export const WHISTLE = { top: 0.9, slowMs: 1700 };
// from: the press that opened the picture ({ x, y, id }), still down: the drag goes on from it, so pressing the
// button and dragging up is one gesture (a playtest, 2026-11-16: the open-then-drag step was easy to miss).
export function runWhistle({ host, game, artUrl, posOf = () => '', reduced, relaxed, audio, from = null, onDone }) {
  const frames = (game.art && game.art.length ? game.art : []).map((k) => artUrl(k)).filter(Boolean);
  frames.forEach(loadImage);
  const f = sceneFrame({ host, cls: 'whistle', label: game.title || 'Whistle', artUrl: frames[0] || artUrl(''), pos: posOf((game.art || [])[0]) || '50% 50%', audio, reduced, hint: game.hint || 'Drag up to whistle. Let go at the top.' });
  const line = el('div', 'whistle-line'); line.setAttribute('aria-hidden', 'true'); const lit = el('div', 'whistle-lit'); line.append(lit); f.over.append(line);
  const start = el('span', 'sg-ring whistle-start'); start.setAttribute('aria-hidden', 'true'); f.over.append(start);
  const ms = (game.seconds || 8) * (relaxed ? 2 : 1) * 1000;
  let done = false, press = null, frame = 0, tries = 0, timeUp = false, keyUp = null;
  const geom = () => { const g = f.geo(); const x = g.w * 0.5, y0 = g.h * 0.8, y1 = g.h * 0.24; return { x, y0, y1, len: Math.max(140, Math.min(380, y0 - y1)) }; };
  const placeLine = () => { const { x, y0, len } = geom(); Object.assign(line.style, { left: `${x}px`, top: `${y0 - len}px`, height: `${len}px` }); Object.assign(start.style, { left: `${x}px`, top: `${y0}px`, width: '58px', height: '58px' }); };
  f.onLayout.add(placeLine); requestAnimationFrame(placeLine);
  const show = (n) => { if (n !== frame) { if (frames[n] && frames[n] !== frames[frame]) f.setArt(frames[n], { fade: 140 }); frame = n; f.root.classList.toggle('top', n === 2); } };   // at the top the picture pushes in: he hears it
  const finish = (input, after = 900) => { if (done) return; done = true; if (clock) clock.stop(); f.close(after, () => onDone(input)); };
  const fail = (why) => {
    tries++; show(0); f.felt('miss'); lit.style.transform = 'scaleY(0)';
    f.ask.textContent = why === 'slow' ? 'Too slow: the wind took it. Again, in one go.' : 'The wind took it. Again: all the way up.';
    if (timeUp) finish({ kind: 'timeout' }, 700);
  };
  const begin = (y, how, more = {}) => {
    if (done || press) return;
    press = { y, t: performance.now(), p: 0, top: 0, how, ...more, voice: audio ? audio.voice('whistle') : { set() {}, end() {} } };
    press.voice.set(0); line.classList.add('on');
  };
  const reach = (p) => {
    if (!press) return; press.p = clamp(p, 0, 1); press.voice.set(press.p); lit.style.transform = `scaleY(${press.p.toFixed(3)})`;
    if (press.p >= 0.5 && frame < 1) show(1);
    if (press.p >= WHISTLE.top) { if (!press.top) press.top = performance.now(); show(2); } else if (frame === 2) show(1);
  };
  const end = () => {
    if (!press) return; const pr = press; press = null; line.classList.remove('on');
    const took = (pr.top || performance.now()) - pr.t, tap = pr.how === 'pointer' && pr.p < 0.06 && performance.now() - pr.t < 350;
    // A tap is a short whistle only on the ring (the fallback that always does something). The tap that opened the
    // picture is not one, and a tap anywhere else is a nudge: nothing is spent, and the hand shows the drag.
    if (tap && (pr.opened || !pr.onRing)) { pr.voice.end(); if (!pr.opened) { f.ask.textContent = 'Press and drag up, all the way. (A tap on the ring is a short whistle.)'; audio && audio.play('tick'); } return; }
    if (tap) { pr.voice.set(0.3); pr.voice.end('good'); show(1); f.ask.textContent = 'A short whistle, half lost in the wind.'; finish({ kind: 'whistle', tap: true }, 1100); return; }
    if (pr.p >= WHISTLE.top && took <= WHISTLE.slowMs * (relaxed ? 1.6 : 1)) { pr.voice.end('good'); show(2); f.ask.textContent = 'He hears you.'; buzz(25); finish({ kind: 'whistle', reach: pr.p, ms: Math.round(took) }, 1200); return; }
    pr.voice.end('lost'); fail(pr.p >= WHISTLE.top ? 'slow' : 'low');
  };
  const onRing = (ev) => { const r = f.view.getBoundingClientRect(), g = geom(); return Math.hypot(ev.clientX - r.left - g.x, ev.clientY - r.top - g.y0) <= 64; };
  f.view.addEventListener('pointerdown', (ev) => { if (ev.target.closest('input')) return; ev.preventDefault(); begin(ev.clientY, 'pointer', { onRing: onRing(ev) }); try { f.view.setPointerCapture(ev.pointerId); } catch (e) {} });
  if (from) {   // the press that opened the picture is still down: its drag is the whistle
    begin(from.y, 'pointer', { opened: true });
    const mv = (ev) => { if (ev.pointerId === from.id && press && press.opened) reach((press.y - ev.clientY) / geom().len); };
    const up = (ev) => { if (ev.pointerId !== from.id) return; window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); if (press && press.opened) end(); };
    window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
  }
  f.view.addEventListener('pointermove', (ev) => { if (!press || press.how !== 'pointer') return; reach((press.y - ev.clientY) / geom().len); });
  f.view.addEventListener('pointerup', () => { if (press && press.how === 'pointer') end(); });
  f.view.addEventListener('pointercancel', () => { if (press && press.how === 'pointer') end(); });
  f.view.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  // The keyboard: hold the Up arrow; the whistle climbs on its own and is let go with the key.
  const kd = (ev) => {
    if (done || ev.key !== 'ArrowUp' || ev.repeat) return; ev.preventDefault(); ev.stopPropagation();
    begin(0, 'key'); const t0 = performance.now();
    const climb = () => { if (!press || press.how !== 'key') return; reach((performance.now() - t0) / 1000); keyUp = requestAnimationFrame(climb); }; keyUp = requestAnimationFrame(climb);
  };
  const ku = (ev) => { if (ev.key !== 'ArrowUp' || !press || press.how !== 'key') return; ev.preventDefault(); cancelAnimationFrame(keyUp); end(); };
  window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true);
  // Reduced motion: a slider, the same rise without anything moving on its own.
  if (reduced) {
    const s = el('input', 'whistle-slider'); s.type = 'range'; s.min = '0'; s.max = '100'; s.value = '0'; s.setAttribute('aria-label', 'Whistle: slide up and let go at the top');
    s.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    s.addEventListener('input', () => { if (!press) begin(0, 'slider'); reach(Number(s.value) / 100); });
    s.addEventListener('change', () => { end(); s.value = '0'; });
    f.foot.hidden = false; f.foot.textContent = 'Or slide it up and let go at the top.'; f.root.append(s);
  }
  f.ghost(() => { const { x, y0, len } = geom(); return [[x, y0], [x, y0 - len * 0.5], [x, y0 - len]]; });
  const clock = f.clock(ms, { ready: () => !!line.style.height, done: () => { timeUp = true; if (!press) finish({ kind: 'timeout' }, 600); } });   // the line to drag along is up first
  const cleanup = () => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); if (press && press.voice) { press.voice.end(); press = null; } };   // torn down mid-press: the whistle stops with it
  const destroy0 = f.destroy; f.destroy = () => { cleanup(); destroy0(); };
  return { el: f.root, state: () => ({ frame, tries, p: press ? press.p : 0, over: done, clock: f.timing() }), destroy() { done = true; clock.stop(); cleanup(); f.destroy(); } };
}

// ── Tug: hold the gate against the wind ──
// The gate's two halves are cut out of its picture and swing over the empty gateway. Gusts shove them open. The
// reader presses on the gate and pushes toward the post, and holds it there (reworked 2026-11-16, a playtest: "the text
// says shoulder into the gate and hold it, but the game asks you to drag it back"). How far they have pushed is how
// hard they lean: it is where the finger is that counts, not how it moves, so there is nothing to scrub. A press
// alone only braces it (weak). Each gust shoves back: the lean is knocked down while it blows and comes back as it
// drops, so they push further in, or ride it out. The last gust is the thunder. If the halves blow all the way open,
// the latch snaps and the gap shows what went through. Space held leans in harder and harder; a tap is one shove.
// brace: a hand on it, no push. lean: a full push (leanPx of travel toward the post; up to `max` of it counts, the
// room a big gust needs). shove: how hard a gust knocks the lean back; ease: how fast that passes; shoveMax: its most.
// (0.0.18, after the third playtest: "I'd even enforce it a bit more." The gusts push a touch harder and knock more
// of the lean back: gust 0.62 to 0.70, shove 0.55 to 0.64, the most a gust takes 0.55 to 0.62. Worked through: a full
// push never gives; one length of push gives a quarter at the thunder (it was a sixth); half a length still holds,
// just; a push of under a third no longer does. The thunder itself is as it was.)
export const TUG = { brace: 0.2, lean: 1, leanPx: 84, max: 1.55, shove: 0.64, ease: 1.1, shoveMax: 0.62, key: 1.5, tap: 0.1, base: 0.1, gust: 0.7, thunder: 1.6, gustMs: 1150, rate: 0.55, snapAt: 1 };
export function windAt(t, T, gusts = 3) {   // the wind's shove at t ms of a T ms pull: a few gusts, then the thunder
  let w = TUG.base;
  const bump = (c, amp, wid) => { const x = (t - c) / wid; return Math.abs(x) < 1 ? amp * Math.cos(x * Math.PI / 2) ** 2 : 0; };
  for (let i = 0; i < gusts; i++) w += bump(T * (0.14 + (0.56 * i) / Math.max(1, gusts - 1)), TUG.gust, TUG.gustMs);
  return w + bump(T * 0.86, TUG.thunder, TUG.gustMs * 1.1);
}
export function runTug({ host, game, artUrl, posOf = () => '', reduced, relaxed, audio, onDone }) {
  const p = game.panel || { left: 15, meet: 51, right: 82, top: 30, bottom: 80 };
  const HINT = game.hint || 'Press on the gate and push toward the post. Hold it there.';
  const f = sceneFrame({ host, cls: 'tug', label: game.title || 'Hold the gate', artUrl: artUrl(game.gap || game.shut), pos: posOf(game.gap || game.shut) || '50% 50%', audio, reduced, hint: HINT });
  // Behind the halves: the empty gateway if the story has a picture of it; otherwise the gate's own picture, blurred and
  // darkened in the gap as it opens, so what shows through is the dark beyond.
  const veil = el('div', 'tug-veil'); veil.hidden = !!game.gap; f.over.before(veil);
  const stage3 = el('div', 'tug-gate'); f.over.before(stage3);
  const halves = ['left', 'right'].map((side) => { const h = el('div', `tug-half ${side}`); stage3.append(h); return { side, el: h }; });
  const meter = el('div', 'tug-meter'); const mfill = el('div', 'tug-mfill'); meter.append(mfill); meter.hidden = !reduced; f.root.append(meter);
  const rain = el('canvas', 'tug-rain'); rain.setAttribute('aria-hidden', 'true'); f.view.append(rain);
  let cut = false;   // the halves are drawn: the storm does not start pulling before the gate is there to hold
  loadImage(artUrl(game.shut)).then((img) => {
    if (img) {
      halves[0].el.style.backgroundImage = `url("${cutOut(img, { box: [p.left, p.top, p.meet, p.bottom], keep: warm() }).toDataURL()}")`;
      halves[1].el.style.backgroundImage = `url("${cutOut(img, { box: [p.meet, p.top, p.right, p.bottom], keep: warm() }).toDataURL()}")`;
    }
    requestAnimationFrame(() => { cut = true; });
  });
  if (game.lost) loadImage(artUrl(game.lost));
  const placeGate = () => {
    const [lx, ty] = f.at(p.left, p.top), [mx] = f.at(p.meet, p.top), [rx, by] = f.at(p.right, p.bottom);
    Object.assign(halves[0].el.style, { left: `${lx}px`, top: `${ty}px`, width: `${mx - lx}px`, height: `${by - ty}px` });
    Object.assign(halves[1].el.style, { left: `${mx}px`, top: `${ty}px`, width: `${rx - mx}px`, height: `${by - ty}px` });
    Object.assign(veil.style, { left: `${lx}px`, top: `${ty}px`, width: `${rx - lx}px`, height: `${by - ty}px` });
    const g = f.geo(); rain.width = Math.round(g.w); rain.height = Math.round(g.h);
  };
  f.onLayout.add(placeGate);
  const ringAt = f.ring(p.meet, (p.top + p.bottom) / 2, { size: 64 });
  // The push, drawn: a short track from where the finger went down toward the post. It fills as far as they have
  // pushed; the end of it turns red where a gust has knocked the lean back.
  const push = el('div', 'tug-push'); push.setAttribute('aria-hidden', 'true'); push.hidden = true;
  const pushed = el('div', 'tug-pushed'), leaned = el('div', 'tug-leaned'); push.append(pushed, leaned); f.over.append(push);
  const ms = (game.seconds || 7) * 1000, brace = TUG.brace + (relaxed ? 0.15 : 0);
  let gap = 0, done = false, t = 0, gustSeen = -1, thunderSeen = false, shove = 0, lean = 0, keyRaw = 0, keyDown = false, said = '';
  const held = new Set(); let grip = null;   // grip: the finger that pushes: where it went down, which way the post is, how far it has pushed
  const say = (k, text) => { if (said !== k) { said = k; f.ask.textContent = text; } };
  const swing = () => {
    const a = gap * 78; veil.style.opacity = String(clamp((gap - 0.1) / 0.35, 0, 1));
    if (reduced) { mfill.style.transform = `scaleX(${gap.toFixed(3)})`; halves[0].el.style.opacity = halves[1].el.style.opacity = String(1 - gap * 0.6); }
    else { halves[0].el.style.transform = `rotateY(${a.toFixed(2)}deg)`; halves[1].el.style.transform = `rotateY(${(-a).toFixed(2)}deg)`; }
    const [mx] = f.at(p.meet, 0), [lx] = f.at(p.left, 0); ringAt.el.style.transform = `translate(${(-(mx - lx) * (1 - Math.cos(a * Math.PI / 180))).toFixed(1)}px, 0)`;
  };
  const drawPush = (raw) => {
    push.hidden = !grip; if (!grip) return;
    Object.assign(push.style, { left: `${grip.x}px`, top: `${grip.y}px`, width: `${Math.round(TUG.max * TUG.leanPx)}px`, transform: `translate(0, -50%) rotate(${Math.atan2(grip.dy, grip.dx).toFixed(3)}rad)` });
    pushed.style.transform = `scaleX(${clamp(raw / TUG.max, 0, 1).toFixed(3)})`; leaned.style.transform = `scaleX(${clamp(Math.max(0, raw - shove) / TUG.max, 0, 1).toFixed(3)})`;
  };
  // Rain that slants with the wind.
  const drops = Array.from({ length: reduced ? 0 : 90 }, () => [Math.random(), Math.random(), 0.6 + Math.random() * 0.8]);
  const drawRain = (w) => {
    const c = rain.getContext('2d'); if (!c) return; c.clearRect(0, 0, rain.width, rain.height); c.strokeStyle = 'rgba(200,215,235,.35)'; c.lineWidth = 1.2;
    const sl = 6 + w * 26; c.beginPath();
    for (const d of drops) { d[1] += 0.022 * d[2]; d[0] += 0.004 * w * d[2]; if (d[1] > 1) { d[1] = 0; d[0] = Math.random() * 1.2 - 0.2; } if (d[0] > 1) d[0] -= 1.2; const x = d[0] * rain.width, y = d[1] * rain.height; c.moveTo(x, y); c.lineTo(x - sl * d[2], y - 18 * d[2]); }
    c.stroke();
  };
  const finish = (input, after) => { if (done) return; done = true; clock.stop(); cancelAnimationFrame(raf); push.hidden = true; f.close(after, () => onDone(input)); };
  const snap = () => {
    gap = 1; swing(); halves.forEach((h) => h.el.classList.add('gone')); ringAt.el.hidden = true;
    if (game.lost) f.setArt(artUrl(game.lost), { fade: 500 });
    said = 'snap'; f.ask.textContent = 'The latch snaps.'; f.felt('snap'); finish({ kind: 'tug', held: false }, 1900);
  };
  let last = 0, raf = 0;
  const loop = (now) => {
    if (done) return;
    const dt = last && !clocksPaused() ? Math.min(60, now - last) / 1000 : 0; last = now;
    const going = clock.started();
    const w = going ? windAt(t, ms, game.gusts || 3) : TUG.base * 0.5;
    if (going) t += dt * 1000;
    const k = Math.floor(t / (ms / ((game.gusts || 3) + 1)));
    if (going && w > TUG.base + 0.35 && k !== gustSeen && t < ms * 0.78) { gustSeen = k; if (audio) audio.play('gust'); buzz(20); }
    if (going && !thunderSeen && t >= ms * 0.86 - TUG.gustMs * 0.5) { thunderSeen = true; f.thunder(); }
    // A gust shoves back: the lean is knocked down while it blows, and comes back as the wind drops.
    shove = clamp(shove + (Math.max(0, w - TUG.base) * TUG.shove - shove * TUG.ease) * dt, 0, TUG.shoveMax);
    keyRaw = keyDown ? Math.min(TUG.max, keyRaw + TUG.key * dt) : 0;
    const raw = Math.max(grip ? grip.raw : 0, keyRaw);
    lean = held.size ? clamp(raw - shove, 0, 1) : 0;
    const force = held.size ? brace + lean * TUG.lean : 0;
    gap = clamp(gap + (w * TUG.rate - force) * dt * (going ? 1 : 0.2), 0, 1);
    swing(); drawRain(w); drawPush(raw);
    f.root.classList.toggle('leaning', lean > 0.3); f.root.classList.toggle('shoved', held.size > 0 && shove > 0.2 && raw - shove < 0.6);
    if (going) {
      const blowing = w > TUG.base + 0.35;
      if (thunderSeen && blowing) say('thunder', held.size ? 'Thunder. Hold it!' : 'Thunder. Get on the gate!');
      else if (blowing) say('gust', !held.size ? 'A gust. Get on the gate and push!' : lean < 0.5 ? 'A gust shoves back. Push harder toward the post.' : 'A gust. You have it. Hold.');
      else if (!held.size) say('hint', HINT);
      else say('calm', raw < 0.3 ? 'You are braced. Now push toward the post.' : 'Holding. Stay on it.');
    }
    if (gap >= TUG.snapAt) { snap(); return; }
    raf = requestAnimationFrame(loop);
  };
  f.view.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); held.add(`p${ev.pointerId}`); f.root.classList.add('bracing'); buzz(15);
    if (!grip) {   // the push is measured from here, toward the post (where the halves meet); pressed on the post itself, any way counts
      const [x, y] = f.where(ev), [mx, my] = f.at(p.meet, (p.top + p.bottom) / 2), d = Math.hypot(mx - x, my - y), free = d < 36;
      grip = { id: ev.pointerId, x, y, t: performance.now(), moved: 0, raw: 0, free, dx: free ? 1 : (mx - x) / d, dy: free ? 0 : (my - y) / d };
    }
    try { f.view.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  f.view.addEventListener('pointermove', (ev) => {
    if (!grip || grip.id !== ev.pointerId) return;
    const [x, y] = f.where(ev), ox = x - grip.x, oy = y - grip.y, far = Math.hypot(ox, oy); grip.moved = Math.max(grip.moved, far);
    if (grip.free && far > 6) { grip.dx = ox / far; grip.dy = oy / far; }
    grip.raw = clamp((grip.free ? far : ox * grip.dx + oy * grip.dy) / TUG.leanPx, 0, TUG.max);   // where the finger is, not how it moved
  });
  const letGo = (id) => { held.delete(id); if (!held.size) f.root.classList.remove('bracing'); };
  for (const n of ['pointerup', 'pointercancel']) f.view.addEventListener(n, (ev) => {
    if (grip && grip.id === ev.pointerId) {
      // a tap: one shove of the shoulder (the fallback that always does something)
      if (n === 'pointerup' && grip.moved < 8 && performance.now() - grip.t < 280 && !done) { gap = clamp(gap - TUG.tap, 0, 1); if (audio) audio.play('thud'); }
      grip = null;
    }
    letGo(`p${ev.pointerId}`);
  });
  f.view.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  const KEYS = new Set([' ', 'Enter', '1']);
  const kd = (ev) => { if (done || ev.repeat || !KEYS.has(ev.key)) return; ev.preventDefault(); ev.stopPropagation(); held.add('key'); keyDown = true; keyRaw = Math.max(keyRaw, 0.5); f.root.classList.add('bracing'); };
  const ku = (ev) => { if (KEYS.has(ev.key)) { keyDown = false; letGo('key'); } };
  window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true);
  const onBlur = () => { held.clear(); grip = null; keyDown = false; f.root.classList.remove('bracing'); }; window.addEventListener('blur', onBlur);
  // The ghost hand: down on the gate, a push in to the post, and held there.
  f.ghost(() => { const [mx, my] = f.at(p.meet, (p.top + p.bottom) / 2), s = f.geo(); const from = clamp(mx + 120, 30, s.w - 30), to = clamp(mx + 120 - TUG.leanPx, 30, s.w - 30); return [[from, my], [to, my], [to, my], [to, my]]; });
  const clock = f.clock(ms, { ready: () => cut, done: () => { if (gap < TUG.snapAt) { gap = 0; swing(); if (audio) { audio.play('thud'); audio.play('latch'); } said = 'held'; f.ask.textContent = 'The wind drops. It held.'; buzz(30); finish({ kind: 'tug', held: true }, 1100); } } });
  raf = requestAnimationFrame(loop);
  const cleanup = () => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); window.removeEventListener('blur', onBlur); };
  const destroy0 = f.destroy; f.destroy = () => { cleanup(); destroy0(); };
  return { el: f.root, state: () => ({ gap: Math.round(gap * 1000) / 1000, held: held.size > 0, lean: Math.round(lean * 100) / 100, pushed: Math.round((grip ? grip.raw : keyRaw) * 100) / 100, shove: Math.round(shove * 100) / 100, t: Math.round(t), over: done, clock: f.timing() }), destroy() { done = true; clock.stop(); cancelAnimationFrame(raf); cleanup(); f.destroy(); } };
}

// ── Lift: something heavy, stood up by hand ──
// The thing is cut out of its own picture (painted alone on flat paper) and lies in the mud with its foot at its
// hole. A dashed outline stands where it has to go, and a faint arc runs from where it lies up to that line.
// Reworked after the second playtest (2026-11-16: "choppy, it never really comes out or goes in the hole, can't tell
// when or how to succeed"):
//   - the reader takes hold of it and swings it up: it turns about its foot toward wherever the finger is. A drag
//     straight up anywhere else on the picture raises it too.
//   - it is heavy, and it is smooth: each frame it moves toward where the hand wants it, eased, and never faster
//     than LIFT.rate, however the hand moves. Nothing is added in steps.
//   - held still it stays where it is. Let go, and it sinks back slowly (LIFT.fall).
//   - brought up to the line (LIFT.seat) it stands, then drops into its hole: a thud, the picture answers, and the
//     words say it is in. That is the whole of succeeding.
//   - when the time runs out with no hand on it, it falls back flat and the words say so. A press under way is
//     never cut off (R9): it is decided when they let go.
// Space or the Up arrow held raises it steadily; a tap heaves it a little.
export const LIFT = { rate: 0.62, ease: 9, fall: 0.1, key: 0.24, tap: 0.08, seat: 0.94, travel: 0.5, near: 78 };
export function runLift({ host, game, artUrl, posOf = () => '', reduced, relaxed, audio, onDone }) {
  // The picture is fitted so the whole thing shows, lying and standing, with its hole: on a phone too.
  const [px, py] = game.pivot || [50, 80], L = game.length || 40, from = Number.isFinite(game.from) ? game.from : -78, sink = Number(game.sink) > 0 ? Number(game.sink) : 6, reach = L * 0.625 + 4;   // its length across, in percent of the picture's width (1280 by 800)
  const H = Array.isArray(game.hole) ? game.hole : [px, py, px, py];   // its hole: all of it stays on screen, so it can be seen to go in
  const box = [Math.max(0, Math.min(H[0] - 2, from < 0 ? px - reach : px - 9)), Math.max(0, py - L - 9), Math.min(100, Math.max(H[2] + 2, from < 0 ? px + 9 : px + reach)), Math.min(100, Math.max(H[3] + 3, py + sink + 6))];
  const HINT = game.hint || 'Take hold of it and swing it up to the line.';
  const INTRO = game.intro || 'It is down. Swing it up and stand it in its hole.';   // said first, while the hand shows the swing
  const f = sceneFrame({ host, cls: 'lift', label: game.title || 'Lift', artUrl: artUrl(game.art), pos: posOf(game.art) || '50% 50%', box, audio, reduced, hint: INTRO });
  // Where it has to go: its own outline, standing in its hole, and the arc its end travels to get there.
  const target = el('div', 'lift-target'); target.setAttribute('aria-hidden', 'true'); const tlabel = el('span', 'lift-target-label', game.target || 'Stand it here'); target.append(tlabel);
  const NS = 'http://www.w3.org/2000/svg'; const arcs = document.createElementNS(NS, 'svg'); arcs.setAttribute('class', 'lift-arc'); arcs.setAttribute('aria-hidden', 'true'); const arc = document.createElementNS(NS, 'path'), arcDone = document.createElementNS(NS, 'path'); arcDone.setAttribute('class', 'done'); arcs.append(arc, arcDone);
  // rim: the near edge of the hole, in percent of the picture's height. Anything of the thing below it is hidden, so it goes into the hole, not over it.
  const clip = el('div', 'lift-clip'); const thing = el('div', 'lift-thing sunk'); clip.append(thing);
  f.over.before(target, arcs, clip);
  let aspect = 0.2, drawn = false;   // the thing's width over its height, from its own picture; drawn: it is on screen (the clock waits for it)
  loadImage(artUrl(game.thing)).then((img) => {
    if (img) {
      // The thing is drawn true to its own picture: cut out of its paper, stood up if it was painted lying down
      // ("turn"), and as wide for its height as it is there (unless the story says otherwise with "aspect").
      const b = game.thingBox || [0, 0, 100, 100]; let cut = cutOut(img, { box: b, keep: paperGone() });
      if (game.turn === 90 || game.turn === -90) cut = quarterTurn(cut, game.turn);
      const url = `url("${cut.toDataURL()}")`;
      thing.style.backgroundImage = url; target.style.setProperty('--img', url);
      aspect = Number(game.aspect) > 0 ? Number(game.aspect) : cut.width / cut.height;
    }
    place(); requestAnimationFrame(() => { drawn = true; });
  });
  let lift = 0, want = 0, done = false, press = null, keyDown = false, seated = 0, falling = false, freed = false, said = '';
  const hOf = () => (L / 100) * f.nat()[1] * f.geo().s;
  const R = 0.55;   // how far along it the hand takes hold (and where the ring rides)
  const polar = (deg, r) => { const a = deg * Math.PI / 180, [x, y] = f.at(px, py); return [x + Math.sin(a) * r, y - Math.cos(a) * r]; };
  const tip = () => polar(from * (1 - lift), hOf() * R);
  const place = () => {
    const [x, y] = f.at(px, py), g = f.geo(), h = hOf(), w = h * aspect;
    const rimY = Number.isFinite(game.rim) ? f.at(0, game.rim)[1] : g.h + 400;
    Object.assign(clip.style, { left: '0px', top: '0px', width: `${g.w}px`, height: `${Math.max(0, rimY)}px` });
    for (const e of [thing, target]) Object.assign(e.style, { left: `${x}px`, top: `${y - h}px`, height: `${h}px`, width: `${w}px`, marginLeft: `${-w / 2}px` });
    arcs.setAttribute('viewBox', `0 0 ${Math.max(1, g.w).toFixed(0)} ${Math.max(1, g.h).toFixed(0)}`);
    const r = h * R, [ax, ay] = polar(from, r), [bx, by] = polar(0, r);
    arc.setAttribute('d', `M${ax.toFixed(1)},${ay.toFixed(1)} A${r.toFixed(1)},${r.toFixed(1)} 0 0 ${from > 0 ? 0 : 1} ${bx.toFixed(1)},${by.toFixed(1)}`);
    show();
  };
  f.onLayout.add(place);
  const ring = el('span', 'sg-ring lift-ring'); ring.setAttribute('aria-hidden', 'true'); f.over.append(ring);
  const say = (k, text) => { if (said !== k) { said = k; f.ask.textContent = text; } };
  function show() {
    const h = hOf(), drop = seated ? (sink / 100) * f.nat()[1] * f.geo().s * seated : 0;
    thing.style.transform = `translateY(${drop.toFixed(1)}px) rotate(${(from * (1 - lift)).toFixed(2)}deg)`;
    const [x, y] = tip(); Object.assign(ring.style, { left: `${x}px`, top: `${y}px`, width: '60px', height: '60px' });
    const r = h * R, [ax, ay] = polar(from, r);
    arcDone.setAttribute('d', lift > 0.005 ? `M${ax.toFixed(1)},${ay.toFixed(1)} A${r.toFixed(1)},${r.toFixed(1)} 0 0 ${from > 0 ? 0 : 1} ${x.toFixed(1)},${y.toFixed(1)}` : '');
    thing.classList.toggle('sunk', lift < 0.06 && !seated); f.root.classList.toggle('lined', lift >= LIFT.seat || !!seated);
  }
  const voice = audio ? audio.voice('strain') : { set() {}, end() {} };
  const finish = (input, after) => { if (done) return; done = true; voice.end(); clock.stop(); f.close(after, () => { cancelAnimationFrame(raf); onDone(input); }); };
  // It is up to the line: it stands, drops into its hole, and the words say so.
  const seat = () => {
    if (seated || falling) return; seated = 0.001; press = null; keyDown = false; ring.hidden = true; f.root.classList.add('seating'); voice.end();
    say('in', 'It stands. It drops into its hole.'); buzz([20, 40, 60]);
    finish({ kind: 'lift', up: true }, 1500);
  };
  const fall = () => { if (seated || falling) return; falling = true; ring.hidden = true; f.root.classList.add('fell'); say('fell', 'Out of time. It slips back into the mud.'); f.felt('miss'); finish({ kind: 'timeout' }, 1500); };
  let last = 0, raf = 0, timeUp = false, thud = false;
  const loop = (now) => {
    if (f.isOver() && !f.root.isConnected) return;
    const dt = last && !clocksPaused() ? Math.min(60, now - last) / 1000 : 0; last = now;
    if (seated) {   // the last of the turn to upright, then the drop: played out, not a jump
      lift = Math.min(1, lift + dt * 1.2);
      if (lift >= 1) { seated = Math.min(1, seated + dt / (reduced ? 0.01 : 0.28)); if (seated >= 1 && !thud) { thud = true; if (audio) audio.play('thud'); f.felt('thud'); f.root.classList.add('home'); say('home', 'It is in. It stands.'); } }
    } else if (falling) { lift = Math.max(0, lift - dt * 1.6); }
    else {
      let v = 0;
      if (keyDown) v = LIFT.key;
      else if (press) v = clamp((want - lift) * LIFT.ease, -LIFT.rate * 1.5, LIFT.rate);
      else v = -LIFT.fall * (relaxed ? 0.5 : 1);
      lift = clamp(lift + v * dt, 0, 1);
      voice.set(clamp(Math.max(0, v) / LIFT.rate + (keyDown ? 0.5 : 0), 0, 1));
      if (!freed && lift > 0.06) { freed = true; if (audio) audio.play('squelch'); buzz(15); }
      if (lift >= LIFT.seat && (press || keyDown)) seat();
      else if (timeUp && !press && !keyDown) fall();
      else if (press || keyDown) { if (lift < 0.06) say('heave', 'Heave. It is coming out of the mud.'); else if (lift < 0.6) say('up', 'It is coming up. Keep going to the line.'); else say('near', 'Nearly there. Up to the line.'); }
      else if (lift > 0.02) say('sink', 'It is sinking back. Take hold again.');
      else if (!showing.done) say('intro', INTRO);
      else say('hint', HINT);
    }
    show();
    raf = requestAnimationFrame(loop);
  };
  // Where the hand wants it. On the thing itself the hand swings it: the angle of the finger about its foot, kept
  // from where it took hold, so nothing jumps. Anywhere else, a drag up raises it (half the picture's height is all of it).
  const angleOf = (x, y) => { const [cx, cy] = f.at(px, py); return Math.atan2(x - cx, cy - y) * 180 / Math.PI; };
  f.view.addEventListener('pointerdown', (ev) => {
    if (done || seated || falling) return; ev.preventDefault();
    const [x, y] = f.where(ev), [cx, cy] = f.at(px, py), a = from * (1 - lift), rad = a * Math.PI / 180, h = hOf();
    const along = (x - cx) * Math.sin(rad) - (y - cy) * Math.cos(rad), off = Math.abs((x - cx) * Math.cos(rad) + (y - cy) * Math.sin(rad));   // along it from its foot, and how far to the side of it
    const onIt = along > h * 0.18 && along < h * 1.12 && off < Math.max(LIFT.near, h * aspect * 0.75);
    press = { id: ev.pointerId, x, y, t: performance.now(), moved: 0, onIt, lift0: lift, a0: a - angleOf(x, y) }; want = lift;
    f.root.classList.add('holding'); buzz(12);
    try { f.view.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  f.view.addEventListener('pointermove', (ev) => {
    if (!press || press.id !== ev.pointerId) return;
    const [x, y] = f.where(ev); press.moved = Math.max(press.moved, Math.hypot(x - press.x, y - press.y));
    if (press.onIt) { const [cx, cy] = f.at(px, py); if (Math.hypot(x - cx, y - cy) > 24) want = clamp(1 - (angleOf(x, y) + press.a0) / from, 0, 1); }
    else want = clamp(press.lift0 + (press.y - y) / (f.geo().h * LIFT.travel), 0, 1);
  });
  const up = (ev) => { if (!press || press.id !== ev.pointerId) return; const tap = press.moved < 8 && performance.now() - press.t < 300; press = null; f.root.classList.remove('holding'); if (tap && !seated && !falling) { lift = clamp(lift + LIFT.tap, 0, 1); if (audio) audio.play('miss'); } };
  f.view.addEventListener('pointerup', up); f.view.addEventListener('pointercancel', up);
  f.view.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  const KEYS = new Set([' ', 'ArrowUp', 'Enter', '1']);
  const kd = (ev) => { if (done || !KEYS.has(ev.key)) return; ev.preventDefault(); ev.stopPropagation(); keyDown = true; };
  const ku = (ev) => { if (KEYS.has(ev.key)) keyDown = false; };
  window.addEventListener('keydown', kd, true); window.addEventListener('keyup', ku, true);
  // The ghost hand: from where the ring is, along the arc, up to the line.
  f.ghost(() => { const r = hOf() * R, a = from * (1 - lift); return [0, 0.34, 0.67, 1].map((k) => polar(a * (1 - k), r)); });
  // First, once: the hand swings along the whole arc, from where it lies up to the line, under the opening line. The
  // clock does not start until that is over (or the reader has taken hold).
  const showing = f.demo(() => (drawn ? [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => polar(from * (1 - k), hOf() * R)) : null));
  const clock = f.clock((game.seconds || 10) * (relaxed ? 2 : 1) * 1000, { ready: () => drawn && showing.done, done: () => { timeUp = true; } });
  raf = requestAnimationFrame(loop);
  const cleanup = () => { window.removeEventListener('keydown', kd, true); window.removeEventListener('keyup', ku, true); };
  const destroy0 = f.destroy; f.destroy = () => { cleanup(); voice.end(); cancelAnimationFrame(raf); destroy0(); };
  return { el: f.root, state: () => ({ showing: !showing.done, shown: showing.began, says: f.ask.textContent, lift: Math.round(lift * 1000) / 1000, want: Math.round(want * 1000) / 1000, pressing: !!press, seated: seated > 0, home: seated >= 1, fell: falling, over: done, clock: f.timing() }), destroy() { done = true; clock.stop(); cancelAnimationFrame(raf); cleanup(); voice.end(); f.destroy(); } };
}

// ── Gather, on the picture: tap the animals themselves ──
// Each painted animal has a generous hit area over its body and a ring round it (no cut-outs): small and quiet
// while it stands, wide and bright, with a dark edge so it shows on any ground, when it is the one to tap. (A
// playtest, 2026-11-16: on the horses' field the thin amber rings at their hooves could not be seen on gold grass, so the
// clock looked half gone before a light showed.) The round does not start before a marker is lit: the first one
// lights as soon as the picture is in, and only then does the clock's lead begin (UX rule R13).
// To stay a game, they do not all stand ready: one at a time lifts its head (its ring lights) for a moment, with a
// short pause between, and only a tap then brings that one in (it dims, a lead rope shows, a soft hoof sound). A
// window missed costs time; late in the round two may light at once. All six takes a quick, sure hand. A tap on one that is not ready makes it
// shy: felt, never counted against. The picture is fitted so that every animal is on screen at phone width.
// window: how long one stays lit. A mouse has further to travel than a thumb, so with a fine pointer it stays lit
// longer (fine). (A playtest, 2026-11-16: all six came in, but barely.)
export const HERD = { window: 1300, fine: 1.3, pauseMin: 450, pauseMax: 900, ready: 2, both: 0.6 };
export function runHerd({ host, game, targets, artUrl: url, reduced, relaxed, audio, onDone }) {
  const xs = targets.flatMap((t) => [t[0], t[0] + t[2]]), ys = targets.flatMap((t) => [t[1], t[1] + t[3]]);
  const box = [Math.max(0, Math.min(...xs) - 4), Math.max(0, Math.min(...ys) - 10), Math.min(100, Math.max(...xs) + 4), Math.min(100, Math.max(...ys) + 8)];
  const n = targets.length, noun = game.noun || 'one';
  const f = sceneFrame({ host, cls: 'herd', label: game.title || 'Bring them in', artUrl: url, box, audio, reduced, hint: game.hint || `Tap each ${noun} when its ring lights.` });
  const count = el('p', 'gather-count herd-count'); count.setAttribute('aria-live', 'polite'); f.root.append(count);
  const marks = el('span', 'herd-marks'); const words = el('span', '', `0 of ${n} in`); count.append(marks, words);
  for (let i = 0; i < n; i++) marks.append(el('span', 'herd-mark'));
  const rope = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); rope.setAttribute('class', 'herd-ropes'); rope.setAttribute('aria-hidden', 'true'); f.over.append(rope);
  const total = (game.seconds || 12) * (relaxed ? 2 : 1) * 1000, win = HERD.window * (relaxed ? 1.6 : 1) * (window.matchMedia && window.matchMedia('(pointer: fine)').matches ? HERD.fine : 1);
  let got = 0, done = false, t = 0;
  const items = targets.map((tg, i) => {
    const b = el('button', 'herd-hit'); b.type = 'button'; b.setAttribute('aria-label', `${noun} ${i + 1}`);
    const dim = el('span', 'herd-dim'); b.append(dim); f.over.append(b);
    const ring = f.ring(tg[0] + tg[2] / 2, tg[1] + tg[3] / 2, { size: 60, cls: 'herd-ring' });   // round the animal itself
    const it = { i, tg, b, ring, in: false, readyUntil: 0, next: 0 };
    const place = () => { const [x0, y0] = f.at(tg[0], tg[1]), [x1, y1] = f.at(tg[0] + tg[2], tg[1] + tg[3]); const w = Math.max(48, (x1 - x0) * 1.25), h = Math.max(56, (y1 - y0) * 1.2); Object.assign(b.style, { left: `${(x0 + x1) / 2 - w / 2}px`, top: `${(y0 + y1) / 2 - h / 2}px`, width: `${w}px`, height: `${h}px` }); ring.size = Math.round(clamp(Math.max(x1 - x0, y1 - y0) * 1.05, 58, 120)); ring.place(); };
    f.onLayout.add(place); place();
    b.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.detail === 0) tap(it, true); });   // the keyboard: Enter on one brings it in when it is ready
    return it;
  });
  const ready = (it) => !it.in && (it === opener || t < it.readyUntil);
  let opener = null;   // the first one lit: it lights before the clock moves and stays lit through the lead, so the round opens on a target that is there
  // A finger lands on the picture: the animals whose area it is in, a ready one first (areas may overlap where the
  // animals stand close), else the nearest of them shies. Nothing under it: nothing happens.
  f.view.addEventListener('pointerdown', (ev) => {
    ev.preventDefault(); const x = ev.clientX, y = ev.clientY;
    const hits = items.filter((it) => { const q = it.b.getBoundingClientRect(); return !it.in && x >= q.left && x <= q.right && y >= q.top && y <= q.bottom; });
    if (!hits.length) return;
    const d = (it) => { const q = it.b.getBoundingClientRect(); return Math.hypot(q.left + q.width / 2 - x, q.top + q.height / 2 - y); };
    const pick = hits.filter(ready).sort((a, b) => d(a) - d(b))[0] || hits.sort((a, b) => d(a) - d(b))[0];
    tap(pick);
  });
  function tap(it, key = false) {
    if (done || it.in || !clock.shown()) return;
    if (!ready(it) && !key) { it.b.classList.remove('shy'); void it.b.offsetWidth; it.b.classList.add('shy'); f.felt('miss'); return; }
    if (!ready(it)) return;
    it.in = true; got++; it.b.classList.add('in'); it.ring.el.classList.add('in'); it.b.disabled = true; it.b.setAttribute('aria-label', `${noun} ${it.i + 1}, in`);
    const [x, y] = f.at(it.tg[0] + it.tg[2] * 0.5, it.tg[1] + it.tg[3] * 0.22), [, yb] = f.at(0, it.tg[1] + it.tg[3]);   // from the head down past the hooves: a lead rope
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', `M${x.toFixed(1)},${y.toFixed(1)} Q${(x - 18).toFixed(1)},${((y + yb) / 2).toFixed(1)} ${(x - 8).toFixed(1)},${(yb + 14).toFixed(1)}`); rope.append(path);
    marks.children[got - 1].classList.add('on'); words.textContent = `${got} of ${n} in`;
    if (audio) audio.play('hoof'); buzz(18);
    it.readyUntil = 0; if (opener === it) opener = null; nextAt = Math.min(nextAt, t + HERD.pauseMin);
    if (got >= n) end();
  }
  const end = () => { if (done) return; done = true; clock.stop(); cancelAnimationFrame(raf); f.root.classList.add('done'); items.forEach((it) => { it.b.disabled = true; }); if (audio && got > 0) audio.play('flurry', { gain: got === n ? 1 : 0.6 }); f.ask.textContent = got === n ? `All ${n} in.` : `${got} of ${n} in.`; f.close(1000, () => onDone({ kind: 'gather', got })); };
  // Who lifts a head next: one at a time, a pause between; after HERD.both of the time, up to HERD.ready at once.
  let lastPick = -1, raf = 0, last = 0, nextAt = 0, lit = false, opened = false;
  const loop = (now) => {
    if (done) return;
    const dt = last && !clocksPaused() ? Math.min(100, now - last) : 0; last = now;
    // Before anything counts: the picture is in, so one lifts its head. The clock's lead starts from this light.
    if (!lit && f.pictureIn() && f.geo().w > 0) { lit = true; opener = items[Math.floor(Math.random() * items.length)]; lastPick = opener.i; }
    if (clock.started()) { if (opener && !opened) { opened = true; opener.readyUntil = t + win; opener = null; nextAt = t + win + HERD.pauseMin + Math.random() * (HERD.pauseMax - HERD.pauseMin); } t += dt; }
    const live = items.filter((it) => ready(it)).length, want = t < total * HERD.both ? 1 : HERD.ready;
    if (clock.started() && live < want && t >= nextAt) {
      const free = items.filter((it) => !it.in && !ready(it) && it.i !== lastPick);
      const pool = free.length ? free : items.filter((it) => !it.in && !ready(it));
      if (pool.length) { const it = pool[Math.floor(Math.random() * pool.length)]; it.readyUntil = t + win; lastPick = it.i; nextAt = t + win * (want > 1 ? 0.5 : 1) + HERD.pauseMin + Math.random() * (HERD.pauseMax - HERD.pauseMin); }
    }
    for (const it of items) { const r = ready(it); it.b.classList.toggle('ready', r); it.ring.el.classList.toggle('ready', r); }
    raf = requestAnimationFrame(loop);
  };
  f.ghost(() => { const it = items.find((x) => ready(x)) || items.find((x) => !x.in); if (!it) return null; const [x, y] = f.at(it.tg[0] + it.tg[2] / 2, it.tg[1] + it.tg[3] / 2); return [[x, y]]; });
  const clock = f.clock(total, { ready: () => lit, done: end });   // no clock before a marker is lit
  raf = requestAnimationFrame(loop);
  return { el: f.root, state: () => ({ got, of: n, ready: items.filter((it) => ready(it)).map((it) => it.i), over: done, started: clock.started(), clock: f.timing() }), destroy() { done = true; clock.stop(); cancelAnimationFrame(raf); f.destroy(); } };
}
