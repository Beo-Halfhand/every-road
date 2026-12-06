import { clocksPaused } from './pause.js';
// The small games that draw their own things (the rules for each are in engine/minigames/): the die, the three
// stones, the line to trace and the things to gather. What a gesture means is decided by the engine; this file only
// draws and listens. Every one keeps the same promises (UX rules M4, R9): once the reader has started, it finishes;
// nothing here can be reset by a tap on the words; and none of them runs a clock while there are words to read.
import { sceneFrame } from './scene-games.js';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ── The die ──
// Two real dice, and a tile for any other count.
// A twelve-sided die (a d12; a playtest, 2026-11-17: "a proper game die … that belongs on a tabletop"): drawn face on,
// the face that counts toward the reader with its five neighbours round it, numbers carved and inked, opposite faces
// adding to thirteen as on a real one. It is what a story with "faces": 12 shows (engine/minigames/dice.js), and a die
// with twelve sides. A six-sided die is a cube with six pipped faces. Looks only: what is thrown is decided by the
// run's own random stream before any of this is drawn, and nothing here can change it.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// where each face sits on the cube, and the turn of the cube that brings it to the front: [rotateX, rotateY] in degrees
const SIT = { 1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 3: 'rotateY(90deg)', 4: 'rotateY(-90deg)', 2: 'rotateX(90deg)', 5: 'rotateX(-90deg)' };
const TURN = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
const TILT = 'rotateX(-17deg) rotateY(21deg)';
const turnOf = (face, spinX = 0, spinY = 0) => { const [x, y] = TURN[face] || TURN[1]; return `${TILT} rotateX(${x + spinX}deg) rotateY(${y + spinY}deg)`; };
// The d12: for each face, its five neighbours in turn round it (worked out from a real dodecahedron, opposite faces
// adding to 13). Face on, the outline is a decagon; the front face is a pentagon 1/φ of its size.
export const D12_NEAR = { 1: [6, 8, 2, 3, 9], 2: [7, 3, 1, 8, 4], 3: [5, 9, 1, 2, 7], 4: [12, 7, 2, 8, 10], 5: [11, 9, 3, 7, 12], 6: [10, 8, 1, 9, 11], 7: [5, 3, 2, 4, 12], 8: [4, 2, 1, 6, 10], 9: [11, 6, 1, 3, 5], 10: [11, 12, 4, 8, 6], 11: [6, 9, 5, 12, 10], 12: [5, 7, 4, 10, 11] };
const SVG = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => { const e = document.createElementNS(SVG, tag); if (tag === 'text') { e.setAttribute('text-anchor', 'middle'); e.setAttribute('dominant-baseline', 'central'); } for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
const at = (rad, deg) => [Math.round(rad * Math.cos((deg * Math.PI) / 180) * 100) / 100, Math.round(rad * Math.sin((deg * Math.PI) / 180) * 100) / 100];
const D12_R = 47, D12_r = 47 / ((1 + Math.sqrt(5)) / 2);
const mark = (n) => (n === 6 || n === 9 ? `${n}.` : String(n));   // a 6 and a 9 carry a dot, as on a real die
function d12Body() {
  const svg = sv('svg', { viewBox: '-50 -50 100 100', class: 'd12', 'aria-hidden': 'true' });
  const body = sv('g', { class: 'd12-body' });
  const P = [0, 1, 2, 3, 4].map((i) => at(D12_r, -90 + 72 * i)), D = [...Array(10)].map((_, k) => at(D12_R, -90 + 36 * k));
  const pts = (a) => a.map((p) => p.join(',')).join(' ');
  const sides = [];
  for (let i = 0; i < 5; i++) {
    const dir = -54 + 72 * i, lit = Math.cos(((dir + 125) * Math.PI) / 180);   // the light comes from the upper left
    const face = pts([P[i], D[2 * i], D[(2 * i + 1) % 10], D[(2 * i + 2) % 10], P[(i + 1) % 5]]);
    body.append(sv('polygon', { points: face, class: 'd12-side' }));
    body.append(sv('polygon', { points: face, class: 'd12-shade', fill: lit >= 0 ? '#fff' : '#000', 'fill-opacity': String(Math.round((lit >= 0 ? 0.14 * lit : 0.42 * -lit) * 100) / 100) }));
    const [x, y] = at(37, dir), t = sv('text', { class: 'd12-near', transform: `translate(${x} ${y}) rotate(${dir + 90}) scale(1 .62)` });
    body.append(t); sides.push(t);
  }
  body.append(sv('polygon', { points: pts(P), class: 'd12-front' }));
  body.append(sv('polygon', { points: pts(P), class: 'd12-sheen' }));
  const front = sv('text', { class: 'd12-num', y: '2' }), carve = sv('text', { class: 'd12-carve', y: '1.2', x: '-.8' });
  body.append(carve, front); svg.append(body);
  return { svg, body, front, carve, sides };
}
function setD12(cube, n) {
  const d = cube._d12; if (!d) return;
  d.front.textContent = mark(n); d.carve.textContent = mark(n);
  (D12_NEAR[n] || D12_NEAR[1]).forEach((m, i) => { d.sides[i].textContent = mark(m); });
}
export function showFace(cube, face, sides) {
  cube.dataset.face = String(face || '');
  if (sides === 12) {
    cube.classList.remove('num', 'real'); cube.classList.add('d12die');
    if (!cube._d12) { cube.textContent = ''; cube._d12 = d12Body(); cube.append(cube._d12.svg); }
    setD12(cube, face || 7);
  } else if (sides === 6 && PIPS[face]) {
    cube.classList.remove('num'); cube.classList.add('real');
    let body = cube.querySelector('.die-3d');
    if (!body) {
      cube.textContent = ''; body = el('span', 'die-3d');
      for (let n = 1; n <= 6; n++) { const f = el('span', `die-face f${n}`); f.style.transform = `${SIT[n]} translateZ(calc(var(--die) / 2))`; for (let i = 0; i < 9; i++) f.append(el('span', PIPS[n].includes(i) ? 'pip on' : 'pip')); body.append(f); }
      cube.append(body);
    }
    body.style.transform = turnOf(face);
  } else { cube.classList.remove('real'); cube.classList.add('num'); cube.textContent = face ? String(face) : '?'; }
}
// The die as a button in the choice box. sides: the roll; faces: the die the reader sees, if it has more (a d12 for a
// roll of six). live: it can be thrown (onThrow is called once, with the way it was flicked).
export function drawDie(host, { sides = 6, faces = 0, label = '', fine = false, live = false, onThrow = null } = {}) {
  host.classList.add('single', 'dice');
  const shows = faces || sides;
  const b = el('button', 'choice die'); b.type = 'button'; b.dataset.id = 'roll';
  const cube = el('span', 'die-cube'); cube.setAttribute('aria-hidden', 'true'); showFace(cube, shows === 6 ? 5 : shows === 12 ? 7 : 0, shows);
  const words = el('span', 'die-words'); const name = el('span', 'die-label', label || 'Throw'); const hint = el('small', '', fine ? 'click to throw · or press 1' : 'flick it · or tap');
  words.append(name, hint); b.append(cube, words);
  b.setAttribute('aria-label', `${label || 'Throw'}: a die with ${shows} sides`);
  host.append(b);
  const die = { b, cube, name, hint, sides, faces: shows };
  if (!live) return die;
  let thrown = false, from = null;
  const go = (dx, dy) => { if (thrown || !onThrow) return; if (onThrow({ dx, dy }) !== false) thrown = true; };
  b.addEventListener('pointerdown', (ev) => { from = { x: ev.clientX, y: ev.clientY }; });
  b.addEventListener('pointerup', (ev) => { if (!from) return; const dx = ev.clientX - from.x, dy = ev.clientY - from.y; from = null; if (Math.hypot(dx, dy) > 14) go(dx, dy); });   // a flick
  b.addEventListener('click', (ev) => { ev.stopPropagation(); go(0, -1); });                                                                                    // a tap, Enter, or 1
  b.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });   // a flick is not a scroll
  return die;
}
// The throw, played out: the die tumbles, lands on the face that was rolled, says what it is in plain words ("Rolled
// 9"), and only then calls done. It cannot be stopped or thrown again once it has left the hand. face and total are
// the roll (what the story's bands read); shown is the face the reader sees, when the die has more faces than that.
export const TUMBLE_MS = 1000;
export function tumble(die, { face, total = face, shown = 0, reduced, flick = null }, done) {
  const { b, cube, name, hint } = die, shows = die.faces || die.sides || 6, up = shown || face;
  b.classList.add('thrown'); b.disabled = true;
  if (flick && !reduced) { const n = Math.hypot(flick.dx, flick.dy) || 1; cube.style.setProperty('--fx', `${Math.round((flick.dx / n) * 10)}px`); cube.style.setProperty('--fy', `${Math.round((flick.dy / n) * 10)}px`); }
  const land = () => {
    showFace(cube, up, shows); b.classList.remove('thrown'); b.classList.add('landed');
    const plus = !shown && total !== face ? total - face : 0;
    name.textContent = plus ? `Rolled ${face}, plus ${plus}: ${total}` : `Rolled ${up}`;
    hint.textContent = `out of ${shows}`;
    b.setAttribute('aria-label', plus ? `Rolled ${face} out of ${shows}, plus ${plus}: ${total}` : `Rolled ${up} out of ${shows}`);
    setTimeout(done, reduced ? 900 : 1100);
  };
  if (reduced) { land(); return; }
  const way = flick && flick.dx < 0 ? -1 : 1;
  if (shows === 12 && cube._d12) {
    // A tabletop throw: it leaves the hand, spins twice the way it was flicked while it rolls over face after face
    // (each one a real neighbour of the last, slowing as it goes), comes down, bounces once and settles upright on the
    // face that was rolled. One second. (That face was decided before it left the hand.)
    const svg = cube._d12.svg; let ended = false, cur = Number(cube.dataset.face) || 7;
    const end = () => { if (ended) return; ended = true; svg.style.transition = 'none'; svg.style.transform = ''; cube.classList.remove('hop', 'rolling'); land(); };
    svg.style.transition = 'none'; svg.style.transform = 'rotate(0deg)'; void svg.getBoundingClientRect();
    svg.style.transition = `transform ${TUMBLE_MS}ms cubic-bezier(.18,.7,.28,1.05)`; svg.style.transform = `rotate(${way * 720}deg)`;
    cube.dataset.face = ''; cube.classList.add('hop', 'rolling');
    const steps = [60, 130, 210, 300, 400, 510, 640]; let k = 0;
    const roll = () => { if (ended) return; const near = D12_NEAR[cur] || D12_NEAR[1]; cur = k === steps.length - 1 ? up : near[(k * 2 + up) % 5] === up ? near[(k * 2 + up + 1) % 5] : near[(k * 2 + up) % 5]; setD12(cube, cur); k++; if (k < steps.length) setTimeout(roll, steps[k] - steps[k - 1]); };
    setTimeout(roll, steps[0]);
    setTimeout(end, TUMBLE_MS + 40);
    return;
  }
  const body = shows === 6 ? cube.querySelector('.die-3d') : null;
  if (body) {
    // A proper tumble: it leaves the hand, turns over twice end over end and once about, the way it was flicked,
    // comes down, bounces, and settles on its face. One second. (The face was decided before it left the hand.)
    let ended = false;
    const end = () => { if (ended) return; ended = true; body.style.transition = ''; cube.classList.remove('hop'); land(); };
    body.style.transition = 'none'; body.style.transform = turnOf(Number(cube.dataset.face) || 5); void body.offsetWidth;
    body.style.transition = `transform ${TUMBLE_MS}ms cubic-bezier(.16,.72,.3,1.04)`; body.style.transform = turnOf(up, -720, way * 360);
    cube.dataset.face = ''; cube.classList.add('hop');
    setTimeout(end, TUMBLE_MS + 40);
    return;
  }
  let n = 0; const t = setInterval(() => { n++; showFace(cube, 1 + ((up + n * 2) % shows), shows); if (n >= 9) { clearInterval(t); land(); } }, 90);
}

// ── Three stones ──
// Three buttons, face down, left to right; one glints. faces: what is under each (shown only after the pick).
export function drawStones(host, choices, { glint = '', noun = 'stone', live = false, onPick = null } = {}) {
  host.classList.add('runes');
  const stones = choices.map((c, i) => {
    const b = el('button', `choice stone${glint === c.id ? ' glint' : ''}`); b.type = 'button'; b.dataset.id = c.id;
    const back = el('span', 'stone-back'); back.setAttribute('aria-hidden', 'true'); back.append(el('span', 'stone-mark', glint === c.id ? '✦' : ''));
    const face = el('span', 'stone-face'); const name = el('span', 'stone-name', c.text);
    const k = el('kbd', '', String(i + 1));
    b.append(back, face, name, k);
    b.setAttribute('aria-label', `${c.text}${glint === c.id ? `. This ${noun} glints` : ''}`);
    if (live) b.addEventListener('click', (ev) => { ev.stopPropagation(); if (onPick) onPick(c.id); });
    host.append(b);
    return { id: c.id, b, face, text: c.text };
  });
  return stones;
}
// The turn: the one taken first, then the two passed up, then done.
export function turnStones(stones, picked, faces, { reduced }, done) {
  const turn = (s, cls) => { s.face.textContent = (faces && faces[s.id]) || ''; s.b.classList.add('turned', cls); s.b.disabled = true; s.b.setAttribute('aria-label', `${s.text}: ${(faces && faces[s.id]) || ''}${cls === 'chosen' ? ' (the one you took)' : ''}`); };
  const mine = stones.find((s) => s.id === picked), rest = stones.filter((s) => s.id !== picked);
  if (mine) turn(mine, 'chosen'); else rest.forEach((s) => { s.b.disabled = true; });
  const others = () => { rest.forEach((s) => turn(s, 'passed')); setTimeout(done, reduced ? 1300 : 1600); };
  if (reduced) others(); else setTimeout(others, 520);
}

// ── A full-screen game's frame ──
function frame(host, cls, label, artUrl, hintText) {
  const root = el('section', `fullgame ${cls}`); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', label);
  const art = el('div', 'fullgame-art'); if (artUrl) art.style.backgroundImage = `url("${artUrl}")`;
  const hint = el('p', 'fullgame-hint', hintText); hint.setAttribute('aria-live', 'polite');
  root.append(art, hint);
  root.addEventListener('click', (ev) => ev.stopPropagation());
  host.append(root);
  return { root, hint };
}

// ── Trace ──
// One line for each route. The finger takes a line up at its head (its start, or wherever it was left) and drags
// along it; the head follows as long as the finger stays near the line and does not jump ahead. Lifting keeps what is
// done. The first line finished is the one taken. Keyboard: Tab to a line's end and press Enter; the line draws itself.
// On a picture (a playtest, 2026-11-15: the wire at 2·2·3): when the chapter names "art", the lines are drawn on that
// picture, in percent of it, so they can wrap round the thing in it. A point [x, y, 1] goes behind the thing: the
// part of the line that leads to it fades. What is drawn stays on, and when a line is done the strand pulls tight.
// A line that goes on (2026-11-16): a route with "from": "<another route>" carries on from that route's end, so the
// two are one strand with a stop on it. Reaching the stop ends nothing: its label becomes a button ("Once round: stop
// here"), and the reader taps it to stop there, or keeps drawing to the end of the strand. (A playtester went for twice
// round at the wire and the game ended at once round: the two were separate lines, and the first one finished was
// taken. Nothing here is against the clock.)
export function runTrace({ host, game, choices, artUrl, reduced, onDone, picture = null, pos = '50% 50%', audio = null }) {
  const labelOf = (r) => r.label || (choices.find((c) => c.id === r.id) || {}).text || r.id;
  const onPic = !!picture;
  // On a picture, it is fitted so every line shows whole, on a phone too (the start of a line must never be cropped off).
  const all = onPic ? (game.routes || []).flatMap((r) => r.path) : [];
  const box = onPic && all.length ? [Math.max(0, Math.min(...all.map((q) => q[0])) - 7), Math.max(0, Math.min(...all.map((q) => q[1])) - 10), Math.min(100, Math.max(...all.map((q) => q[0])) + 7), Math.min(100, Math.max(...all.map((q) => q[1])) + 10)] : null;
  const fr = onPic ? sceneFrame({ host, cls: 'trace onpic', label: game.title || 'Trace a line', artUrl: picture, pos, box, audio, reduced, hint: game.hint || 'Drag along a line.' }) : null;
  const { root, hint } = onPic ? { root: fr.root, hint: fr.ask } : frame(host, 'trace', game.title || 'Trace a line', artUrl, game.hint || 'Drag along a line.');
  const pad = el('div', 'trace-pad');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('aria-hidden', 'true');
  if (!onPic) { svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); }
  pad.append(svg);
  if (onPic) fr.over.before(pad); else root.append(pad);
  const foot = el('p', 'fullgame-foot', 'Lift your finger when you like. The line keeps what you have drawn.');
  if (onPic) { fr.foot.hidden = false; fr.foot.textContent = foot.textContent; } else root.append(foot);
  let over = false, active = null, lastPt = null;
  const fine = !!(window.matchMedia && window.matchMedia('(pointer: fine)').matches);
  // Where a route point is: on the pad (0 to 100 across and down it), or on the picture (percent of the picture).
  const svgPt = (p) => (onPic ? fr.at(p[0], p[1]) : [p[0], p[1]]);
  // The strands: a route with no "from" starts one; each route that goes on from it adds its points and a stop.
  const list = game.routes || [];
  const routes = list.filter((r) => !r.from || !list.some((x) => x.id === r.from)).map((r0, i) => {
    const parts = [r0]; for (let guard = 0, next; guard < 6 && (next = list.find((x) => x.from === parts[parts.length - 1].id && !parts.includes(x))); guard++) parts.push(next);
    const path = []; const stops = [];   // stops: where each route ends on the strand (the index of its last point)
    for (const part of parts) { for (const q of part.path) { const lastQ = path[path.length - 1]; if (!lastQ || lastQ[0] !== q[0] || lastQ[1] !== q[1]) path.push(q); } stops.push({ r: part, idx: path.length - 1, at: 0, end: null, reached: false }); }
    const segs = [], dones = [];
    for (let k = 1; k < path.length; k++) {
      const behind = path[k][2] === 1 ? ' behind' : '';
      const base = document.createElementNS(NS, 'line'); base.setAttribute('class', `${onPic ? 'trace-seg' : 'trace-line'} trace-line-${i}${behind}`);
      const done = document.createElementNS(NS, 'line'); done.setAttribute('class', `${onPic ? 'trace-segdone' : 'trace-done'}${behind}`); done.style.display = 'none';
      svg.append(base); segs.push(base); dones.push(done);
    }
    for (const d of dones) svg.append(d);
    const head = el('span', 'trace-head'); head.setAttribute('aria-hidden', 'true'); pad.append(head);
    const rt = { r: r0, path, stops, segs, dones, head, prog: 0, px: [], cum: [], total: 0 };
    stops.forEach((st, k) => {
      const last = k === stops.length - 1;
      const end = el('button', `trace-end${last ? '' : ' stop'}`, labelOf(st.r)); end.type = 'button'; end.dataset.id = st.r.id; end.setAttribute('aria-label', `${labelOf(st.r)}: press Enter to draw this line`);
      if (st.r.side === 'below') end.classList.add('below');
      // The keyboard draws the line to here. A stop that has been reached is a button for a finger too: stop here.
      end.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.detail === 0) auto(rt, st); else if (!last && st.reached) finish(rt, st); });
      if (!last) end.addEventListener('pointerdown', (ev) => { if (st.reached) ev.stopPropagation(); });   // a tap on it is not a press on the line under it
      pad.append(end); st.end = end;
    });
    rt.end = stops[stops.length - 1].end;
    return rt;
  });
  const startRing = onPic && routes[0] ? fr.ring(routes[0].path[0][0], routes[0].path[0][1], { size: 44 }) : null;
  // Every route's points and lengths, in the page's pixels (they change with the screen).
  const measure = () => {
    const box = pad.getBoundingClientRect();
    if (onPic) svg.setAttribute('viewBox', `0 0 ${Math.max(1, box.width).toFixed(1)} ${Math.max(1, box.height).toFixed(1)}`);
    for (const rt of routes) {
      rt.px = rt.path.map((p) => { const [x, y] = svgPt(p); return onPic ? [box.left + x, box.top + y] : [box.left + (x / 100) * box.width, box.top + (y / 100) * box.height]; });
      rt.cum = [0]; for (let i = 1; i < rt.px.length; i++) rt.cum.push(rt.cum[i - 1] + Math.hypot(rt.px[i][0] - rt.px[i - 1][0], rt.px[i][1] - rt.px[i - 1][1]));
      const was = rt.total ? rt.prog / rt.total : 0; rt.total = rt.cum[rt.cum.length - 1]; rt.prog = was * rt.total;
      rt.path.forEach((p, k) => { if (!k) return; const a = svgPt(rt.path[k - 1]), b = svgPt(p); const ln = rt.segs[k - 1]; ln.setAttribute('x1', a[0]); ln.setAttribute('y1', a[1]); ln.setAttribute('x2', b[0]); ln.setAttribute('y2', b[1]); });
      for (const st of rt.stops) {
        st.at = rt.cum[st.idx]; const q = rt.px[st.idx]; st.end.style.left = `${q[0] - box.left}px`; st.end.style.top = `${q[1] - box.top}px`;
        const lx = (q[0] - box.left) / (box.width || 1), ly = (q[1] - box.top) / (box.height || 1);
        st.end.classList.toggle('right', lx > 0.72); st.end.classList.toggle('left', lx < 0.28); st.end.classList.toggle('low', ly < 0.2 || st.r.side === 'below');   // above its end (or below it, where the story says), kept inside the pad
      }
      place(rt);
    }
    return box;
  };
  const pointAt = (rt, d) => {
    let i = 1; while (i < rt.cum.length - 1 && rt.cum[i] < d) i++;
    const seg = rt.cum[i] - rt.cum[i - 1] || 1, t = Math.max(0, Math.min(1, (d - rt.cum[i - 1]) / seg));
    return [rt.px[i - 1][0] + (rt.px[i][0] - rt.px[i - 1][0]) * t, rt.px[i - 1][1] + (rt.px[i][1] - rt.px[i - 1][1]) * t];
  };
  function place(rt) {
    const box = pad.getBoundingClientRect(), [x, y] = pointAt(rt, rt.prog);
    rt.head.style.left = `${x - box.left}px`; rt.head.style.top = `${y - box.top}px`;
    const toSvg = (cx, cy) => (onPic ? [cx - box.left, cy - box.top] : [((cx - box.left) / (box.width || 1)) * 100, ((cy - box.top) / (box.height || 1)) * 100]);
    // the part drawn so far, segment by segment, up to the head
    for (let k = 1; k < rt.px.length; k++) {
      const d = rt.dones[k - 1];
      if (rt.prog <= rt.cum[k - 1] || !(box.width && box.height)) { d.style.display = 'none'; continue; }
      const a = toSvg(...rt.px[k - 1]), b = rt.prog >= rt.cum[k] ? toSvg(...rt.px[k]) : toSvg(x, y);
      d.style.display = ''; d.setAttribute('x1', a[0].toFixed(2)); d.setAttribute('y1', a[1].toFixed(2)); d.setAttribute('x2', b[0].toFixed(2)); d.setAttribute('y2', b[1].toFixed(2));
    }
    rt.head.classList.toggle('moved', rt.prog > 0);
    if (startRing && rt === routes[0]) startRing.el.hidden = rt.prog > 0;
    // A stop the head has reached becomes a button: stop here, or keep going.
    rt.stops.forEach((st, k) => {
      if (k === rt.stops.length - 1 || over) return;
      const reached = rt.total > 0 && rt.prog >= st.at - 3;
      if (reached === st.reached) return; st.reached = reached; st.end.classList.toggle('reached', reached);
      st.end.textContent = reached ? `${labelOf(st.r)}: stop here` : labelOf(st.r);
      if (reached) { hint.textContent = `${labelOf(st.r)}. Tap it to stop here, or keep going.`; if (onPic && audio) audio.play('ting'); }
    });
  }
  // The furthest point along the line, no more than `ahead` px past the head, that the finger is within `near` px of.
  const reach = (rt, x, y, near = 44, ahead = 70) => {
    let best = -1;
    const lo = Math.max(0, rt.prog - 12), hi = Math.min(rt.total, rt.prog + ahead);
    for (let d = lo; d <= hi; d += 4) { const [px, py] = pointAt(rt, d); if (Math.hypot(px - x, py - y) <= near) best = d; }
    if (hi === rt.total) { const [px, py] = pointAt(rt, rt.total); if (Math.hypot(px - x, py - y) <= near) best = rt.total; }
    return best;
  };
  // st: the stop it ends at (the strand's last, unless the reader stopped at an earlier one).
  const finish = (rt, st = rt.stops[rt.stops.length - 1]) => {
    if (over) return; over = true; active = null;
    rt.prog = st.at || rt.total; place(rt); root.classList.add('done'); st.end.classList.add('took'); st.end.textContent = labelOf(st.r); hint.textContent = labelOf(st.r);
    for (const other of rt.stops) if (other !== st) other.end.classList.add('passed');
    if (onPic && audio) audio.play('twang');   // the strand pulls tight
    const after = reduced ? 350 : onPic ? 1100 : 650;
    setTimeout(() => { if (onPic) fr.destroy(); else root.remove(); onDone({ kind: 'trace', route: st.r.id }); }, after);
  };
  function auto(rt, st = rt.stops[rt.stops.length - 1]) {
    if (over) return; measure();
    if (reduced) { finish(rt, st); return; }
    const from = rt.prog, to = st.at, t0 = performance.now(); active = null;
    const step = (now) => { if (over) return; const p = Math.min(1, (now - t0) / 600); rt.prog = from + (to - from) * p; place(rt); if (p >= 1) finish(rt, st); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  pad.addEventListener('pointerdown', (ev) => {
    if (over) return;
    measure();
    let best = null, bd = 56;   // take up the line whose head is nearest the finger
    for (const rt of routes) { const [hx, hy] = pointAt(rt, rt.prog); const d = Math.hypot(hx - ev.clientX, hy - ev.clientY); if (d < bd) { bd = d; best = rt; } }
    lastPt = [ev.clientX, ev.clientY];
    active = best; if (active) { active.head.classList.add('held'); root.classList.add('drawing'); if (pad.setPointerCapture) { try { pad.setPointerCapture(ev.pointerId); } catch (e) {} } }
    else if (onPic) fr.felt('miss');   // a press nowhere near a line: felt, nothing lost
    ev.preventDefault();
  });
  pad.addEventListener('pointermove', (ev) => {
    if (over || !active) return;
    // On a picture the line coils on itself: no skipping across a coil. On a small screen the coils are close together,
    // so the reach shrinks with the picture (a phone's coil is a few px from the next one; the hand's own movement
    // along the line, below, is what carries the head there).
    const k = onPic ? Math.max(0.4, Math.min(1, fr.geo().s)) : 1;
    let d = onPic ? reach(active, ev.clientX, ev.clientY, (fine ? 40 : 30) * k, (fine ? 52 : 40) * k) : reach(active, ev.clientX, ev.clientY);
    if (onPic) {
      // The hand goes round the thing; it does not have to sit on the strand. While it is near the head, the head
      // moves along the line by as much as the hand moved that way: a loose loop with a mouse wraps it as surely as
      // a careful finger (a playtest, 2026-11-16: tracing with a mouse was jerky, and only once round came out).
      const [hx, hy] = pointAt(active, active.prog), [ax, ay] = pointAt(active, Math.min(active.total, active.prog + 6)), tl = Math.hypot(ax - hx, ay - hy);
      if (lastPt && tl > 0.01 && Math.hypot(hx - ev.clientX, hy - ev.clientY) <= (fine ? 150 : 110)) {
        const along = ((ev.clientX - lastPt[0]) * (ax - hx) + (ev.clientY - lastPt[1]) * (ay - hy)) / tl;
        if (along > 0) d = Math.max(d, Math.min(active.total, active.prog + Math.min(along, 48)));
      }
      lastPt = [ev.clientX, ev.clientY];
    }
    if (d > active.prog) { active.prog = d; place(active); if (active.prog >= active.total - 3) finish(active); }
  });
  const up = () => { if (active) active.head.classList.remove('held'); active = null; lastPt = null; root.classList.remove('drawing'); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  pad.addEventListener('touchmove', (ev) => ev.preventDefault(), { passive: false });
  const onSize = () => { if (!over) measure(); }; window.addEventListener('resize', onSize);
  if (onPic) { fr.onLayout.add(() => { if (!over) measure(); }); fr.ghost(() => { const rt = routes[0]; if (!rt || !rt.px.length) return null; const box = pad.getBoundingClientRect(); const pts = []; for (let k = 0; k <= 6; k++) { const [x, y] = pointAt(rt, rt.prog + (Math.min(rt.total, rt.prog + 220) - rt.prog) * (k / 6)); pts.push([x - box.left, y - box.top]); } return pts; }); }
  requestAnimationFrame(measure);
  // For the checks: each route, how much of it is drawn (a route that goes on from another counts from the strand's start), and its points on the page.
  const progress = () => routes.flatMap((rt) => rt.stops.map((st, k) => ({ id: st.r.id, done: st.at ? Math.min(1, rt.prog / st.at) : 0, px: rt.px.slice(0, st.idx + 1).map(([x, y]) => [Math.round(x), Math.round(y)]), behind: rt.path.slice(0, st.idx + 1).filter((q) => q[2] === 1).length, stop: k < rt.stops.length - 1, reached: st.reached, strand: rt.r.id })));
  return { el: root, progress, destroy() { over = true; window.removeEventListener('resize', onSize); if (onPic) fr.destroy(); else root.remove(); } };
}

// ── Gather ──
// Things drift about a field; a tap brings one in. It ends when all are in or the time is up, then says how many,
// and only then calls onDone. The clock counts time on screen, so a hidden tab does not use it up. With motion
// reduced the things stand still. Keyboard: Tab to one and press Enter.
export function runGather({ host, game, artUrl, reduced, relaxed, onDone }) {
  const n = game.items || 6, total = (game.seconds || 12) * (relaxed ? 2 : 1) * 1000, noun = game.noun || 'one';
  const { root, hint } = frame(host, 'gather', game.title || 'Bring them in', artUrl, game.hint || 'Tap each one to bring it in.');
  const bar = el('div', 'gather-bar'); const fill = el('div', 'gather-fill'); bar.append(fill);
  const field = el('div', 'gather-field');
  const count = el('p', 'gather-count', `0 of ${n} in`); count.setAttribute('aria-live', 'polite');
  root.append(bar, field, count);
  let got = 0, left = total, over = false, last = 0, lead = reduced ? 300 : 800, raf = 0;
  const items = [];
  const end = () => {
    if (over) return; over = true; cancelAnimationFrame(raf);
    root.classList.add('done'); for (const it of items) it.b.disabled = true;
    hint.textContent = got === n ? `All ${n} in.` : `${got} of ${n} in.`;
    setTimeout(() => { root.remove(); onDone({ kind: 'gather', got }); }, 1000);
  };
  const take = (it) => {
    if (over || it.in) return; it.in = true; got++;
    it.b.classList.add('in'); it.b.disabled = true; it.b.setAttribute('aria-label', `${noun} ${it.i + 1}, in`);
    count.textContent = `${got} of ${n} in`;
    if (got >= n) end();
  };
  for (let i = 0; i < n; i++) {
    const b = el('button', 'gather-item'); b.type = 'button'; b.setAttribute('aria-label', `${noun} ${i + 1}`); b.append(el('span', 'gather-dot', game.glyph || ''));
    const it = { i, b, x: 0, y: 0, vx: 0, vy: 0, in: false };
    b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); take(it); });
    // A finger or the mouse takes one on the way down. The click that follows a tap would land on whatever has
    // drifted under the finger by then and bring in a second, so a click counts only from the keyboard.
    b.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.detail === 0) take(it); });
    field.append(b); items.push(it);
  }
  const SIZE = 56;
  const place = () => {
    const w = Math.max(SIZE + 8, field.clientWidth), h = Math.max(SIZE + 8, field.clientHeight);
    const cols = Math.ceil(Math.sqrt(n * (w / h))), rows = Math.ceil(n / cols);
    items.forEach((it, i) => {
      const cw = w / cols, ch = h / rows, c = i % cols, r = Math.floor(i / cols);
      it.x = Math.min(w - SIZE, Math.max(0, c * cw + (cw - SIZE) * (reduced ? 0.5 : 0.2 + Math.random() * 0.6)));
      it.y = Math.min(h - SIZE, Math.max(0, r * ch + (ch - SIZE) * (reduced ? 0.5 : 0.2 + Math.random() * 0.6)));
      const a = Math.random() * Math.PI * 2, sp = reduced ? 0 : 46 + Math.random() * 42;
      it.vx = Math.cos(a) * sp; it.vy = Math.sin(a) * sp;
      it.b.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px)`;
    });
  };
  const loop = (now) => {
    if (over) return;
    const dt = last && !clocksPaused() ? Math.min(100, now - last) : 0; last = now;
    if (lead > 0) lead -= dt; else left -= dt;
    const w = field.clientWidth, h = field.clientHeight;
    for (const it of items) {
      if (it.in) continue;
      it.x += (it.vx * dt) / 1000; it.y += (it.vy * dt) / 1000;
      if (it.x < 0) { it.x = 0; it.vx = Math.abs(it.vx); } else if (it.x > w - SIZE) { it.x = Math.max(0, w - SIZE); it.vx = -Math.abs(it.vx); }
      if (it.y < 0) { it.y = 0; it.vy = Math.abs(it.vy); } else if (it.y > h - SIZE) { it.y = Math.max(0, h - SIZE); it.vy = -Math.abs(it.vy); }
      it.b.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px)`;
    }
    fill.style.transform = `scaleX(${Math.max(0, left / total).toFixed(4)})`;
    bar.classList.toggle('urgent', left < total * 0.3);
    if (left <= 0) { end(); return; }
    raf = requestAnimationFrame(loop);
  };
  requestAnimationFrame(() => { place(); raf = requestAnimationFrame(loop); });
  return { el: root, state: () => ({ got, of: n, left: Math.max(0, Math.round(left)), total, over }), destroy() { over = true; cancelAnimationFrame(raf); root.remove(); } };
}
