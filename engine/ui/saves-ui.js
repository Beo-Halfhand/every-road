// The Chapters screen, the save slots and the "Start over" check.
// Sheets drawn on demand. They decide nothing: every action is a callback into main.js.
//
//   chapters(list, { dev, onPick, onClose })   list: [{ id, n, title, state: 'finished'|'current'|'next'|'locked', scenes }]
//   saves(slots, { onPlay, onRename, onClear, onClose })   slots: [{ slot, name, summary, active, empty }]
//   startOver({ name, summary, emptySlot }, { onReplay, onEmptySlot, onWipe, onKeep })
//   notice(title, lines, { go, onGo, onBack })  a short "before you start" card (the story's own road, a side trip)
export function createSavesUi({ app }) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const btn = (cls, text, fn, id) => { const b = el('button', cls, text); b.type = 'button'; if (id) b.id = id; b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); return b; };
  let sheet = null, onCloseNow = null;
  function open(id, title, build, onClose) {
    close(); onCloseNow = onClose || null;
    sheet = el('section', 'sheet listsheet'); sheet.id = id; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', title);
    const card = el('div', 'sheet-card'); card.append(el('h2', '', title));
    const body = el('div', 'listpage'); build(body, card); card.append(body);
    sheet.append(card); sheet.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target === sheet) close(); });
    app.append(sheet); const f = sheet.querySelector('.listpage button:not([disabled]), .sheet-btn'); if (f) f.focus({ preventScroll: true });
  }
  function close() { if (!sheet) return; sheet.remove(); sheet = null; const f = onCloseNow; onCloseNow = null; if (f) f(); }
  const backBtn = (text = 'Back') => btn('sheet-btn primary', text, close, 'listClose');

  const LABEL = { finished: 'Finished', current: 'In progress', next: 'Next', locked: 'Locked' };
  function chapters(list, { dev = false, news = '', onPick, onScene, onRoute, onClose }) {
    open('chapters', 'Chapters', (body, card) => {
      if (news) body.append(el('p', 'listnote news', `What's new: ${news}`));
      if (__EVERY_ROAD_DEV__ && dev) body.append(el('p', 'listnote dev', 'Dev sandbox: every chapter is open, and nothing here touches a real save.'));
      for (const c of list) {
        const row = el('div', `chrow is-${c.state}`); row.dataset.ch = c.id;
        const head = el('div', 'chhead'); head.append(el('span', 'chnum', `Chapter ${c.n}`), el('span', 'chstate', dev && c.state === 'locked' ? 'Open in dev' : LABEL[c.state]));
        row.append(head, el('p', 'chtitle', c.title));
        const open = c.state !== 'locked' || dev;
        const what = c.state === 'finished' ? 'Replay as a side trip' : c.state === 'current' ? 'Continue' : c.state === 'next' ? 'Play' : dev ? 'Play from the start' : 'Finish the chapter before it first';
        const b = btn(`chgo${open ? '' : ' locked'}`, what, () => { if (open) onPick(c); }); b.disabled = !open; b.dataset.ch = c.id; row.append(b);
        if (__EVERY_ROAD_DEV__ && dev) {
          const pick = el('div', 'chscenes');
          const sel = el('select', 'chscene'); sel.setAttribute('aria-label', `Scene in Chapter ${c.n}`);
          c.scenes.forEach((s, i) => { const o = el('option', '', `Scene ${i + 1} · ${s.title}`); o.value = s.id; sel.append(o); });
          pick.append(sel, btn('chgo dev', 'Start at this scene', () => onScene(c, sel.value)), btn('chgo dev', 'Earlier choices…', () => onRoute(c, sel.value)));
          row.append(pick);
        }
        body.append(row);
      }
      body.append(el('p', 'listnote', dev ? 'Side trips and scene jumps play in the sandbox.' : 'A finished chapter can be replayed as a side trip: your saved run stays exactly as it is. Chapters after the one you are on stay locked until you reach them.'));
      card.append(backBtn());
    }, onClose);
  }

  function saves(slots, { onPlay, onRename, onClear, onClose }) {
    open('saves', 'Save slots', (body, card) => {
      for (const s of slots) {
        const row = el('div', `slotrow${s.active ? ' is-active' : ''}`); row.dataset.slot = String(s.slot);
        const name = el('input', 'slotname'); name.type = 'text'; name.value = s.name; name.maxLength = 32; name.setAttribute('aria-label', `Name of save slot ${s.slot}`);
        name.addEventListener('click', (ev) => ev.stopPropagation()); name.addEventListener('change', () => onRename(s.slot, name.value));
        name.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') name.blur(); ev.stopPropagation(); });
        row.append(el('p', 'slotmeta', s.active ? `Slot ${s.slot} · playing now` : `Slot ${s.slot}`), name, el('p', 'slotsum', s.summary));
        const two = el('div', 'slotbtns');
        two.append(btn('chgo', s.active ? 'Keep playing this one' : s.empty ? 'Start a run here' : 'Play this one', () => onPlay(s.slot)));
        if (!s.empty) {
          const clear = btn('chgo warn', 'Clear…', () => {
            if (clear.dataset.armed) { onClear(s.slot); return; }
            clear.dataset.armed = '1'; clear.textContent = `Clear ${s.name} for good`; clear.classList.add('armed');
          });
          two.append(clear);
        }
        row.append(two); body.append(row);
      }
      body.append(el('p', 'listnote', 'Each slot is its own run, kept on this device. Clearing one cannot be undone.'));
      card.append(backBtn());
    }, onClose);
  }

  function startOver({ name, summary, emptySlot }, { onReplay, onEmptySlot, onWipe, onKeep }) {
    open('startOver', 'Start over?', (body, card) => {
      body.append(el('p', 'listlead', `This clears ${name}: ${summary}. Nothing else on this device keeps a copy.`));
      body.append(el('p', 'listnote', 'If you only want to look back at a chapter, replay it as a side trip instead. Your run stays as it is.'));
      body.append(btn('chgo', 'Replay a chapter instead', onReplay, 'soReplay'));
      if (emptySlot) body.append(btn('chgo', `Start fresh in ${emptySlot.name} (empty)`, () => onEmptySlot(emptySlot.slot), 'soEmpty'));
      const wipe = btn('chgo warn', `Clear ${name} and start over`, () => onWipe(), 'soWipe'); body.append(wipe);
      card.append(btn('sheet-btn primary', 'Keep my run', () => { close(); if (onKeep) onKeep(); }, 'soKeep'));
    });
  }

  function notice(title, lines, { go = 'Start', onGo, back = 'Back', onBack }) {
    open('notice', title, (body, card) => {
      for (const l of lines) body.append(el('p', l.cls || 'listlead', l.text));
      const two = el('div', 'sheet-two');
      two.append(btn('sheet-btn primary', go, () => { close(); onGo(); }, 'noticeGo'), btn('sheet-btn', back, () => { close(); if (onBack) onBack(); }, 'noticeBack'));
      card.append(two);
    });
  }
  return { chapters, saves, startOver, notice, close, isOpen: () => !!sheet };
}
