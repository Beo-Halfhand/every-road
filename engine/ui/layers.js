// Layers, as the player meets it: the screen goes dark and a few bands lie one under the other. Dragging a finger
// down through a band reads it, and its line shows. Any order; all are read before it is done. What the order
// means is decided by the engine (engine/minigames/layers.js).
// Keyboard and tap: Tab to a layer and press Enter (or tap it) to read it; Enter on the last button ends it.
// note: demo mode's lines for this small game (rule D2), shown above the hint from the first moment; noteEl draws them.
export function runLayers({ host, game, artUrl, reduced, onDone, note = null, noteEl = null }) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const root = el('section', 'layers'); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', game.title || 'Read in order');
  const artEl = el('div', 'layers-art'); if (artUrl) artEl.style.backgroundImage = `url("${artUrl}")`;
  const hint = el('p', 'layers-hint', game.hint || 'Drag down through a layer to read it.');
  const stack = el('div', 'layers-stack');
  const done = el('button', 'layers-done', game.done || 'Done'); done.type = 'button'; done.hidden = true;
  const order = []; let over = false;
  const bands = (game.layers || []).map((l, i) => {
    const b = el('button', `layer layer-${i % 3}`); b.type = 'button'; b.dataset.id = l.id;
    const fill = el('span', 'layer-fill'); const label = el('span', 'layer-label', l.label); const line = el('span', 'layer-line', l.line);
    b.append(fill, label, line); b.setAttribute('aria-label', `Read: ${l.label}`);
    b.addEventListener('click', (ev) => { ev.stopPropagation(); take(band); });
    const band = { l, b, fill, travelled: 0 }; stack.append(b); return band;
  });
  function take(band) {
    if (over || band.b.classList.contains('read')) return;
    band.b.classList.add('read'); band.b.setAttribute('aria-label', `${band.l.label}. ${band.l.line}`); band.fill.style.transform = 'scaleY(1)';
    order.push(band.l.id);
    if (order.length === bands.length) { done.hidden = false; hint.textContent = 'That is all of it.'; if (!reduced) done.focus({ preventScroll: true }); }
  }
  // A drag counts by how far the finger has travelled downward inside one layer: a little over half its height.
  let down = false, cur = null, lastY = 0;
  const bandAt = (x, y) => bands.find((bd) => { const r = bd.b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }) || null;
  root.addEventListener('pointerdown', (ev) => { if (ev.target === done) return; down = true; cur = bandAt(ev.clientX, ev.clientY); lastY = ev.clientY; if (cur) cur.travelled = 0; });
  root.addEventListener('pointermove', (ev) => {
    if (!down) return;
    const at = bandAt(ev.clientX, ev.clientY);
    if (at !== cur) { if (cur && !cur.b.classList.contains('read')) { cur.travelled = 0; cur.fill.style.transform = 'scaleY(0)'; } cur = at; lastY = ev.clientY; if (cur) cur.travelled = 0; return; }
    if (!cur || cur.b.classList.contains('read')) { lastY = ev.clientY; return; }
    cur.travelled += Math.max(0, ev.clientY - lastY); lastY = ev.clientY;
    const need = Math.min(110, cur.b.getBoundingClientRect().height * 0.55);
    cur.fill.style.transform = `scaleY(${Math.min(1, cur.travelled / need).toFixed(3)})`;
    if (cur.travelled >= need) take(cur);
  });
  const up = () => { down = false; if (cur && !cur.b.classList.contains('read')) { cur.travelled = 0; cur.fill.style.transform = 'scaleY(0)'; } cur = null; };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('click', (ev) => ev.stopPropagation());
  done.addEventListener('click', (ev) => { ev.stopPropagation(); if (over || order.length < bands.length) return; over = true; root.remove(); onDone({ kind: 'layers', order: order.slice() }); });
  root.append(artEl, ...(note && noteEl ? [noteEl(note, 'game')] : []), hint, stack, done); host.append(root);
  return { el: root, destroy() { over = true; root.remove(); } };
}
