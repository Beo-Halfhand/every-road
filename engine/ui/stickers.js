// The sticker layer (engine/core/stickers.js says what a "stickers:" tag means). The characters stand on the picture
// above it and under the weather, so the light of the hour falls on them too. Each is placed by its feet: across, in
// percent of the screen; down, in percent of the picture's height (so the feet are on the ground at every screen shape), and sized from the room there is: about a third of the picture's
// height, never so wide that three side by side would not fit. Where the screen is narrower than the picture, the
// characters close up toward the middle rather than fall off its edge; where the words sit over the foot of the
// picture, they stand above the words.
// A tap wiggles one and plays its sound. A sticker marked "drag" goes where the finger takes it, and stays there until
// the screen changes. None of it is a game move: it is never saved and never moves the story on.
const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const SIZES = { '': 0.34, big: 0.44, small: 0.25 };

export function createStickers({ stage, after, panel = null, artUrl, audio, reduced }) {
  const layer = el('div', 'stickers'); layer.id = 'stickers';
  if (after && after.parentNode === stage) after.after(layer); else stage.prepend(layer);
  let items = [];   // { spec, card, el, img, moved: { x, y } in percent, or null }
  let key = '';
  // The picture they stand on (engine/ui/main.js tells us when it changes): its shape, which part of it the screen
  // keeps (CSS background-position), and where its ground begins (percent of its height; 0 = anywhere).
  let pic = { aspect: 1.6, fy: 0.5, ground: 0 };
  function picture(info) {
    const pos = String((info && info.pos) || '50% 50%').split(/\s+/), fy = parseFloat(pos[1] !== undefined ? pos[1] : pos[0]);
    pic = { aspect: info && info.aspect > 0 ? info.aspect : 1.6, fy: Number.isFinite(fy) ? Math.max(0, Math.min(100, fy)) / 100 : 0.5, ground: info && Number(info.ground) > 0 ? Math.min(95, Number(info.ground)) : 0 };
    place();
  }
  // A height on the picture (percent of its height) -> a height on the stage, the way the picture is cropped to fill
  // it ("cover"). A character's feet are set on the picture, so on a wide screen and on a tall one they stand on the
  // same ground, not the same percent of the screen.
  const onStage = (py, R) => { const h = Math.max(R.h, R.w / pic.aspect); return (R.h - h) * pic.fy + (h * py) / 100; };

  function set(list, cardOf) {
    const next = list.map((s) => ({ spec: s, card: cardOf(s.who) })).filter((x) => x.card);
    const k = JSON.stringify(next.map((x) => [x.spec, x.card.id]));
    if (k === key) return;   // the same scene: leave it as the reader has it (a sticker they moved stays put)
    const old = new Map(items.map((it) => [it.card.id, it]));
    key = k; layer.textContent = '';
    items = next.map(({ spec, card }) => {
      const b = el('button', 'sticker'); b.type = 'button'; b.dataset.id = card.id; b.dataset.who = spec.who; b.setAttribute('aria-label', card.name);
      const was = old.get(card.id);
      if (!was && !reduced) b.classList.add('arrive');
      for (const w of ['flip', 'drag', 'sleep', 'hop']) if (spec[w]) b.classList.add(w);
      const img = el('img', 'sticker-img'); img.alt = ''; img.draggable = false; img.decoding = 'async'; const url = artUrl(card.art); if (url) img.src = url;
      b.append(img);
      if (spec.sleep) { const z = el('span', 'sticker-z'); z.setAttribute('aria-hidden', 'true'); z.textContent = 'z z z'; b.append(z); }
      const it = { spec, card, el: b, img, moved: null };
      arm(it); layer.append(b); return it;
    });
    place();
  }
  function clear() { set([], () => null); }

  // Where the picture shows: the stage, less the words where they lie over its foot.
  function room() {
    const sr = stage.getBoundingClientRect(); let bottom = sr.height;
    if (panel) { const pr = panel.getBoundingClientRect(); if (pr.height && pr.top < sr.bottom - 1 && pr.top > sr.top) bottom = Math.min(bottom, pr.top - sr.top + 6); }
    return { w: sr.width, h: sr.height, bottom, left: sr.left, top: sr.top };
  }
  function place() {
    const R = room(); if (!R.w || !R.h || !items.length) return;
    const tall = (s) => Math.max(40, Math.min(R.bottom * (SIZES[s.size] || SIZES['']) * 1.12, R.w * (s.size === 'big' ? 0.36 : 0.29)));
    // close up toward the middle on a narrow screen: the spread of the characters' places is kept inside the screen
    const half = (it) => tall(it.spec) * 0.46;
    const xs = items.map((it) => (it.moved ? it.moved.x : it.spec.x) / 100 * R.w);
    const lo = Math.min(...items.map((it, i) => xs[i] - half(it))), hi = Math.max(...items.map((it, i) => xs[i] + half(it)));
    const M = 8; let k = 1, mid = R.w / 2;
    if (lo < M || hi > R.w - M) { const span = hi - lo, room2 = R.w - 2 * M; k = Math.min(1, room2 / Math.max(1, span)); mid = (lo + hi) / 2; }
    const cxs = items.map((it, i) => {
      let cx = it.moved ? xs[i] : R.w / 2 + (xs[i] - mid) * k;
      if (!it.moved && k < 1) cx = Math.max(M + half(it), Math.min(R.w - M - half(it), cx));
      return cx;
    });
    // No one stands in another's box (a tap must find the one it meant): where the places are too close for their
    // sizes, the whole scene comes down in size together, never below 55 percent. A sticker the reader moved goes
    // where it was put.
    let f = 1;
    const still = items.map((it, i) => ({ it, cx: cxs[i] })).filter((x) => !x.it.moved).sort((a, b) => a.cx - b.cx);
    for (let j = 1; j < still.length; j++) {
      const a = still[j - 1], b = still[j], need = (tall(a.it.spec) + tall(b.it.spec)) / 2 + 2;
      f = Math.min(f, (b.cx - a.cx) / need);
    }
    f = Math.max(0.55, Math.min(1, f));
    items.forEach((it, i) => {
      const h = tall(it.spec) * (it.moved ? 1 : f), w = h, cx = cxs[i];
      const feet = Math.max(8, Math.min(R.bottom - 6, it.moved ? (it.moved.y / 100) * R.h : onStage(it.spec.y, R)));
      const top = Math.max(4 - h * 0.1, feet - h);
      Object.assign(it.el.style, { left: `${(cx - w / 2).toFixed(1)}px`, top: `${top.toFixed(1)}px`, width: `${w.toFixed(1)}px`, height: `${h.toFixed(1)}px` });
      it.el.style.zIndex = String(Math.round(feet));   // the nearer (lower) stands in front
    });
  }

  function poke(it) {
    if (it.card.sound && audio) audio.play(it.card.sound);
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (e) {} }
    if (reduced) {   // nothing moves: a soft glow instead (K7, K6)
      const g = it.el; g.classList.remove('tap-glow'); void g.offsetWidth; g.classList.add('tap-glow');
      clearTimeout(it.wt); it.wt = setTimeout(() => g.classList.remove('tap-glow'), 560); return;
    }
    const b = it.el; b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle');
    clearTimeout(it.wt); it.wt = setTimeout(() => b.classList.remove('wiggle'), 700);
  }
  function arm(it) {
    const b = it.el; let d = null;
    b.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      ev.preventDefault(); ev.stopPropagation();
      const r = b.getBoundingClientRect();
      d = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, dx: ev.clientX - (r.left + r.width / 2), dy: ev.clientY - r.bottom, moved: false };
      if (b.setPointerCapture) { try { b.setPointerCapture(ev.pointerId); } catch (e) {} }
    });
    b.addEventListener('pointermove', (ev) => {
      if (!d || ev.pointerId !== d.id || !it.spec.drag) return;
      if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 8) return;
      if (!d.moved) { d.moved = true; b.classList.add('lifted'); }
      const R = room();
      const x = Math.max(0, Math.min(100, ((ev.clientX - d.dx - R.left) / R.w) * 100));
      const y = Math.max(pic.ground ? Math.max(20, (onStage(pic.ground, R) / R.h) * 100) : 20, Math.min(((R.bottom - 6) / R.h) * 100, ((ev.clientY - d.dy - R.top) / R.h) * 100));   // not up on the sky or the barn wall: only on the ground
      it.moved = { x, y }; place();
    });
    const up = (ev) => {
      if (!d || ev.pointerId !== d.id) return; const was = d; d = null; b.classList.remove('lifted');
      if (ev.type === 'pointerup' && !was.moved) poke(it);
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.detail === 0) poke(it); });   // the keyboard
    b.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }
  window.addEventListener('resize', () => requestAnimationFrame(place));
  return {
    set, clear, place, picture,
    // (the checks) what is on screen: each sticker, its card, where it stands, and whether it was moved
    state: () => items.map((it) => { const r = it.el.getBoundingClientRect(); return { who: it.spec.who, id: it.card.id, name: it.card.name, x: Math.round(r.left + r.width / 2), y: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), drag: !!it.spec.drag, moved: !!it.moved, wiggle: it.el.classList.contains('wiggle'), loaded: !!(it.img.complete && it.img.naturalWidth) }; }),
  };
}
