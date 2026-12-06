// The scene art can be moved a little and looked into, and holds a few things that can be touched.
// Drag shifts the view a little and it eases back; pinch or double-tap zooms lightly. Taps on the art never
// move the story on: only the text panel and the Continue button do that (UX rule R5).
// Spots are positioned on the picture itself (x, y in percent of the image), so they stay on the thing they
// mark whatever the screen's shape.
const IMG_W = 1280, IMG_H = 800, MAX_ZOOM = 1.5;

export function createArt({ stage, wrap, spotsEl, onTouch, panel = null, tools = null }) {
  let zoom = 1, drag = null, spots = [], pos = [0.5, 0.5], fit = false, whole = false, pointing = null, ringSpot = null; const pointers = new Map(); let pinch = null, lastTap = 0;
  const set = (dx, dy) => { wrap.style.setProperty('--dx', `${dx.toFixed(1)}px`); wrap.style.setProperty('--dy', `${dy.toFixed(1)}px`); };
  const setZoom = (z, cx, cy) => {
    zoom = Math.max(1, Math.min(MAX_ZOOM, z)); wrap.style.setProperty('--zoom', zoom.toFixed(3));
    if (cx !== undefined) { const r = wrap.getBoundingClientRect(); wrap.style.setProperty('--zx', `${(((cx - r.left) / r.width) * 100).toFixed(1)}%`); wrap.style.setProperty('--zy', `${(((cy - r.top) / r.height) * 100).toFixed(1)}%`); }
  };
  // How far the art may move: the margin it has outside the stage (it is drawn 8% larger on every side), more when zoomed.
  const range = () => { const r = stage.getBoundingClientRect(); return [r.width * (0.07 + (zoom - 1) * 0.5), r.height * (0.07 + (zoom - 1) * 0.5)]; };
  const clamp = (v, m) => Math.max(-m, Math.min(m, v));

  function place() {
    const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return;
    const st = stage.getBoundingClientRect(), sw = stage.clientWidth, sh = stage.clientHeight, offX = (w - sw) / 2, offY = (h - sh) / 2, M = 30;
    // Where the text panel lies over the art: a spot under it cannot be reached. (On a wide screen the panel is a box
    // in the middle: a spot beside it is in the clear.)
    let bottom = sh, pl = 0, pr = sw; if (panel) { const r = panel.getBoundingClientRect(); if (r.height && r.top < st.bottom && r.top > st.top) { bottom = r.top - st.top; pl = r.left - st.left - 26; pr = r.right - st.left + 26; } }
    let tw = 0, th = 0; if (tools) { const tr = tools.getBoundingClientRect(); if (tr.width) { tw = st.right - tr.left + 8; th = tr.bottom - st.top + 8; } }
    const under = (x, y) => y > bottom - M && x > pl && x < pr;
    // The picture as the stage shows it: filling it (cropped on a narrow screen at the sides, on a wide one at the top
    // and bottom).
    const cover = () => { const s = Math.max(w / IMG_W, h / IMG_H), dw = IMG_W * s, dh = IMG_H * s; return { dw, dh, x0: (w - dw) * pos[0] - offX, y0: (h - dh) * pos[1] - offY }; };
    // A find: every glint must be on its thing and in reach. If filling the stage would crop one away or put it under
    // the text panel (a half-width window, a wide screen with the panel over the foot of the picture), the whole
    // picture is shown instead, in the room above the panel. Once it is, it stays that way for this screen.
    if (whole && !fit) { const c = cover(); fit = spots.some((sp) => { if (!sp.need) return false; const x = c.x0 + (sp.x / 100) * c.dw, y = c.y0 + (sp.y / 100) * c.dh; return x < M || x > sw - M || y < M || y > sh - M || under(x, y); }); }
    stage.classList.toggle('fit', fit);
    let g = cover();
    if (fit) {
      // The whole picture in the room above the words, with enough of an edge round it that a glint near the
      // picture's own edge is still a finger's width inside the room.
      const room = Math.max(120, bottom), need = spots.filter((sp) => sp.need), lo = (k) => Math.min(100, ...need.map((sp) => sp[k])), hi = (k) => Math.max(0, ...need.map((sp) => sp[k]));
      let ml = 0, mr = 0, mt = 0, mb = 0, dw = 0, dh = 0;
      for (let pass = 0; pass < 3; pass++) {
        const s = Math.min((sw - ml - mr) / IMG_W, (room - mt - mb) / IMG_H); dw = IMG_W * s; dh = IMG_H * s;
        if (!need.length) break;
        ml = Math.max(0, M + 2 - (lo('x') / 100) * dw); mr = Math.max(0, M + 2 - (1 - hi('x') / 100) * dw); mt = Math.max(0, M + 2 - (lo('y') / 100) * dh); mb = Math.max(0, M + 2 - (1 - hi('y') / 100) * dh);
      }
      g = { dw, dh, x0: ml + (sw - ml - mr - dw) / 2, y0: mt + (room - mt - mb - dh) / 2 };
      stage.style.setProperty('--fit-size', `${dw.toFixed(1)}px ${dh.toFixed(1)}px`); stage.style.setProperty('--fit-pos', `${(g.x0 + offX).toFixed(1)}px ${(g.y0 + offY).toFixed(1)}px`);
    }
    // A spot stays where a finger can reach it: inside the part of the picture the stage shows, clear of the text
    // panel where that lies over it, and clear of the buttons in the top corner. If its thing is cropped away, the
    // spot sits at the nearest edge.
    // Last (0.0.33, from a sister game: the top bar grew the eye): a spot or ring that still lies on a top-bar button, on
    // what is drawn over the picture (the speaker's face, the narrator's badge) or on another spot, as on a short phone
    // where the bar leaves no gap, moves to the nearest place in reach that is clear of them all.
    const shown = (e) => { if (!e || e.hidden || !e.getClientRects().length) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return null; const q = e.getBoundingClientRect(); return { l: q.left - st.left, t: q.top - st.top, r: q.right - st.left, b: q.bottom - st.top }; };
    const over = [shown(document.getElementById('pov')), document.getElementById('portrait') && document.getElementById('portrait').classList.contains('on') ? shown(document.getElementById('portraitImg')) : null].filter(Boolean);
    const T = tw ? { l: sw - tw + 8, t: 0, r: sw, b: th - 8 } : null, placed = [];
    const clearSpot = (x, y, nx, ny, hr) => {
      const blk = [...over, ...(T ? [T] : []), ...placed.map((q) => ({ l: q.x - 22, t: q.y - 22, r: q.x + 22, b: q.y + 22 }))];
      const hit = (px, py) => blk.some((r) => px + hr > r.l && px - hr < r.r && py + hr > r.t && py - hr < r.b);
      if (!hit(x, y)) return [x, y, false];
      let best = null, bd = Infinity;
      for (let py = hr; py <= sh - hr; py += 4) for (let px = hr; px <= sw - hr; px += 4) { if (under(px, py) || hit(px, py)) continue; const d = Math.hypot(px - nx, py - ny); if (d < bd) { bd = d; best = [px, py]; } }
      return best ? [best[0], best[1], false] : [x, y, true];
    };
    for (const sp of spots) {
      const nx = g.x0 + (sp.x / 100) * g.dw, ny = g.y0 + (sp.y / 100) * g.dh;   // where its thing is
      let x = Math.max(M, Math.min(sw - M, nx)), y = Math.max(M, Math.min(sh - M, ny));
      if (under(x, y)) y = Math.max(M, bottom - M);
      // Clear of the buttons: below them where there is room; where a tall text panel leaves none, to their left.
      if (tw && x > sw - tw - 22 && y < th + 22) { const below = Math.min(Math.max(M, bottom - M), th + 22); if (below >= th + 22) y = below; else x = Math.max(M, sw - tw - 22); }
      { const [cx, cy, stuck] = clearSpot(x, y, nx, ny, 24); x = cx; y = cy; sp.el.style.visibility = stuck && !sp.need ? 'hidden' : ''; placed.push({ x, y }); }   // (a glint to find is never hidden)
      sp.el.style.left = `${(x + offX).toFixed(1)}px`; sp.el.style.top = `${(y + offY).toFixed(1)}px`;
      sp.off = Math.round(Math.hypot(x - nx, y - ny));   // how far it had to be moved off its thing to stay in reach
      sp.el.classList.toggle('edge-r', x > sw * 0.66); sp.el.classList.toggle('edge-l', x < sw * 0.34);   // its line stays on the screen
    }
    // A ring on the thing a hold or a keep-hold is about (setRing): placed by the same rules as a spot. Where the
    // words leave under 104 px of picture there is no room for it: no ring, and the button is the way in. The picture
    // still pushes in toward the thing, wherever it is (--rx, --ry: its place on the picture's own layer).
    if (ringSpot) {
      const nx = g.x0 + (ringSpot.x / 100) * g.dw, ny = g.y0 + (ringSpot.y / 100) * g.dh;
      let x = Math.max(M + 6, Math.min(sw - M - 6, nx)), y = Math.max(M + 6, Math.min(sh - M - 6, ny));
      if (under(x, y)) y = Math.max(M + 6, bottom - M - 6);
      if (tw && x > sw - tw - 28 && y < th + 28) y = Math.min(Math.max(M + 6, bottom - M - 6), th + 30);
      { const [cx, cy] = clearSpot(x, y, nx, ny, 35); x = cx; y = cy; }
      ringSpot.el.hidden = bottom < 104;
      ringSpot.el.style.left = `${(x + offX).toFixed(1)}px`; ringSpot.el.style.top = `${(y + offY).toFixed(1)}px`;
      wrap.style.setProperty('--rx', `${(((Math.max(0, Math.min(sw, nx)) + offX) / w) * 100).toFixed(1)}%`); wrap.style.setProperty('--ry', `${(((Math.max(0, Math.min(Math.min(sh, bottom), ny)) + offY) / h) * 100).toFixed(1)}%`);
    }
  }
  // The ring: one amber ring on the thing in the picture that a press-and-hold or a keep-hold is about ({ x, y } in
  // percent of the picture, like a spot). It is a button: pressing it is pressing the hold. null takes it away.
  // Returns the ring (hidden where there is no room for it).
  function setRing(spec, imagePos) {
    if (ringSpot) { ringSpot.el.remove(); ringSpot = null; }
    if (!spec) return null;
    const m = /(-?[\d.]+)%\s+(-?[\d.]+)%/.exec(imagePos || ''); pos = m ? [Number(m[1]) / 100, Number(m[2]) / 100] : [0.5, 0.5];
    const el = document.createElement('button'); el.type = 'button'; el.className = 'iring'; el.id = 'iring'; el.setAttribute('aria-label', spec.label || 'Press and hold here');
    (spotsEl.parentNode || wrap).append(el);
    ringSpot = { x: spec.x, y: spec.y, el }; setZoom(1); set(0, 0); place();
    return el;
  }
  // list: [{ id, x, y, label, need, found, say }]; imagePos: the picture's CSS background-position ("88% 50%") so
  // spots match its crop. A find (need): an amber ring; the mouse resting on one for a moment finds it too, and a
  // found one stays, dimmed, with its line on it (say).
  function setSpots(list, imagePos, { whole: all = false } = {}) {
    const m = /(-?[\d.]+)%\s+(-?[\d.]+)%/.exec(imagePos || ''); pos = m ? [Number(m[1]) / 100, Number(m[2]) / 100] : [0.5, 0.5];
    const narrow = stage.clientWidth / Math.max(1, stage.clientHeight) < (IMG_W / IMG_H) * 0.85;
    const same = all && whole && list.filter((x) => x.need).map((x) => x.id).sort().join() === spots.filter((x) => x.need).map((x) => x.id).sort().join();
    whole = all; fit = whole && (narrow || (same && fit));   // place() also turns it on when a glint would be out of reach
    const key = list.map((x) => `${x.id}${x.found ? '+' : ''}`).join(','); if (key === spots.map((x) => `${x.id}${x.found ? '+' : ''}`).join(',')) { place(); return; }
    spotsEl.textContent = '';
    spots = list.map((sp) => {
      const el = document.createElement('button'); el.type = 'button'; el.className = `spot${sp.need ? ' need' : ''}${sp.found ? ' found' : ''}`; el.dataset.spot = sp.id; el.setAttribute('aria-label', sp.found ? `${sp.label || 'Found'}: ${sp.say || ''}` : (sp.label || 'Something to look at'));
      if (sp.found && sp.say) { const b = document.createElement('span'); b.className = 'spot-say'; b.textContent = sp.say; el.append(b); el.disabled = true; }
      el.addEventListener('click', (ev) => { ev.stopPropagation(); if (!sp.found) onTouch(sp.id); });
      el.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      if (sp.need && !sp.found) {   // the mouse: moved onto it and resting there, it shows its line, and finds it
        // A mouse that was already resting where the glint appears has not looked at it: the browser's own fake move
        // after a layout change (no movement) does not count, only a real move onto it.
        let t = 0, peek = null, moved = 0;
        const start = () => { if (t || peek) return; peek = document.createElement('span'); peek.className = 'spot-say peek'; peek.textContent = sp.say || sp.label || ''; el.append(peek); t = setTimeout(() => onTouch(sp.id), 450); };
        el.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'mouse') return; moved += Math.abs(ev.movementX || 0) + Math.abs(ev.movementY || 0); if (moved >= 3) start(); });
        el.addEventListener('pointerleave', () => { clearTimeout(t); t = 0; moved = 0; if (peek) { peek.remove(); peek = null; } });
      }
      spotsEl.append(el); return { ...sp, el };
    });
    place(); showPoint();
  }
  // The agent in the seat points at a thing (co-op): its glint pulses, with the agent's name on it, for a few
  // seconds. Returns false when that thing is not on the picture now.
  function showPoint() {
    for (const sp of spots) { const on = !!pointing && pointing.id === sp.id && Date.now() < pointing.until && !sp.found; sp.el.classList.toggle('pointed', on); if (on) sp.el.dataset.by = pointing.who; else delete sp.el.dataset.by; }
  }
  function point(id, who = '') {
    if (!spots.some((sp) => sp.id === id && !sp.found)) return false;
    pointing = { id, who, until: Date.now() + 8000 }; showPoint(); setTimeout(showPoint, 8100); return true;
  }
  function reset() { setZoom(1); set(0, 0); }

  stage.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button')) return;
    pointers.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; drag = null; return; }
    drag = { x: ev.clientX, y: ev.clientY, moved: false };
    try { stage.setPointerCapture(ev.pointerId); } catch (e) {}
  });
  stage.addEventListener('pointermove', (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (pinch && pointers.size === 2) { const [a, b] = [...pointers.values()]; setZoom(pinch.z * (Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch.d || 1)), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); return; }
    if (!drag) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;   // a drag has to travel before it counts
    drag.moved = true; wrap.classList.add('dragging'); stage.classList.add('dragging');
    const [mx, my] = range(); set(clamp(dx, mx), clamp(dy, my));
  });
  const up = (ev) => {
    pointers.delete(ev.pointerId); if (pointers.size < 2) pinch = null;
    if (drag) {
      const tap = !drag.moved; drag = null; wrap.classList.remove('dragging'); stage.classList.remove('dragging');
      set(0, 0);   // eases back
      if (tap) { const now = Date.now(); if (now - lastTap < 320) { setZoom(zoom > 1.01 ? 1 : MAX_ZOOM, ev.clientX, ev.clientY); lastTap = 0; } else lastTap = now; }
    }
  };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('click', (ev) => ev.stopPropagation());   // the art never advances the story
  // The picture is larger than the stage so it can be moved; the stage itself must never scroll (focus, find-in-page
  // or a script can ask it to). Where "overflow: clip" is not supported, put it straight back.
  stage.addEventListener('scroll', () => { if (stage.scrollLeft || stage.scrollTop) { stage.scrollLeft = 0; stage.scrollTop = 0; } });
  window.addEventListener('resize', () => requestAnimationFrame(place));
  // The top bar changes width (Recenter shows, the dev Flags button): the spots are placed again, clear of it.
  if (tools) try { let raf = 0; new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(place); }).observe(tools); } catch (e) { /* the window's resize still does it */ }
  return { setSpots, setRing, reset, place, point, fitted: () => fit, spots: () => spots.map((sp) => ({ id: sp.id, need: !!sp.need, found: !!sp.found, off: sp.off || 0 })) };
}
