// Weather and light over the picture (UX rule A9): "sky:<name>" on a screen (engine/core/sky.js has the states).
// Five quiet layers inside the stage, over the picture and under the shade, none of which takes a tap:
//   a tint (the dark coming on), rain on a canvas, a soft flash for lightning, a warm glow that breathes (a lantern),
//   and warm light with drifting mist (the morning).
// Everything eases from one state to the next over a couple of seconds, so a change of weather is never a cut.
//
// Lightning is light first and sound after: a soft flash, then far thunder a moment later (onThunder), the further
// off the later and lower. One flash at a time, seconds apart: never a strobe. With motion reduced there is no flash,
// no rain and nothing drifts; the tint, the glow and the morning light still say what hour it is. A hidden tab does
// nothing.
import { SKY, skyOf } from '../core/sky.js';

export function createSky({ stage, before = null, reduced = false, onThunder = () => {} }) {
  const el = (tag, cls) => { const e = document.createElement(tag); e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; };
  const root = el('div', 'sky'); const tint = el('div', 'sky-tint'), dawn = el('div', 'sky-dawn'), mist = el('div', 'sky-mist'), glow = el('div', 'sky-glow'), rain = el('canvas', 'sky-rain'), flash = el('div', 'sky-flash');
  mist.append(el('i', 'a'), el('i', 'b'));
  root.append(tint, dawn, mist, glow, rain, flash);
  if (before && before.parentNode === stage) stage.insertBefore(root, before); else stage.append(root);
  let name = 'off', cur = SKY.off, raf = 0, last = 0, fall = 0, lean = 0, drops = [], boltTimer = 0, growTimer = 0, flashes = 0, W = 0, H = 0;
  const g = rain.getContext('2d');
  function size() { const r = root.getBoundingClientRect(); W = Math.max(1, Math.round(r.width)); H = Math.max(1, Math.round(r.height)); rain.width = W; rain.height = H; }
  // Rain: thin streaks that fall and lean with the wind. How many, how long and how bright all follow how hard it falls.
  function frame(ts) {
    raf = 0; const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    // It comes on slowly and stops quickly (a door shut on it).
    const want = reduced ? 0 : (cur.rain || 0); fall += (want - fall) * Math.min(1, dt * (want < fall ? 2.6 : 0.8)); lean += ((cur.slant || 0) - lean) * Math.min(1, dt * 0.8);
    if (!g) return;
    g.clearRect(0, 0, W, H);
    if (fall < 0.01 && want === 0) { drops = []; return; }   // it has stopped: nothing to draw, and no more frames
    const n = Math.round(Math.min(260, (W * H) / 5200) * fall);
    while (drops.length < n) drops.push([Math.random() * 1.3 - 0.15, Math.random(), 0.55 + Math.random() * 0.9]);
    if (drops.length > n) drops.length = n;
    g.strokeStyle = `rgba(206,220,240,${(0.16 + fall * 0.2).toFixed(3)})`; g.lineWidth = 1.1; g.beginPath();
    const len = 12 + fall * 16, dx = lean * 0.55;
    for (const d of drops) {
      d[1] += dt * (1.5 + fall * 1.3) * d[2]; d[0] -= dt * dx * (0.9 + fall) * d[2];
      if (d[1] > 1.05) { d[1] = -0.05; d[0] = Math.random() * 1.3 - 0.15; }
      const x = d[0] * W, y = d[1] * H; g.moveTo(x, y); g.lineTo(x + len * dx * d[2], y - len * d[2]);
    }
    g.stroke();
    if (!document.hidden) raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf && !reduced && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  // Lightning: one soft flash (two beats of the same flash, as lightning has), then thunder after it.
  function bolt() {
    const far = !!cur.far; flashes++;
    if (!reduced && !document.hidden) { flash.style.setProperty('--f', far ? '0.16' : '0.42'); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); }
    if (!document.hidden) onThunder(far ? 2200 + Math.random() * 2200 : 600 + Math.random() * 1600, far ? 0.3 : 0.55 + Math.random() * 0.2);
  }
  function arm(first) {
    clearTimeout(boltTimer); boltTimer = 0; if (!cur.bolts) return;
    const [a, b] = cur.bolts; const wait = first ? Math.max(2.5, a * 0.45) + Math.random() * 3 : a + Math.random() * Math.max(0, b - a);
    boltTimer = setTimeout(() => { bolt(); arm(false); }, wait * 1000);
  }
  // quiet: a screen come back to (a reload, a step back): the state is put up as it stands, with nothing played in.
  function set(n, { quiet = false } = {}) {
    const next = SKY[n] ? n : 'off'; if (next === name && !quiet) return;
    name = next; cur = skyOf(name); root.dataset.sky = name; root.classList.toggle('still', !!reduced);
    const t = cur.tint || [0, 0, 0, 0];
    tint.style.backgroundColor = `rgb(${t[0]},${t[1]},${t[2]})`; tint.style.opacity = String(t[3]);
    const gl = cur.glow; glow.classList.toggle('on', !!gl); if (gl) { glow.style.setProperty('--gx', `${gl[0]}%`); glow.style.setProperty('--gy', `${gl[1]}%`); glow.style.setProperty('--ga', String(gl[2])); }
    // Morning light: it comes up over `grow` seconds from a third of its strength (at once when the screen is come back to).
    clearTimeout(growTimer); const full = cur.dawn || 0, slow = !quiet && !reduced && cur.grow > 0;
    dawn.style.transitionDuration = slow ? '2.2s' : quiet || reduced ? '0s' : '2.6s'; dawn.style.opacity = String(slow ? full * 0.35 : full);
    if (slow) growTimer = setTimeout(() => { dawn.style.transitionDuration = `${cur.grow}s`; dawn.style.opacity = String(full); }, 2300);
    mist.style.opacity = String(cur.mist || 0);
    if (quiet) { fall = reduced ? 0 : (cur.rain || 0); lean = cur.slant || 0; }
    size(); run(); arm(true);
  }
  window.addEventListener('resize', () => { size(); run(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
  size();
  return {
    set, name: () => name,
    // For the checks, and nothing else: what is up now, and a flash on demand.
    state: () => ({ name, rain: Math.round(fall * 100) / 100, wants: cur.rain || 0, drops: drops.length, bolts: !!cur.bolts, armed: !!boltTimer, flashes, glow: glow.classList.contains('on'), dawn: Number(dawn.style.opacity) || 0, mist: Number(mist.style.opacity) || 0, tint: Number(tint.style.opacity) || 0, still: !!reduced, raining: !!raf }),
    flashNow: () => { if (cur.bolts) bolt(); return !!cur.bolts; },
  };
}
