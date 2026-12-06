// The agent seat on the person's screen (a playtest, 2026-11-15: "play a chapter together"; 2026-11-16: "the agent has
// to be IN the game with me, live, in its own window"). Preview builds only, and only when the story turns agents on:
// main.js makes this only then, so a public build has none of it.
//
//   Settings > Agent seat: pick one of two seats, show a code, give the code to your agent (any agent that can make
//   an HTTP call: the door is at /agent/v1, and /agent/ says how). The run is handed to the Worker, which holds it
//   and re-plays every move (engine/agents/door.js, worker/agents.js).
//   Co-op          you play; your agent plays along in its window: it sees what you did, says what it thinks, answers
//                  you, and advises at every choice and game. You decide.
//   Agent drives   your agent plays your run and says why in its window; your screen follows it.
//
// The agent window: a panel of its own under the story, with the agent's own name on it, there on every screen while
// an agent is seated, on a phone and on a desktop. It is never laid over the story: the story's panel ends where it
// begins. It shows the newest thing (the advice at a choice, a line the agent said, "is thinking…"); a tap opens
// everything said so far, a box to ask it something, and Take the seat back. It shows only what the agent sent, and
// only what it sent on this screen: a new screen starts clean (the earlier lines are a tap away).
//
// Nudge (a playtest, 2026-11-16: the person reads faster than the agent, and wants it on demand): the button beside the window,
// "Nudge <name>", asks "what do you think?" now. The agent's waiting request is answered at once with the nudge in
// it, and the window says "<name> is thinking…" until it says or advises (NUDGE_MS at most). A question typed in the
// opened window does the same, with the question's words.
//
// Live, both ways. Nothing here polls: the screen keeps one request open to the held run (follow, wait=1) and is
// answered the moment the agent says, advises, points or moves; every move the person makes goes to the held run at
// once, which wakes the agent's own waiting request. At a choice in co-op, with the agent there, the screen shows
// "<name> is thinking…" for up to HOLD_MS, or until the advice lands, and a countdown starts only after that; the
// person can choose at any moment. Advice is shown only once the options are up and the words above them are out.
// HOLD_MS is ten seconds (a joint play, 2026-11-16: an agent in a chat takes five to ten seconds a step, and four
// was gone before its advice came). "Wait for <name> at choices", in the opened window, holds much longer (WAIT_MS):
// until the advice lands. Either way a tap on an option goes through at once.
//
// Last heard, and a new code (a playtest, 2026-11-16: the agent lost its key when the page it ran in changed, and the
// window still showed it as seated). The window's top line says when the agent last called ("last heard 2 min ago"),
// so a seat that looks taken but has gone quiet shows. The opened window has "New code for <name>": a fresh pairing
// code for the same seat, without taking the seat back; the next pair replaces the old key.
// The choice map opens over the story while an agent is seated (main.js), so the seat, this window and the agent's
// connection stay as they are; the agent is told the person is looking at the map (where()).
//
// Chat agents (a joint play, 2026-11-17: an agent that only looks when its person writes to it looked dropped while the
// person read). The seat is kept while the agent's key is good, however quiet it is; the window says "<name> is still
// seated (last heard 12 min ago)", a nudge or a question waits for it, and the hand-off is open to it ("takes it when it
// next checks in"). The seat ends only when the person takes it back, the agent leaves, a new code is used, or it has said
// nothing for thirty minutes; Settings then says why, until a new seat.
// Hold for a chat agent (a co-play, 2026-11-18: a nudge and a hand-off reached a chat agent a screen late, because it only
// runs when its person types). The door says whether the agent is a chat agent (declared at pairing, or never held a
// wait). A nudge or a hand-off to one that is not listening right now holds the screen: the window shows "Waiting for
// <name>: tell it in your chat", a button that copies a short line to paste into that chat, and Skip. Continue, the
// options and the countdown wait until the agent's line, advice or move for this screen, or Skip. A choice whose clock
// is already running is never held (the clock is the story's). A late line or advice, about a screen the person has
// left, shows as "about 5·1·4: …" and never releases a hold on another screen.
//
// Between turns (2026-11-18): a chat agent that is still seated is not shown as away. The door says when the
// agent's last call was a plain look (agent.turns: no held wait, no stream, no webhook); then, once it no longer counts
// as listening, the dot stays solid (no glow) and the top line says "between turns · last heard 12 min ago". An agent
// whose last call was a held wait and that has stopped calling still shows away (a hollow dot): that one has dropped.
//
// Out-of-date answers (2026-11-17: Back and Continue with an agent seated flipped the screens back and forth): a counter
// goes up the moment a move or a step back is sent. An answer about the held run that was asked for before the latest
// move is a press out of date, and is dropped and asked again; a reply to a move is used only if nothing was sent after it.
//
// A hand-off ("Let <name> roll"): at a choice with no clock on it, a button under the options gives the agent that
// one choice. It is a move in the log like any other (engine/core/seats.js); the agent's waiting request is answered
// with it, the agent acts, and this screen follows: the die tumbles for its throw. The person may still take the
// choice themselves while they wait.
//
// How the screen stays the run the Worker holds: every move the person makes is sent with where it left their screen
// (then); if the held run does not stand there too, or refuses the move, the screen re-plays the held run's log
// through the same engine. Going back (dev Back, a restart) takes the held run back with it (rewind). The log is the
// truth, as everywhere else; nothing is patched. Walk away and come back (the same browser): the seat is still there
// for seven days from the last move, and so is the shared play log.
import { createInPageAgent, stubBrain } from '../agents/in-page.js';

export const HOLD_MS = 10000;
export const WAIT_MS = 60000;    // with "Wait for <name> at choices" on: until its advice lands, this long at most
export const NUDGE_MS = 20000;   // after a nudge or a question: how long the window says "thinking…" with no answer
const LS = (game, slot) => `${game}-seat-${slot}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const titled = (n) => String(n || '').replace(/(^|[-_ ])([a-z])/g, (m, a, b) => (a ? ' ' : '') + b.toUpperCase());   // "scout" is shown as "Scout"

export function createSeatUi({ app, panel, settingsCard, store, game: GAME, getGame, getSlot, canSeat, rebuild, onSeatChange = () => {}, onHold = () => {}, title = () => '', inPage = false, closeSettings = () => {}, dev = false, screenId = () => '', adviceOk = () => true, onPoint = () => {}, onNew = () => {}, onLayout = () => {}, onAgentMove = async () => {}, holdMs = HOLD_MS }) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let sess = null;            // { run, key, active, seat }
  let known = null;           // where the held run stands, as last heard: { total, cursor }
  // moves: how many moves of the person's have been sent (or a step back), counted the moment they are made.
  let moves = 0;
  // How the last seat ended, said once in its place (the agent left, or went quiet too long): Settings shows it until a new seat.
  let endedNote = '';
  let quietMin = 30;
  const ENDED_WORDS = (e) => (e.why === 'left' ? `${titled(e.agent)} left the seat` : e.why === 'quiet' ? `${titled(e.agent)} was let go after ${quietMin} minutes with no word` : e.why === 'code' ? 'a new code was used' : '');
  let pending = Promise.resolve(), inFlight = 0, applying = false, sheet = null, advice = null, lastV = 0, resync = false;
  let settled = true;   // false from a page load with a seat until the held run has first been heard from
  let rev = 0, loopId = 0, following = false, ctrl = null, says = [], agentLive = false, thinking = null, pointed = '', pointNote = 0, winSheet = null, heardN = -1;
  let handed = '';   // the choice point handed to the agent, while it has it
  let heard = null, waitingNow = false, turnsNow = false, chatNow = false, fresh = null, tick = 0;
  let hold = null;     // the screen held for a chat agent: { kind: 'nudge' | 'handoff', screen, n (the last line seen when it began), arm (a countdown that waits for it) }
  let clockOn = false; // a countdown is running on the choice up now: never held   // heard: when the agent last called (ms, this device's clock; null: not known); fresh: a new code on show ({ code, expires, at })
  const ago = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 8 ? 'just now' : s < 90 ? `${s} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
  const heardLine = () => (waitingNow ? 'listening now' : heard === null ? 'not heard from yet' : `last heard ${ago(Date.now() - heard)}`);
  const between = () => !agentLive && turnsNow;   // a chat agent, still seated, between its turns
  const topLine = () => (between() ? `between turns · ${heardLine()}` : heardLine());
  // "Wait for <name> at choices": the person's own setting, kept on this device, and told to the held run so the agent knows.
  const WAIT_KEY = `${GAME}-seat-wait`;
  let waits = false; try { waits = store.get(WAIT_KEY) === 'on'; } catch (e) { /* no storage: off */ }
  let waitsTold = null;
  function tellWaits() { if (!seated() || waitsTold === `${sess.run}:${waits}`) return; waitsTold = `${sess.run}:${waits}`; const run = sess.run; pending = pending.then(() => (sess && sess.run === run ? call('POST', `${R()}/wait`, { on: waits }).catch(() => {}) : null)); }
  function setWaits(on) { waits = !!on; try { store.set(WAIT_KEY, waits ? 'on' : 'off'); } catch (e) { /* kept for this visit only */ } tellWaits(); draw(); }
  const load = () => { try { const s = store.get(LS(GAME, getSlot())); return s && s.run && s.key ? s : null; } catch (e) { return null; } };
  const keep = () => { if (sess) store.set(LS(GAME, getSlot()), sess); else store.del(LS(GAME, getSlot())); };
  async function call(method, path, body, withKey = true, signal) {
    const headers = { 'content-type': 'application/json' }; if (withKey && sess && sess.key) headers['x-player-key'] = sess.key;
    const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal });
    let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ }
    return { status: r.status, body: j };
  }
  const R = () => `/agent/v1/runs/${sess.run}`;
  // A side trip (a chapter replayed, never stored) is played without the agent: the seat pauses (its window goes, nothing
  // is sent, nothing is followed) and the agent stays seated in the saved run (0.0.30, found in another game first: with an agent in,
  // Replay Chapter N bounced back to the chapter's end, because the seat followed its held run over the side trip).
  let paused = false;
  let pendingUntil = 0;   // a code or a link is out until then: the page follows the run for the pair, sheet open or not
  const seated = () => !!(sess && sess.active && sess.seat) && !paused;
  const mode = () => (seated() ? sess.seat.mode : '');
  const lead = () => (seated() && sess.seat.mode === 'together' ? sess.seat.lead || 'human' : '');
  const name = () => (seated() ? titled(sess.seat.agent) : '');
  const coop = () => lead() === 'human';
  // A chat agent that is not listening right now: a nudge or a hand-off to it holds the screen until it answers, or Skip.
  const chatty = () => seated() && chatNow && !waitingNow;
  function pasteLine() {
    const t = title(), at = hold ? hold.screen : screenId(), where = `${t ? `${t}, ` : ''}screen ${at}`;
    return hold && hold.kind === 'handoff' ? `Your turn: I handed you the choice on my screen (${where}). Look at my screen and take it.` : `Your turn: look at my screen (${where}) and tell me what you think.`;
  }
  function startHold(kind) {
    if (!chatty() || (clockOn && kind === 'nudge')) return false;
    const arm = thinking && thinking.arm && !thinking.asked ? thinking.arm : null;   // a countdown that was waiting for advice now waits for the agent
    if (thinking) { clearTimeout(thinking.t); thinking = null; }
    hold = { kind, screen: screenId(), n: heardN, arm };
    copyBtn.textContent = 'Copy a line for your chat';
    try { onHold(true); } catch (e) { /* main.js's */ }
    draw(); return true;
  }
  function endHold(why) {
    if (!hold) return; const h = hold; hold = null;
    try { onHold(false); } catch (e) { /* main.js's */ }
    if (dev) { try { (window.__seatHolds = window.__seatHolds || []).push({ kind: h.kind, screen: h.screen, why }); } catch (e) { /* the checks' log only */ } }
    draw(); if (h.arm) h.arm();
  }

  // ── The agent window ──
  const win = el('aside', 'agentwin'); win.id = 'agentwin'; win.hidden = true;
  const main = el('button', 'aw-main'); main.type = 'button'; main.id = 'awMain'; main.setAttribute('aria-haspopup', 'dialog');
  const head = el('span', 'aw-head'); const dot = el('span', 'aw-dot'); dot.setAttribute('aria-hidden', 'true');
  const nameEl = el('span', 'aw-name'); nameEl.id = 'awName'; const modeEl = el('span', 'aw-mode'); modeEl.id = 'awMode'; const more = el('span', 'aw-more', 'Reply ›'); more.setAttribute('aria-hidden', 'true');
  head.append(dot, nameEl, modeEl, more);
  const feed = el('span', 'aw-feed'); feed.id = 'awFeed';
  main.append(head, feed);
  const nudgeBtn = el('button', 'aw-nudge'); nudgeBtn.type = 'button'; nudgeBtn.id = 'awNudge'; const nudgeName = el('b', '');
  nudgeBtn.append(el('span', '', 'Nudge'), nudgeName);
  nudgeBtn.addEventListener('click', (ev) => { ev.stopPropagation(); nudge(); });
  win.append(main, nudgeBtn);
  const holdBar = el('div', 'aw-hold'); holdBar.id = 'awHold'; holdBar.setAttribute('role', 'status');
  const holdWords = el('p', 'aw-hold-words'); holdWords.id = 'awHoldWords';
  const holdBtns = el('div', 'aw-hold-btns');
  const copyBtn = el('button', 'aw-hold-copy', 'Copy a line for your chat'); copyBtn.type = 'button'; copyBtn.id = 'awHoldCopy';
  const skipBtn = el('button', 'aw-hold-skip', 'Skip'); skipBtn.type = 'button'; skipBtn.id = 'awHoldSkip';
  holdBtns.append(copyBtn, skipBtn); holdBar.append(holdWords, holdBtns); win.append(holdBar);
  copyBtn.addEventListener('click', async (ev) => {
    ev.stopPropagation(); if (!hold) return; const text = pasteLine();
    let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
    copyBtn.textContent = ok ? 'Copied: paste it in your chat' : 'Copy this:'; if (!ok) holdWords.textContent = text;
    live.textContent = ok ? 'Copied. Paste it in your chat.' : text;
  });
  skipBtn.addEventListener('click', (ev) => { ev.stopPropagation(); endHold('skip'); });
  const live = el('p', 'aw-sr'); live.setAttribute('aria-live', 'polite'); win.append(live);   // read out; the window itself is a button
  main.addEventListener('click', (ev) => { ev.stopPropagation(); openWindow(); });
  win.addEventListener('click', (ev) => ev.stopPropagation());
  app.append(win);
  const choicesEl = panel.querySelector('#choices');
  let choiceNow = null;
  const adviceShown = () => !!(seated() && choiceNow && advice && advice.from !== 'player' && adviceOk());
  const adviceWords = () => { const a = advice.action || {}; const opt = (choiceNow.choices || []).find((c) => c.id === a.id); return (a.type === 'choose' && opt ? opt.text : advice.label) || (a.type === 'wait' ? 'Let the time run out' : a.type === 'play' ? 'Play it' : a.id || ''); };
  const lateWords = (s) => (s.late && s.screen ? `about ${s.screen}: ${s.text}` : s.text);   // a late line keeps its place
  function line(s) { const p = el('span', `aw-line${s.from === 'player' ? ' you' : ''}${s.late ? ' late' : ''}`); p.append(el('b', '', s.from === 'player' ? 'You' : name()), document.createTextNode(` ${lateWords(s)}`)); return p; }
  function adviceBox() {
    const a = advice.action || {}; const box = el('span', 'aw-advice'); box.id = 'seatAdvice';
    box.append(el('span', 'aw-k', a.type === 'choose' ? `${name()} would pick` : `${name()} would`), el('b', 'aw-pick', adviceWords()));
    if (advice.why) box.append(el('i', 'aw-why', advice.why));
    return box;
  }
  let lastDrawn = '', lastScreen = '';
  function draw() {
    const on = seated(); win.hidden = !on; app.classList.toggle('seated', on); app.dataset.seat = mode() + (lead() ? '-' + lead() : '');
    if (!on) { if (hold) { hold = null; win.classList.remove('holding'); try { onHold(false); } catch (e) { /* main.js's */ } } markAdvised(); markHanded(); onLayout(); return; }
    nameEl.textContent = nudgeName.textContent = name(); win.setAttribute('aria-label', `${name()}, your agent`); nudgeBtn.setAttribute('aria-label', `Nudge ${name()}: ask what it thinks now`);
    // The top line: what the seat is, while the agent is listening; when it last called, once it is not.
    modeEl.textContent = !waitingNow ? topLine() : mode() === 'watch' ? 'is playing · you watch' : lead() === 'agent' ? 'decides the choices' : 'with you · you decide';
    modeEl.dataset.heard = heardLine();
    if (!tick) tick = setInterval(() => { if (seated()) { if (!hold) modeEl.textContent = !waitingNow ? topLine() : modeEl.textContent; modeEl.dataset.heard = heardLine(); const hl = winSheet && winSheet.querySelector('#awHeard'); if (hl) hl.textContent = `${name()}: ${heardLine()}.`; } }, 5000);
    win.classList.toggle('away', !agentLive && !between()); win.classList.toggle('turns', between());
    win.classList.toggle('holding', !!hold);
    if (hold) { holdWords.textContent = `Waiting for ${name()}: tell it in your chat.`; holdWords.title = hold.kind === 'handoff' ? `This choice is ${name()}'s to take, or Skip and choose it yourself.` : `Continue waits for ${name()}, or Skip.`; modeEl.textContent = hold.kind === 'handoff' ? 'has this choice' : 'nudged'; }
    feed.textContent = ''; let key = '';
    if (adviceShown()) { feed.append(adviceBox()); key = `a:${advice.at}:${adviceWords()}`; }
    else if (thinking && thinking.asked && !agentLive) { const t = el('span', 'aw-line hint', `Nudged. ${name()} checks in when it can (${heardLine()}); it sees the nudge then.`); t.id = 'awThinking'; feed.append(t); key = 'nudged-away'; }
    else if (handed && choiceNow) { const t = el('span', 'aw-think', `${name()} has this one`); t.id = 'awThinking'; t.append(el('span', 'aw-dots', '…')); feed.append(t); key = 'handed'; }
    else if (thinking) { const t = el('span', 'aw-think', `${name()} is thinking`); t.id = 'awThinking'; t.append(el('span', 'aw-dots', '…')); feed.append(t); key = 'thinking'; }
    else if (pointNote) { feed.append(el('span', 'aw-line', `${name()} is pointing at something on the picture.`)); key = `p:${pointNote}`; }
    const room = !key ? 2 : adviceShown() && advice.why ? 0 : 1;   // the window has three lines: advice with its reason fills them; otherwise the newest line goes under it, or the last two alone
    // Only what was said on this screen: a new screen starts clean, so nothing reads as being about a screen it was not.
    const here = screenId() || lastScreen; lastScreen = here;
    const tail = room ? says.filter((x) => !x.screen || !here || x.screen === here || (x.late && x.on === here)).slice(-room) : []; for (const s of tail) feed.append(line(s)); if (tail.length) key += `|s:${tail[tail.length - 1].n}`;
    if (!feed.childNodes.length) feed.append(el('span', 'aw-line hint', !agentLive ? (between() ? `${name()} is still seated, between turns (${heardLine()}). It sees where you are, and anything you said, when it next checks in.` : `${name()} is still seated (${heardLine()}). It sees where you are, and anything you said, when it next checks in.`) : says.length ? `Nothing from ${name()} on this screen. Nudge it, or tap here for what it said before.` : mode() === 'watch' ? `${name()} is playing your run. What it says shows here.` : `${name()} sees your screen. What it says shows here, and its advice at each choice. Nudge it when you want its view.`));
    if (key && key !== lastDrawn) { win.classList.remove('new'); void win.offsetWidth; win.classList.add('new'); const newest = feed.lastChild; live.textContent = newest ? newest.textContent : ''; }
    lastDrawn = key;
    markAdvised(); markHanded(); if (winSheet) fillWindow(); onLayout();
  }
  // The hand-off button under the options (main.js draws it, with what handOffLabel says): once handed, it says who has it.
  function markHanded() {
    const b = choicesEl && choicesEl.querySelector('.handoff'); if (!b) return;
    const has = !!handed && seated(); b.classList.toggle('handed', has); b.disabled = has || !seated();
    const words = b.querySelector('.handoff-words'); if (words) words.textContent = has ? `${name()} has this one…` : b.dataset.label || '';
    const small = b.querySelector('small'); if (small) small.textContent = has ? (hold ? 'or Skip, and choose it yourself' : 'or choose it yourself') : !agentLive ? `${name()} takes it when it next checks in` : 'one tap: this one choice is theirs';
  }
  // The advised option carries a small mark of its own, so the advice is on the options it is about.
  function markAdvised() {
    const id = adviceShown() && (advice.action || {}).type === 'choose' ? advice.action.id : '';
    for (const b of choicesEl ? choicesEl.querySelectorAll('.choice') : []) { const hit = !!id && b.dataset.id === id; b.classList.toggle('advised', hit); if (hit) b.dataset.advisor = `${name()}'s pick`; else delete b.dataset.advisor; }
    const start = choicesEl && choicesEl.querySelector('.choice.start'); if (start) { const hit = adviceShown() && (advice.action || {}).type === 'play'; start.classList.toggle('advised', hit); if (hit) start.dataset.advisor = `${name()}: ${adviceWords()}`; else delete start.dataset.advisor; }
  }

  // The window, opened: everything said so far, a box to answer in, and Take the seat back.
  function closeWindow() { if (winSheet) { winSheet.remove(); winSheet = null; } }
  function fillWindow() {
    const body = winSheet.querySelector('.aw-all'); const atEnd = body.scrollHeight - body.scrollTop - body.clientHeight < 40; body.textContent = '';
    if (!says.length && !adviceShown()) body.append(el('p', 'listnote', mode() === 'watch' ? `${name()} is playing your run. What it says will show here.` : `Nothing said yet. ${name()} sees every screen you reach. Ask it something.`));
    let at = '';
    for (const s of says) { if (s.screen && s.screen !== at) { at = s.screen; body.append(el('p', 'aw-at', at)); } const p = el('p', `aw-line${s.from === 'player' ? ' you' : ''}`); p.append(el('b', '', s.from === 'player' ? 'You' : name()), document.createTextNode(` ${lateWords(s)}`)); body.append(p); }
    if (adviceShown()) { const b = adviceBox(); b.removeAttribute('id'); const w = el('p', 'aw-line'); w.append(b); body.append(w); }
    if (atEnd) body.scrollTop = body.scrollHeight;
  }
  function openWindow() {
    if (!seated()) return; closeWindow();
    winSheet = el('section', 'sheet listsheet awsheet'); winSheet.id = 'agentSheet'; winSheet.setAttribute('role', 'dialog'); winSheet.setAttribute('aria-modal', 'true'); winSheet.setAttribute('aria-label', `${name()}, your agent`);
    const card = el('div', 'sheet-card'); card.append(el('h2', '', name()));
    card.append(el('p', 'listnote', mode() === 'watch' ? 'Agent drives: it plays your run, and you watch.' : 'Co-op: you play and decide; it plays along.'));
    const body = el('div', 'listpage aw-all'); body.setAttribute('role', 'log'); card.append(body);
    const form = el('form', 'seatlog-form'); const inp = el('input', 'seatlog-in'); inp.type = 'text'; inp.maxLength = 280; inp.id = 'awReply'; inp.placeholder = `Ask ${name()} something`; inp.setAttribute('aria-label', `Ask ${name()} something`); inp.autocomplete = 'off';
    const send = el('button', 'sheet-btn', 'Ask'); send.type = 'submit'; send.id = 'awSend'; form.append(inp, send); card.append(form);
    const nb = el('button', 'sheet-btn aw-nudge-wide', `Nudge ${name()}: what do you think?`); nb.type = 'button'; nb.id = 'awNudgeWide'; nb.addEventListener('click', () => { closeWindow(); nudge(); }); card.append(nb);
    if (coop()) {   // the person's own setting: a choice waits for the agent's advice, not just ten seconds
      const wr = el('div', 'sheet-row aw-wait'); const wl = el('span', '', `Wait for ${name()} at choices`); const wb = el('button', 'sheet-link'); wb.type = 'button'; wb.id = 'awWait'; wb.setAttribute('role', 'switch');
      const show = () => { wb.textContent = waits ? 'On' : 'Off'; wb.setAttribute('aria-checked', String(waits)); wn.textContent = waits ? `A choice holds until ${name()} advises (a minute at most). You can still choose at any moment.` : `A choice holds about ${Math.round(holdMs / 1000)} seconds for ${name()}'s advice, then goes on.`; };
      const wn = el('p', 'listnote aw-waitnote'); wb.addEventListener('click', () => { setWaits(!waits); show(); }); wr.append(wl, wb); card.append(wr, wn); show();
    }
    // When it last called, and a new code for the same seat (the agent lost its key, or a new session of it is taking over).
    const hl = el('p', 'listnote aw-heard', `${name()}: ${heardLine()}.`); hl.id = 'awHeard'; card.append(hl);
    const nc = el('button', 'sheet-btn aw-newcode', `New code for ${name()}`); nc.type = 'button'; nc.id = 'awNewCode'; const ncOut = el('div', 'aw-newcode-out'); ncOut.id = 'awNewCodeOut'; ncOut.hidden = true;
    const showFresh = () => { if (!fresh) { ncOut.hidden = true; return; } ncOut.textContent = ''; ncOut.hidden = false; const big = el('p', 'seat-code', fresh.code); big.id = 'awCode'; ncOut.append(el('p', 'listnote', `Give ${name()} this code. It works once, for ten minutes. The seat stays as it is; the new pairing takes the place of the old one.`), big, el('p', 'seat-mono', `POST ${location.origin}/agent/v1/pair  {"code":"${fresh.code}","agent":"${sess.seat.agent}"}`)); };
    nc.addEventListener('click', async () => {
      nc.disabled = true; const r = await call('POST', `${R()}/offer`, { seat: { mode: sess.seat.mode, ...(sess.seat.lead ? { lead: sess.seat.lead } : {}) } }).catch(() => null); nc.disabled = false;
      if (r && r.status === 201) { fresh = { code: r.body.code, expires: r.body.expires, at: Date.now() }; showFresh(); } else { ncOut.hidden = false; ncOut.textContent = 'No code just now. Try again in a moment.'; }
    });
    card.append(nc, ncOut); showFresh();
    const note = el('p', 'listnote warn'); note.hidden = true; card.append(note);
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault(); const text = inp.value.trim(); if (!text) return; send.disabled = true; note.hidden = true;
      const r = await call('POST', `${R()}/say`, { text }).catch(() => null); send.disabled = false;
      if (r && r.status === 201) { inp.value = ''; if (!says.some((s) => s.n === r.body.say.n)) says.push(r.body.say); asked(); const b = winSheet && winSheet.querySelector('.aw-all'); if (b) b.scrollTop = b.scrollHeight; }
      else { note.textContent = r && r.status === 429 ? 'A moment: one line at a time.' : 'That did not send. Try again.'; note.hidden = false; }
    });
    const back = el('button', 'sheet-btn warn', 'Take the seat back'); back.type = 'button'; back.id = 'seatBack'; back.addEventListener('click', () => { closeWindow(); takeBack(); });
    const c = el('button', 'sheet-btn primary', 'Back to the story'); c.type = 'button'; c.id = 'awClose'; c.addEventListener('click', closeWindow);
    const two = el('div', 'sheet-two'); two.append(c, back); card.append(two);
    winSheet.append(card); app.append(winSheet);
    winSheet.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target === winSheet) closeWindow(); });
    winSheet.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeWindow(); });
    fillWindow(); body.scrollTop = body.scrollHeight;
    if (window.matchMedia('(pointer: fine)').matches) inp.focus();
  }

  // ── Settings: a row that opens the seat sheet. It is always there on a build with agents on (a check holds it). ──
  const row = el('div', 'sheet-row'); row.id = 'seatRow';
  const label = el('span', '', 'Agent seat'); const open = el('button', 'sheet-link', 'Set up'); open.type = 'button'; open.id = 'setSeat';
  open.addEventListener('click', (ev) => { ev.stopPropagation(); closeSettings(); if (seated()) openWindow(); else openSheet(); });
  row.append(label, open);
  const before = settingsCard.querySelector('#restartRow'); if (before) before.parentNode.insertBefore(row, before); else (settingsCard.querySelector('.sheet-body') || settingsCard).append(row);
  function renderRow() { const ok = canSeat(); open.disabled = !ok; open.textContent = paused && sess && sess.active && sess.seat ? `${titled(sess.seat.agent)} waits in your saved run` : seated() ? `${name()} · seated` : ok ? (endedNote ? `Set up · ${endedNote}` : 'Set up') : 'Start the story first'; }

  // ── The sheet: pick a seat, show a code, wait for the agent ──
  function closeSheet() { if (sheet) { sheet.remove(); sheet = null; } }
  function openSheet() {
    closeSheet(); if (!canSeat()) return;
    sheet = el('section', 'sheet listsheet seatsheet'); sheet.id = 'seatSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Agent seat');
    const card = el('div', 'sheet-card'); card.append(el('h2', '', 'Agent seat'));
    const body = el('div', 'listpage'); card.append(body); sheet.append(card); app.append(sheet);
    sheet.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target === sheet) cancel(); });
    body.append(el('p', 'listnote', 'Let an AI agent into your run. It sees what you see and nothing more, and it talks to you in a window of its own under the story. Preview only.'));
    const seats = [['together', 'human', 'Co-op', 'You play. Your agent plays along in its window: it notices what you do, says what it thinks, and advises at every choice. You decide.'], ['watch', '', 'Agent drives', 'Your agent plays your run and says why in its window. You watch, screen by screen.']];
    let picked = seats[0];
    const list = el('div', 'seat-modes'); list.setAttribute('role', 'radiogroup'); list.setAttribute('aria-label', 'Seat');
    for (const s of seats) {
      const b = el('button', 'seat-mode'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(s === picked)); b.dataset.mode = s[0] + (s[1] ? '-' + s[1] : '');
      b.append(el('span', 'seat-mode-name', s[2]), el('span', 'seat-mode-line', s[3]));
      b.addEventListener('click', () => { picked = s; for (const x of list.children) x.setAttribute('aria-checked', String(x === b)); });
      list.append(b);
    }
    body.append(list);
    const go = el('button', 'sheet-btn primary', 'Show a code'); go.type = 'button'; go.id = 'seatGo';
    const c = el('button', 'sheet-btn', 'Back'); c.type = 'button'; c.addEventListener('click', cancel);
    const two = el('div', 'sheet-two'); two.append(go, c); card.append(two);
    go.addEventListener('click', async () => {
      go.disabled = true; go.textContent = 'Handing the run over…';
      const out = await offer({ mode: picked[0], ...(picked[1] ? { lead: picked[1] } : {}) });
      if (!out.ok) { go.disabled = false; go.textContent = 'Show a code'; body.append(el('p', 'listnote warn', out.error)); return; }
      showCode(body, card, out.code, out.expires, picked[2], { mode: picked[0], ...(picked[1] ? { lead: picked[1] } : {}) });
    });
  }
  // A connector link for one chat app (0.0.29): what the person clicks in each app, in plain steps. The link is made only
  // when they ask for it, and shown once.
  const APPS = {
    claude: { label: 'claude.ai', agent: 'claude', steps: (t, l) => [`In Claude, open Customize, then Connectors.`, `Press + Add, then Add custom connector.`, `Name: ${t}. URL: paste the link. Authentication: No sign in. Press Add.`, `In a chat, press + then Connectors, and turn ${t} on.`, `Say: "Sit in my game and look at my screen."`] },
    chatgpt: { label: 'ChatGPT', agent: 'chatgpt', steps: (t, l) => [`In ChatGPT, open Settings, then Apps & Connectors, then Advanced, and turn on Developer mode (your plan has to allow it).`, `Back in Apps & Connectors, press Create.`, `Name: ${t}. MCP server URL: paste the link. Authentication: No authentication. Tick that you trust it, and press Create.`, `In a chat, turn on Developer mode and pick ${t} from the + menu.`, `Say: "Sit in my game and look at my screen."`] },
    'claude-code': { label: 'Claude Code', agent: 'claude-code', steps: (t, l) => [`In a terminal, paste:`, { mono: `claude mcp add --transport http ${t.toLowerCase().replace(/[^a-z0-9]+/g, '-')} ${l}` }, `Start a new Claude Code session (or type /mcp), and say: "Sit in my game and look at my screen."`] },
  };
  // One-tap copy (2026-11-18: a player pastes the code screen's words into Claude Code): the clipboard where it is allowed,
  // and where it is not, the words selected so a long-press or Cmd-C copies them.
  function copyButton(getText, label = 'Copy', target = null) {
    const b = el('button', 'sheet-btn seat-copy', label); b.type = 'button';
    b.addEventListener('click', async (ev) => {
      ev.stopPropagation(); const text = getText();
      let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = false; }
      if (!ok && target) { try { const r = document.createRange(); r.selectNodeContents(target); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); ok = document.execCommand && document.execCommand('copy'); } catch (e) { /* selected, at least */ } }
      b.textContent = ok ? 'Copied' : 'Selected: copy it'; setTimeout(() => { b.textContent = label; }, 2500);
    });
    return b;
  }
  function linkBox(seat) {
    const box = el('div', 'seat-link-box'); box.id = 'seatLinks';
    box.append(el('p', 'rechead', 'Or connect a chat app'), el('p', 'listnote', 'One paste and it sits down: no code to type, nothing to install. The link is a seat: anyone with it can sit as your agent until the agent leaves, you take the seat back, or you make a new code or link.'));
    const row = el('div', 'seat-link-apps');
    const out = el('div', 'seat-link-out'); out.id = 'seatLinkOut';
    for (const [k, app] of Object.entries(APPS)) {
      const b = el('button', 'sheet-btn', app.label); b.type = 'button'; b.dataset.app = k;
      b.addEventListener('click', async () => {
        for (const x of row.querySelectorAll('button')) x.disabled = true;
        const r = await call('POST', `${R()}/connector`, { seat, agent: app.agent }).catch(() => null);
        for (const x of row.querySelectorAll('button')) x.disabled = false;
        out.textContent = '';
        if (!r || r.status !== 201) { out.append(el('p', 'listnote warn', (r && r.body && r.body.error) || 'The link could not be made. Try again.')); return; }
        pendingUntil = Math.max(pendingUntil, Number(r.body.expires) || 0); if (!following) startFollowing();
        const link = `${location.origin}${r.body.path}`; const title = document.title.replace(/\s*\(.*\)\s*$/, '') || 'Story';
        const l = el('p', 'seat-mono seat-link-url', link); l.id = 'seatLinkUrl';
        const copy = el('button', 'sheet-btn primary', 'Copy the link'); copy.type = 'button'; copy.id = 'seatLinkCopy';
        copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(link); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Select the link above and copy it'; } });
        const ol = el('ol', 'seat-link-steps'); ol.id = 'seatLinkSteps';
        for (const st of app.steps(title, link)) { const li = el('li', ''); if (typeof st === 'string') li.textContent = st; else li.append(el('span', 'seat-mono', st.mono)); ol.append(li); }
        out.append(el('p', 'listnote', `For ${app.label}. It sits as "${app.agent}", a chat agent: your screen waits for it when you nudge it or hand it a choice.`), l, copy, ol);
      });
      row.append(b);
    }
    box.append(row, out);
    return box;
  }
  function showCode(body, card, code, expires, seatName, seat = null) {
    pendingUntil = Math.max(pendingUntil, Number(expires) || 0);
    body.textContent = ''; for (const b of card.querySelectorAll('.sheet-two')) b.remove();
    body.append(el('p', 'listnote', `Seat: ${seatName}. Give your agent this code. It works once, for ten minutes.`));
    const big = el('p', 'seat-code', code); big.id = 'seatCode'; body.append(big);
    const cc = copyButton(() => code, 'Copy the code', big); cc.id = 'seatCopyCode'; body.append(cc);
    const how = el('div', 'seat-how');
    const tell = el('p', 'seat-mono seat-tell'); tell.id = 'seatTell';
    how.append(el('p', 'rechead', 'Tell your agent'), tell);
    tell.textContent = (`Start at ${location.origin}/agent/ and pair with code ${code}. Stay in the game with me: keep a request waiting on observe, and talk to me in your window. If you only get a turn when I write to you, pair with "kind": "chat" and look at my screen each time I do: you keep your seat in between, and my screen waits for you when I nudge you. A chapter end is not the end: stay seated into the next chapter unless I say stop.`);
    const ct = copyButton(() => tell.textContent, 'Copy this for your agent', tell); ct.id = 'seatCopyTell'; how.append(ct);
    how.append(el('p', 'rechead', 'Or, by hand'), el('p', 'seat-mono', `POST ${location.origin}/agent/v1/pair  {"code":"${code}","agent":"your-name"}`));
    if (dev) how.append(el('p', 'listnote', 'Dev sandbox: this run keeps a shared play log (every screen, every choice, what each of you said, notes by screen ID) for seven days from the last move. The dev bar\'s Log button shows it.'));
    const doc = el('a', 'seat-link', 'How an agent connects (agents start here)'); doc.href = '/agent/'; doc.target = '_blank'; doc.rel = 'noopener'; how.append(doc);
    if (seat) body.append(linkBox(seat));   // the one-paste way first: most people's agent is a chat app
    body.append(how);
    const wait = el('p', 'listnote seat-wait', 'Waiting for your agent…'); wait.id = 'seatWait'; body.append(wait);
    // The in-page agent (a stub, behind agents.inPage; docs/IN-PAGE-AGENT.md): the page seats a test agent of its own
    // with this code, through the same door. It reads along, advises the first option and answers a nudge; no network
    // beyond this story's own door.
    if (inPage) {
      const t = el('button', 'sheet-btn', 'Seat the test agent in this page'); t.type = 'button'; t.id = 'seatInPage';
      t.addEventListener('click', () => { t.disabled = true; if (pageAgent) pageAgent.stop(); pageAgent = createInPageAgent({ code, name: 'helper', brain: stubBrain }); pageAgent.done.then(() => { pageAgent = null; }); });
      body.append(t);
    }
    const c = el('button', 'sheet-btn', 'Cancel'); c.type = 'button'; c.addEventListener('click', cancel); const one = el('div', 'sheet-two'); one.append(c); card.append(one);
    startFollowing(() => { if (Date.now() > expires && sheet && !seated()) wait.textContent = 'The code has run out. Cancel and show a new one.'; });
  }
  function cancel() { closeSheet(); if (!seated()) stopFollowing(); renderRow(); }

  // Hand the run over (or again, with its key) and offer a seat. Returns { ok, code, expires } or { ok: false, error }.
  async function offer(seat) {
    const g = getGame(); if (!g) return { ok: false, error: 'Start the story first.' };
    const runId = g.run().run;
    if (!sess || sess.run !== runId) sess = { run: runId, key: '', active: false, seat: null };
    try {
      const h = await call('POST', '/agent/v1/runs', { run: g.run(), cursor: g.cursor(), ...(dev ? { dev: true } : {}) }, !!sess.key);
      if (h.status !== 200 && h.status !== 201) return { ok: false, error: `The run could not be handed over (${h.status}): ${h.body.error || ''}` };
      sess.key = h.body.key || sess.key; keep(); rev = 0; says = []; lastLogged = '';
      const o = await call('POST', `${R()}/offer`, { seat });
      if (o.status !== 201) return { ok: false, error: `No code (${o.status}): ${o.body.error || ''}` };
      return { ok: true, code: o.body.code, expires: o.body.expires };
    } catch (e) { return { ok: false, error: 'The Worker could not be reached. Try again in a moment.' }; }
  }

  // ── Following the held run: one request kept open, answered the moment anything changes ──
  function startFollowing(tick) {
    stopFollowing(); const my = ++loopId; following = true;
    (async () => {
      let fails = 0; await sleep(250);
      while (my === loopId && sess && sess.key) {
        const out = await follow(true); if (my !== loopId) return; if (tick) tick();
        if (out === 'stop') break;
        if (out === 'ok') { fails = 0; await sleep(40); } else if (out === 'busy') await sleep(180); else await sleep(Math.min(6000, 700 * ++fails));
      }
      if (my === loopId) following = false;
    })();
  }
  function stopFollowing() { loopId++; following = false; hangUp(); }
  function hangUp() { if (ctrl) { try { ctrl.abort(); } catch (e) { /* nothing open */ } ctrl = null; } }   // the open request is dropped; the loop asks again at once
  async function follow(wait) {
    if (!sess || !sess.key) return 'stop'; if (inFlight || applying) return 'busy';
    const g = getGame(); if (!g) return 'busy'; const m0 = moves; const stale = () => moves !== m0 || inFlight || applying;
    let f; ctrl = new AbortController();
    try { f = await call('GET', `${R()}/follow?after=${g.run().events.length}${wait && rev && !resync ? `&wait=1&rev=${rev}&waiting=${waitingNow ? 1 : 0}` : ''}`, null, true, ctrl.signal); } catch (e) { return resync ? 'busy' : 'fail'; }
    if (f.status === 404 || f.status === 403) { sess = null; keep(); stopFollowing(); endThinking(false); draw(); renderRow(); return 'stop'; }   // let go after seven days, or never held
    if (f.status !== 200) return 'fail'; if (stale()) return 'busy';   // a move of ours was made or is on its way since we asked: ask again after it
    const g2 = getGame(); if (!g2 || !sess) return 'busy';
    const b = f.body; const wasSeated = seated(); let localTotal = g2.run().events.length; const lc = g2.cursor();
    rev = b.rev || 0; known = { total: b.total, cursor: b.cursor }; settled = true;
    sess.seat = b.seat; sess.active = !!(b.seat && b.paired); keep();
    if (sess.active && !wasSeated) {
      endedNote = ''; closeSheet(); onSeatChange(true);
      // The agent has sat down: the held run has the seat in its log, and this screen's run does not yet (the re-play that
      // brings it in waits for a quiet moment, since an answer is dropped while the person keeps moving). Until it does,
      // the two runs differ by that one event and a move is taken for another one's: so the seat is put in this run now.
      const g1 = getGame(); if (g1 && !g1.seat() && b.seat) { try { g1.act({ type: 'seat', seat: { ...b.seat } }, { by: 'human' }); } catch (e) { resync = true; } }
    }
    // The agent has got up (it left, was let go, or the person took it back elsewhere): the same, the other way. The seat's
    // end goes into this run now, so the next move is not out of step by it (0.0.30: Chapter 2's words started over).
    if (!sess.active && wasSeated) { const g1 = getGame(); if (g1 && g1.seat()) { try { g1.act({ type: 'seat', seat: null }, { by: 'human' }); } catch (e) { resync = true; } } }
    localTotal = getGame() ? getGame().run().events.length : localTotal;
    if (sess.active) tellWaits();
    agentLive = !!(b.agent && b.agent.live);
    waitingNow = !!(b.agent && b.agent.waiting); turnsNow = !!(b.agent && b.agent.turns); chatNow = !!(b.agent && b.agent.chat); heard = b.agent && Number.isFinite(b.agent.heardAgo) ? Date.now() - b.agent.heardAgo * 1000 : (waitingNow ? Date.now() : heard);
    if (fresh && (Date.now() > fresh.expires || (heard !== null && heard > fresh.at + 500))) { fresh = null; const o = winSheet && winSheet.querySelector('#awNewCodeOut'); if (o) { o.textContent = `${name()} has paired again.`; } }   // the new code was used (it has called since), or ran out
    if (!agentLive && thinking && !thinking.asked) endThinking(true);   // it has gone: a choice does not wait for an agent that is not there
    says = b.says || says;
    const newest = says.length ? says[says.length - 1].n : 0;   // a line the agent said since the last look (not the ones already there on a reload)
    // A line from the agent ends "thinking…", unless a nudge is still waiting for its answer (a line it sent before it saw the nudge).
    if (heardN < 0) heardN = newest; else if (newest > heardN) { const fresh = says.some((x) => x.n > heardN && x.from === 'agent'); const answer = hold && says.some((x) => x.n > hold.n && x.from === 'agent' && !x.late); heardN = newest; if (answer) endHold('said'); if (fresh) { if (!(thinking && thinking.asked && b.nudge)) endThinking(true); onNew('say'); } }
    const hadAdvice = advice ? `${advice.at}:${JSON.stringify(advice.action)}:${advice.why}` : ''; advice = b.suggestion || null;
    if (advice && advice.from !== 'player' && `${advice.at}:${JSON.stringify(advice.action)}:${advice.why}` !== hadAdvice) { endThinking(true); endHold('advised'); onNew('advice'); }
    if (b.point && b.point.spot) { const k = `${b.screen}|${b.point.spot}|${b.total}`; if (k !== pointed) { pointed = k; if (onPoint(b.point.spot, name()) !== false) { pointNote = Date.now(); const mine = pointNote; setTimeout(() => { if (pointNote === mine) { pointNote = 0; draw(); } }, 7000); onNew('point'); } } }
    const ahead = b.total > localTotal || (b.total === localTotal && b.cursor && lc && b.cursor.ch === lc.ch && b.cursor.beats > lc.beats);
    // Fewer moves; or the same moves and an earlier screen (not while the agent drives: there the screen may show the choice under a passage before the agent has read on to it).
    const behind = b.total < localTotal || (!(b.seat && b.seat.mode === 'watch') && b.total === localTotal && b.cursor && lc && b.cursor.ch === lc.ch && b.cursor.beats < lc.beats);
    if (resync || ((ahead || behind || (sess.active && !wasSeated)) && b.v !== lastV)) {
      const full = await call('GET', `${R()}/follow?after=0`).catch(() => null); if (!full || full.status !== 200) return 'fail';
      if (stale()) return 'busy';   // the person moved while this was on its way: it is a press out of date
      // The agent took a choice (it drives, it leads, or this one was handed to it): its move is shown before the
      // screen goes on to what it led to (the die tumbles for its throw).
      const took = !resync && ahead ? (full.body.run.events || []).slice(localTotal).find((e) => String(e.by || '').startsWith('agent:') && e.point && !e.point.startsWith('spot.')) : null;
      if (took) { applying = true; try { await onAgentMove(took, name()); } catch (e) { /* the screen goes on anyway */ } finally { applying = false; } if (stale()) return 'busy'; }
      handed = ''; if (hold && ahead) { hold.arm = null; endHold('moved'); }   // the agent took it: the screen goes on
      if (dev) { try { (window.__seatLog = window.__seatLog || []).push({ t: Math.round(performance.now()), why: resync ? 'resync' : ahead ? 'ahead' : behind ? 'behind' : 'seated', local: { total: localTotal, beats: lc && lc.beats }, held: { total: full.body.total, beats: full.body.cursor && full.body.cursor.beats }, first: { total: b.total, beats: b.cursor && b.cursor.beats } }); } catch (e) { /* the checks' log only */ } }   // the dev sandbox: why the screen was re-played (test/stress-back.mjs)
      lastV = full.body.v; resync = false; applying = true; rev = full.body.rev || rev;
      known = { total: full.body.total, cursor: full.body.cursor };
      try { rebuild(full.body.run, full.body.open || full.body.cursor); } finally { applying = false; }
      // A re-play shows the screen the held run stands on by reading on to it. Where the held run stands between
      // screens (the agent has just taken a choice handed to it, and in co-op it does not read on: the person does),
      // that step has taken this screen one past it. It is the person's own step, so it is sent, and the two stay in step.
      const g3 = getGame(), c3 = g3 && g3.cursor();
      if (sess && mode() === 'together' && c3 && known.cursor && g3.run().events.length === known.total && c3.ch === known.cursor.ch && c3.beats === known.cursor.beats + 1) send('act', { action: { type: 'advance' }, then: { total: known.total, ch: c3.ch, beats: c3.beats } }, (bb) => { if (bb.cursor) known = { total: bb.total, cursor: bb.cursor }; });
    }
    draw(); renderRow();
    if (b.agent && Number.isFinite(b.agent.quietMin)) quietMin = b.agent.quietMin;
    if (!sess.active && !b.seat && wasSeated) { endedNote = b.ended ? ENDED_WORDS(b.ended) : ''; if (endedNote) onNew('say'); stopFollowing(); endThinking(false); closeWindow(); onSeatChange(false); renderRow(); return 'stop'; }
    if (!sess.active && !sheet && !(Date.now() < pendingUntil)) return 'stop';   // nobody seated and no code or link waiting: nothing to follow (a code is waiting even with its sheet closed: Settings opened over it, 0.0.30)
    return 'ok';
  }
  // Every move the person makes while an agent is seated goes to the held run too, in order, with where it left
  // their screen. Refused, or out of step: the next follow re-plays the held run.
  function send(path, body, ok = () => {}) {
    inFlight++; const mine = ++moves;
    pending = pending.then(async () => {
      // Its answer says where the held run stands only if nothing was sent after it (a later move or a step back):
      // otherwise it is a press out of date, and taking it would make the screen's next steps look like catching up.
      try {
        const r = await call('POST', `${R()}/${path}`, body);
        if (dev) { try { (window.__seatSends = window.__seatSends || []).push({ t: Math.round(performance.now()), n: mine, path, a: body && body.action ? `${body.action.type}${body.action.id ? ':' + body.action.id : ''}` : '', then: body && body.then ? `${body.then.total}/${body.then.beats}` : '', status: r.status, inStep: r.body.inStep, err: r.body.error || r.body.reason || '', held: r.body.cursor ? `${r.body.total}/${r.body.cursor.beats}` : '' }); } catch (e) { /* the checks' log only */ } }
        if (r.status === 200 && r.body.seats && r.body.seats.length) keepSeats(r.body.seats);   // out of step only by seat events: kept here, no re-play (0.0.30)
        if (r.status !== 200 || r.body.inStep === false) resync = true; else if (moves === mine) ok(r.body);
      }
      catch (e) { resync = true; }
      finally { inFlight--; if (resync) { hangUp(); if (dev) { try { (window.__seatLog = window.__seatLog || []).push({ t: Math.round(performance.now()), why: `${path} refused or out of step` }); } catch (e) { /* the checks' log only */ } } } }
    });
  }
  function mirror(action, by) {
    if (!seated() || applying) return;
    const g = getGame(), c = g.cursor();
    send('act', { action, ...(by === 'timer' ? { by: 'timer' } : {}), then: { total: g.run().events.length, ch: c.ch, beats: c.beats } }, (b) => { if (b.cursor) known = { total: b.total, cursor: b.cursor }; });
  }
  // The person went back (dev Back, a screen from the Journal, a chapter restarted): the held run goes back with
  // them, before the next move is sent. A run cut back to before the agent sat down has the seat put in it again.
  function rewind() {
    const g = getGame(); if (!g || !seated() || applying || g.run().run !== sess.run) return;
    if (!g.seat()) { try { g.act({ type: 'seat', seat: { ...sess.seat } }, { by: 'human' }); } catch (e) { resync = true; return; } }
    const c = g.cursor(); known = { total: g.run().events.length, cursor: c }; lastLogged = ''; advice = null; endThinking(false); pointNote = 0; handed = '';
    send('rewind', { run: g.run(), cursor: c });
    draw();
  }
  let pageAgent = null;   // the in-page test agent, while it sits
  async function takeBack() {
    if (pageAgent) { pageAgent.stop(); pageAgent = null; }
    pendingUntil = 0;   // (taking the seat back ends any code's or link's wait)
    if (!sess) return;
    stopFollowing(); endThinking(false);
    try { await call('POST', `${R()}/unpair`); } catch (e) { /* the Worker lets it go anyway after seven days */ }
    const full = await call('GET', `${R()}/follow?after=0`).catch(() => null);
    sess.active = false; sess.seat = null; keep();
    if (full && full.status === 200) { known = { total: full.body.total, cursor: full.body.cursor }; applying = true; try { rebuild(full.body.run, full.body.open || full.body.cursor); } finally { applying = false; } }
    advice = null; says = []; heardN = -1; handed = ''; closeWindow(); draw(); renderRow(); onSeatChange(false);
  }

  // ── Nudge: "what do you think?", now ──
  async function nudge() {
    if (!seated() || nudgeBtn.disabled) return;
    nudgeBtn.disabled = true; setTimeout(() => { nudgeBtn.disabled = false; }, 2600);
    const r = await call('POST', `${R()}/nudge`).catch(() => null);
    if (r && r.status === 200) { agentLive = !!r.body.live; if (!startHold('nudge')) asked(); } else if (r && r.status !== 429) { live.textContent = 'The nudge did not send. Try again.'; }
  }
  // An answer is wanted: "thinking…" until the agent says or advises. A choice already waiting on the agent keeps
  // its own, shorter hold (and its countdown still starts when that ends).
  function asked() { if (!thinking) thinking = { arm: () => {}, asked: true, t: setTimeout(() => endThinking(true), NUDGE_MS) }; draw(); }

  // ── At a choice: whose it is, the hold while the agent thinks, and its advice ──
  // May the person choose here? { yours, countdown, suggest } for main.js.
  function atChoice(cp) {
    choiceNow = cp; handed = cp && cp.handoff ? cp.point || 'this' : '';   // handed over before a reload: the log says so
    draw();
    if (!seated()) return { yours: true, countdown: true };
    if (mode() === 'watch') return { yours: false, countdown: false };
    if (lead() === 'agent') return { yours: false, countdown: false, suggest: true };
    return { yours: true, countdown: true };
  }
  // Co-op, with the agent there: the choice waits for its advice, a few seconds at most. arm() starts whatever was
  // waiting (a countdown). With no agent there, or its advice already in, nothing waits.
  function holdFor(arm) {
    endThinking(false);
    if (hold) { hold.arm = arm; return; }   // held for a chat agent: the countdown waits for it too
    if (!coop() || !agentLive || !choiceNow || (advice && advice.from !== 'player')) { arm(); return; }
    thinking = { arm, t: setTimeout(() => endThinking(true), waits ? Math.max(WAIT_MS, holdMs) : holdMs) }; draw();
  }
  function endThinking(go) { if (!thinking) return; const t = thinking; thinking = null; clearTimeout(t.t); if (go) t.arm(); draw(); }
  function leftChoice() { choiceNow = null; advice = null; handed = ''; clockOn = false; if (hold) { hold.arm = null; endHold('moved'); } endThinking(false); draw(); }
  // The hand-off. May this choice be handed to the agent? Co-op, and nothing against the clock (an agent is never
  // asked to be quick). What the button says: "Let Scout roll" at a die, "Let Scout take this one" anywhere else.
  const canHandOff = (cp) => !!(coop() && cp && !(cp.timed > 0) && !(cp.hold > 0) && !(cp.grip > 0));
  const handOffLabel = (cp) => (cp && cp.game && cp.game.id === 'dice' ? `Let ${name()} roll` : `Let ${name()} take this one`);
  // main.js has made the move (it is in the log, and sent to the held run): the window and the button say who has it.
  function handedOver(cp) { handed = (cp && cp.point) || 'this'; endThinking(false); startHold('handoff'); draw(); }
  async function suggest(id) {   // a tap on an option when the choice is not yours: in "together, it decides" it suggests it
    if (!seated() || lead() !== 'agent') return false;
    const r = await call('POST', `${R()}/suggest`, { action: { type: 'choose', id }, why: '' }).catch(() => null);
    return !!(r && r.status === 200);
  }
  // The person's countdown: how long is left on it, so the agent is told (secondsLeft).
  function clock(ms) { clockOn = ms > 0 && !!choiceNow; if (!seated() || applying) return; const run = sess.run; pending = pending.then(() => (sess && sess.run === run ? call('POST', `${R()}/clock`, { ms: Math.max(0, Math.round(ms)) }).catch(() => {}) : null)); }

  // The person opened the choice map, or came back from it: the agent is told (keepalive: it is sent even as a page goes).
  function where(at) {
    if (!seated()) return; const run = sess.run, key = sess.key;
    try { fetch(`/agent/v1/runs/${run}/where`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-player-key': key }, body: JSON.stringify({ at }) }).catch(() => {}); } catch (e) { /* the seat goes on without it */ }
  }
  // Narration (0.0.20): whether a line is being read aloud on the person's screen, so the agent is told
  // (observe: person.narration). Only a change is sent, and nothing waits for it: the voice never holds a move up.
  let voiceSent = 'none';
  function voice(v) {
    const now = v ? (v.playing ? 'playing' : 'quiet') : 'off'; if (now === voiceSent || !seated()) return; voiceSent = now;
    const run = sess.run, key = sess.key;
    try { fetch(`/agent/v1/runs/${run}/where`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json', 'x-player-key': key }, body: JSON.stringify({ narration: now }) }).catch(() => {}); } catch (e) { /* the seat goes on without it */ }
  }
  // Seat events the held run has and this run does not (the door's answer to a move: out of step by them alone): kept
  // here as they are, so the screen goes on with no re-play. The story is the same either way.
  function keepSeats(evs) {
    const g = getGame(); if (!g) return;
    for (const e of evs) { const want = e.seat ? JSON.stringify(e.seat) : 'null', have = g.seat() ? JSON.stringify(g.seat()) : 'null'; if (want === have) continue; try { g.act({ type: 'seat', seat: e.seat ? { ...e.seat } : null }, { by: 'human' }); } catch (err) { resync = true; return; } }
  }
  // ── Which screen the person is on (every held run), and the shared play log (dev sandbox only) ──
  let lastLogged = '';
  function logScreen(screen) {
    if (!sess || !sess.key || !screen || screen === lastLogged) return;
    lastLogged = screen; const run = sess.run; pending = pending.then(() => (sess && sess.run === run ? call('POST', `${R()}/log`, { screen }).catch(() => {}) : null));
  }
  // The dev bar's Log: the log as both sides see it, and a note for the screen you are on.
  async function openLog(body) {
    if (!sess || !sess.key) { body.append(el('p', 'tmap-note', 'No shared play log yet: it starts when you set up the agent seat (Settings > Agent seat). Then every screen, every choice, what each of you says and your notes go in it, by screen ID.')); return; }
    const here = screenId() || '';
    const form = el('form', 'seatlog-form'); const inp = el('input', 'seatlog-in'); inp.type = 'text'; inp.maxLength = 600; inp.placeholder = `A note on ${here || 'this screen'}`; inp.id = 'seatNote';
    const add = el('button', 'sheet-btn', 'Add'); add.type = 'submit'; form.append(inp, add);
    const out = el('pre', 'seatlog'); out.id = 'seatLog'; out.textContent = 'Reading the log…';
    const read = async () => { const r = await call('GET', `${R()}/log`).catch(() => null); out.textContent = r && r.status === 200 ? r.body.lines.join('\n') || '(nothing yet)' : `The log could not be read${r ? ` (${r.status})` : ''}.`; out.scrollTop = out.scrollHeight; };
    form.addEventListener('submit', async (ev) => { ev.preventDefault(); const text = inp.value.trim(); if (!text || !here) return; const r = await call('POST', `${R()}/notes`, { screen: here, text }).catch(() => null); if (r && r.status === 201) { inp.value = ''; read(); } });
    body.append(el('p', 'tmap-note', `Run ${sess.run}${seated() ? `, with ${name()} in the seat` : ''}. Kept with the run for seven days from the last move. Your agent reads it at ${location.origin}${R()}/log and writes at …/notes.`), form, out);
    read();
  }
  // On start (a fresh start, a reload, a re-play): pick up a session this slot already has. A different run (a jump
  // in the dev sandbox, a new game) is not the run the agent sits in: the seat is taken back, not left dangling.
  function pause() { if (paused) return; paused = true; stopFollowing(); if (hold) { hold = null; try { onHold(false); } catch (e) { /* main.js's */ } } endThinking(false); closeWindow(); draw(); renderRow(); }
  function resume() {
    paused = false;
    if (!sess) { sess = load(); if (sess && sess.active) settled = false; } const g = getGame();
    if (sess && g && sess.run !== g.run().run) { stopFollowing(); if (sess.active && sess.key) call('POST', `${R()}/unpair`).catch(() => {}); sess = null; keep(); says = []; heardN = -1; advice = null; endThinking(false); closeWindow(); }
    if (sess && sess.key && !applying && !following) startFollowing();   // one loop at a time: a re-play of the run does not start a second
    draw(); renderRow();
  }

  return {
    resume, pause, paused: () => paused, mirror, rewind, clock, nudge, atChoice, holdFor, leftChoice, suggest, renderRow, takeBack, logScreen, openLog, redraw: draw,
    canHandOff, handOffLabel, handedOver, setWaits, agentLive: () => agentLive, where, voice,
    isOpen: () => !!sheet || !!winSheet, closeSheet: () => { closeSheet(); closeWindow(); },
    blocksAdvance: () => seated() && (mode() === 'watch' || !!hold),
    holding: () => !!hold, skipHold: () => endHold('skip'), pasteLine: () => (hold ? pasteLine() : ''),
    seated, mode, lead, session: () => (sess ? { run: sess.run, seat: sess.seat, active: sess.active } : null),
    isApplying: () => applying,
    // The checks' own view: what the window shows and whether a choice is waiting on the agent.
    state: () => ({ seated: seated(), name: name(), live: agentLive, thinking: !!thinking, advice: adviceShown() ? adviceWords() : '', says: says.length, inStep: !resync && !inFlight, handed, waits, heard: heardLine(), listening: waitingNow, between: between(), chat: chatNow, hold: hold ? { kind: hold.kind, screen: hold.screen } : null, newCode: fresh ? fresh.code : '', holdMs: waits ? Math.max(WAIT_MS, holdMs) : holdMs }),
    // A step forward that only brings this screen up to where the held run already stands is the screen catching up,
    // not a move: nothing is sent.
    // While the agent drives, every step this screen takes is one: the person makes no moves, the screen only shows the log.
    // After a reload, the screen coming back to where it was is one too, until the held run has been heard from.
    catchingUp: (g) => { if (!seated()) return false; if (mode() === 'watch' || !settled) return true; if (!known || !known.cursor) return false; const c = g.cursor(); return g.run().events.length === known.total && c.ch === known.cursor.ch && c.beats < known.cursor.beats; },
  };
}
