// Pick your cast, on the screen (engine/minigames/cast.js has what a pick means). A full screen of big picture
// cards: a tap on one wiggles it and plays its sound. Picking one of one goes straight on; picking several fills a row
// at the top in the order they were tapped (tap a picked card again to put it back), and the go button lights when
// the row is full. Nothing runs on a clock. The cards always fit the screen whole: no scrolling to find one.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

export function runCast({ host, game, ask = '', artUrl, audio, reduced, onDone, onBack = null }) {
  const cards = game.cards || [], need = Math.max(1, Math.min(game.pick || 1, cards.length - 1));
  const wide = cards.length && cards.every((c) => /^bg\./.test(c.art || ''));   // places: pictures, not characters
  const root = el('section', `fullgame castpick${wide ? ' places' : ''}${need > 1 ? ' many' : ''}`); root.setAttribute('role', 'dialog');
  const title = el('h2', 'cast-title', game.title || ask || 'Choose'); root.setAttribute('aria-label', title.textContent);
  const hint = el('p', 'cast-hint', need > 1 ? `Tap ${need}.` : 'Tap one.'); hint.setAttribute('aria-live', 'polite');
  const tray = el('div', 'cast-tray');
  const field = el('div', 'cast-field');
  const go = el('button', 'cast-go', game.go || 'Off we go!'); go.type = 'button'; go.disabled = true;
  // Back (docs/KIDS.md K9): out of the cards, to the page they were opened from, with nothing picked.
  const head = el('div', 'cast-head');
  if (onBack) {
    const back = el('button', 'cast-back'); back.type = 'button'; back.setAttribute('aria-label', 'Back');
    const arrow = el('span', 'kback-arrow', '◂'); arrow.setAttribute('aria-hidden', 'true'); back.append(arrow, el('span', '', 'Back'));
    back.addEventListener('click', (ev) => { ev.stopPropagation(); if (over) return; over = true; if (audio) audio.play('boop'); window.removeEventListener('resize', onResize); root.remove(); onBack(); });
    head.append(back);
  }
  head.append(title);
  root.append(head, hint); if (need > 1) root.append(tray); root.append(field); if (need > 1) root.append(go);
  root.addEventListener('click', (ev) => ev.stopPropagation());
  host.append(root);
  const picked = []; let over = false;
  // The row at the top: tap a picked friend there to put it back (K9: a pick can be changed). An empty place answers with a pop.
  const slots = []; for (let i = 0; i < need; i++) { const s = el('button', 'cast-slot'); s.type = 'button'; s.setAttribute('aria-label', `Place ${i + 1}`); s.addEventListener('click', (ev) => { ev.stopPropagation(); const c = cards.find((x) => x.id === picked[i]); if (c) tap(c, btns[cards.indexOf(c)]); }); tray.append(s); slots.push(s); }
  const btns = cards.map((c) => {
    const b = el('button', 'cast-card'); b.type = 'button'; b.dataset.id = c.id; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', c.name);
    const img = el('span', 'cast-img'); const url = artUrl(c.art); if (url) img.style.backgroundImage = `url("${url}")`;
    const nm = el('span', 'cast-name', c.name); const badge = el('span', 'cast-badge'); badge.setAttribute('aria-hidden', 'true');
    b.append(img, nm, badge);
    b.addEventListener('click', (ev) => { ev.stopPropagation(); tap(c, b); });
    field.append(b); return b;
  });
  const wiggle = (b) => { if (reduced) return; b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle'); };
  const render = () => {
    btns.forEach((b) => { const k = picked.indexOf(b.dataset.id); b.classList.toggle('on', k >= 0); b.setAttribute('aria-pressed', String(k >= 0)); b.querySelector('.cast-badge').textContent = k >= 0 && need > 1 ? String(k + 1) : ''; b.classList.toggle('full', k < 0 && picked.length >= need); });
    slots.forEach((s, i) => { const c = cards.find((x) => x.id === picked[i]); s.classList.toggle('on', !!c); s.style.backgroundImage = c && artUrl(c.art) ? `url("${artUrl(c.art)}")` : 'none'; s.title = c ? c.name : ''; s.setAttribute('aria-label', c ? `${c.name}: tap to put back` : `Place ${i + 1}, empty`); });
    go.disabled = picked.length !== need;
    hint.textContent = need === 1 ? 'Tap one.' : picked.length === need ? 'All picked!' : `${picked.length} of ${need} picked. Tap ${need - picked.length} more.`;
  };
  const finish = () => { if (over || picked.length !== need) return; over = true; root.classList.add('done'); for (const b of btns) b.disabled = true; go.disabled = true; setTimeout(() => { root.remove(); onDone({ kind: 'cast', ids: picked.slice() }); }, reduced ? 120 : 380); };
  function tap(c, b) {
    if (over) return;
    if (c.sound && audio) audio.play(c.sound);
    wiggle(b);
    const k = picked.indexOf(c.id);
    if (k >= 0) { if (need > 1) picked.splice(k, 1); }
    else if (picked.length < need) picked.push(c.id);
    else return;   // the row is full: put one back first
    render();
    if (need === 1) { over = true; for (const x of btns) x.disabled = true; setTimeout(() => { root.remove(); onDone({ kind: 'cast', ids: picked.slice() }); }, reduced ? 200 : 650); }
  }
  go.addEventListener('click', (ev) => { ev.stopPropagation(); if (audio) audio.play('pick'); finish(); });
  // The cards fill the room left for them, as big as they can be with every one in view.
  const place = () => {
    const W = field.clientWidth, H = field.clientHeight, n = cards.length, gap = 12, nameH = 34; if (!W || !H) return;
    const ratio = wide ? 10 / 16 : 1;
    let best = { cols: 1, size: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols), w = (W - gap * (cols - 1)) / cols, h = (H - gap * (rows - 1)) / rows;
      const imgW = Math.min(w - 12, (h - nameH - 12) / ratio); if (imgW > best.size) best = { cols, size: imgW };
    }
    field.style.setProperty('--cols', String(best.cols)); field.style.setProperty('--img', `${Math.max(48, Math.floor(best.size))}px`); field.style.setProperty('--ratio', String(ratio));
  };
  const onResize = () => requestAnimationFrame(place);
  window.addEventListener('resize', onResize);
  requestAnimationFrame(() => { place(); render(); (btns[0] || go).focus({ preventScroll: true }); });
  return {
    el: root,
    destroy() { window.removeEventListener('resize', onResize); root.remove(); },
    state: () => ({ kind: 'cast', picked: picked.slice(), need, cards: cards.length, cols: Number(field.style.getPropertyValue('--cols')) || 0, img: parseInt(field.style.getPropertyValue('--img'), 10) || 0 }),
  };
}
