// The dev tools. Preview builds only: main.js loads this behind __EVERY_ROAD_DEV__, which the build sets
// to false for any public build, so none of it is shipped there. Everything here plays in the DEV SANDBOX slot and
// never reads from or writes to a player's real run except to offer its picks as a starting route.
//   strip(events)   after each pick: which values it set or added (from the event's own effects)
//   flags(vars)     every value the run holds now
//   route(target, { points, picked, onStart })   the earlier choices, each one toggled, then start at a scene
//   screen(id)      the screen ID in the dev bar: chapter·scene·screen, e.g. "1·2·4"
//   note(text)      one line in the strip (what a press-and-hold saw: which input, when it was let go)
//   sheet(id, title, build)   a dev sheet (the Test map and the Journal: dev-play.js fills them)
// The dev bar sits at the foot of the screen, where it stays through countdowns: Back (one screen at a time, as
// often as you like, choices included), the screen ID, the Test map, the Journal, and (with the agent seat) the
// shared play Log.
export function createDevUi({ app, tools, onFlags, onBack, onTestMap, onJournal, onLog = null, chapters = [], onChapter = null }) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const strip = el('div', 'devstrip'); strip.setAttribute('aria-live', 'polite'); strip.hidden = true; app.append(strip);
  app.classList.add('devbar-on');
  const bar = el('div', 'devbar'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Dev tools');
  const backBtn = el('button', 'devbar-btn', '◀ Back'); backBtn.type = 'button'; backBtn.id = 'devBack'; backBtn.setAttribute('aria-label', 'Back one screen (dev)'); backBtn.disabled = true;
  backBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onBack(); });
  const tag = el('p', 'devtag', 'DEV '); tag.title = 'DEV SANDBOX: nothing here touches a real save'; const shot = el('span', 'devshot'); shot.id = 'devShot'; tag.append(shot);
  const mapBtn = el('button', 'devbar-btn', 'Test map'); mapBtn.type = 'button'; mapBtn.id = 'devTestMap';
  mapBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onTestMap(); });
  const jBtn = el('button', 'devbar-btn', 'Journal'); jBtn.type = 'button'; jBtn.id = 'devJournal';
  jBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onJournal(); });
  // The chapter picker (0.0.33, from a sister game: the preview opens in dev, with a chapter bar): every chapter the
  // build carries, drafts included; picking one opens its first screen in the sandbox. A native list, so it fits a phone.
  const chPick = el('select', 'devbar-btn devbar-ch'); chPick.id = 'devChapter'; chPick.setAttribute('aria-label', 'Go to a chapter (dev)');
  chPick.append(Object.assign(el('option', '', 'Ch'), { value: '' }));
  for (const c of chapters) { const o = el('option', '', `${c.n} · ${c.title}`); o.value = String(c.n); chPick.append(o); }
  chPick.addEventListener('change', () => { const n = Number(chPick.value); chPick.value = ''; if (n && onChapter) onChapter(n); });
  bar.append(backBtn, ...(chapters.length > 1 && onChapter ? [chPick] : []), tag, mapBtn, jBtn);
  if (onLog) { const lBtn = el('button', 'devbar-btn', 'Log'); lBtn.type = 'button'; lBtn.id = 'devLog'; lBtn.title = 'The shared play log (with the agent seat)'; lBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onLog(); }); bar.append(lBtn); }
  for (const name of ['click', 'pointerdown']) bar.addEventListener(name, (ev) => ev.stopPropagation());
  app.append(bar);
  const b = el('button', 'tool dev', 'Flags'); b.type = 'button'; b.id = 'devBtn'; b.addEventListener('click', (ev) => { ev.stopPropagation(); onFlags(); }); tools.prepend(b);
  let timer = 0, sheet = null;
  const fmt = (e) => ('set' in e ? `${e.set} = ${JSON.stringify(e.to)}` : `${e.add} ${e.by >= 0 ? '+' : '−'}${Math.abs(e.by)}`);
  function showEvents(events) {
    const lines = [];
    for (const ev of events || []) {
      if (!ev.effects || !ev.effects.length || ev.type === 'chapter.start') continue;
      lines.push(`${ev.ch} · ${ev.point || ev.type}${ev.id ? ' → ' + ev.id : ''}: ${ev.effects.map(fmt).join(', ')}`);
    }
    if (!lines.length) return;
    for (const d of [...strip.children]) if (d !== noteEl) d.remove();
    for (const l of lines) strip.prepend(el('div', '', l)); strip.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { for (const d of [...strip.children]) if (d !== noteEl) d.remove(); if (!strip.children.length) strip.hidden = true; }, 9000);
  }
  // One line, kept apart from the picks' lines: it replaces the last note and stays a while.
  let noteEl = null, noteTimer = 0;
  function note(text) {
    if (!noteEl) { noteEl = el('div', 'devnote'); }
    noteEl.textContent = text; if (!noteEl.isConnected) strip.append(noteEl); strip.hidden = false;
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { if (noteEl) noteEl.remove(); if (!strip.children.length) strip.hidden = true; }, 12000);
  }
  function open(id, title, build) {
    close();
    sheet = el('section', 'sheet listsheet devsheet'); sheet.id = id; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', title);
    const card = el('div', 'sheet-card'); card.append(el('h2', '', title)); const body = el('div', 'listpage'); build(body, card); card.append(body);
    sheet.append(card); sheet.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target === sheet) close(); }); app.append(sheet);
  }
  function close() { if (sheet) { sheet.remove(); sheet = null; } }
  const closeBtn = () => { const c = el('button', 'sheet-btn primary', 'Back'); c.type = 'button'; c.id = 'devClose'; c.addEventListener('click', close); return c; };
  function flags(vars, picks) {
    open('devFlags', 'Flags (dev)', (body, card) => {
      if (picks.length) { body.append(el('p', 'rechead', 'Picks in this run')); body.append(el('p', 'devmono', picks.join(' › '))); }
      body.append(el('p', 'rechead', 'Every value the run holds'));
      for (const [k, v] of Object.entries(vars).sort(([a], [b2]) => a.localeCompare(b2))) body.append(el('p', 'devmono', `${k} = ${JSON.stringify(v)}`));
      card.append(closeBtn());
    });
  }
  // points: [{ ch, n, id, title, road, options: [{ id, label, hidden }] }]   picked: { "ch1:door": "open", … }
  function route(target, { points, picked, onStart }) {
    open('devRoute', `Route into Chapter ${target.n}`, (body, card) => {
      body.append(el('p', 'listnote dev', `Every earlier choice, set as you like, then Chapter ${target.n} from ${target.sceneTitle}. A choice that its road never reaches is skipped. A full-screen mini-game takes its first plain move.`));
      const sels = []; let ch = '';
      for (const p of points) {
        if (p.ch !== ch) { ch = p.ch; body.append(el('p', 'rechead', `Chapter ${p.n}`)); }
        const row = el('label', 'devrow'); row.append(el('span', '', p.title));
        const sel = el('select', 'chscene'); sel.dataset.key = `${p.ch}:${p.id}`;
        for (const o of p.options) { const op = el('option', '', `${o.label}${o.id === p.road ? ' (your road)' : ''}${o.hidden ? ' (if you wait)' : ''}`); op.value = o.id; sel.append(op); }
        sel.value = picked[`${p.ch}:${p.id}`] || p.road || (p.options[0] && p.options[0].id) || '';
        row.append(sel); body.append(row); sels.push(sel);
      }
      const go = el('button', 'sheet-btn primary', `Start Chapter ${target.n} at ${target.sceneTitle}`); go.type = 'button'; go.id = 'devGo';
      go.addEventListener('click', () => { const prefs = {}; for (const s of sels) prefs[s.dataset.key] = s.value; close(); onStart(prefs); });
      const back = el('button', 'sheet-btn', 'Back'); back.type = 'button'; back.addEventListener('click', close);
      const two = el('div', 'sheet-two'); two.append(go, back); card.append(two);
    });
  }
  const sheetFor = (id, title, build) => open(id, title, (body, card) => { build(body); card.append(closeBtn()); });
  return { showEvents, flags, route, close, isOpen: () => !!sheet, note, sheet: sheetFor, screen: (id) => { shot.textContent = id || ''; }, canGoBack: (on) => { backBtn.disabled = !on; } };
}
