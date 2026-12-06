// Dev play tools: Back, the screen ID, the Test map, Journal jumps and the browser's Back.
// Preview builds only: main.js makes this only when __EVERY_ROAD_DEV__ is true and the page was opened with ?dev=1,
// so a public build has none of it. Everything here plays in the dev sandbox slot. Nothing is patched: every jump and
// every Back re-plays a run through the engine's one door.
//
//   onScreen(beat)   after each screen: remember it, show its ID ("1·2·4": chapter · scene · screen of that scene;
//                    a choice keeps the ID of the passage it sits under). engine/core/screens.js makes the IDs.
//   back()           one screen back, as often as you like, as far as the screen you came in on (Continue, a jump);
//                    a choice already made is unmade. The browser's own Back does the same in the dev sandbox: it
//                    steps the game back and never leaves the page. To go further back, pick a row in the Test map.
//   testMap(body)    every scene with its screen count, and every screen that needs input with its ID and its kind
//                    (plain choice, timed choice, hold, tap, drag, touch). One tap opens that exact screen.
//   journal(body)    every choice made in this run, in order, with the screen it was made on. One tap opens it there,
//                    with everything before it as it was played.
import { createGame } from '../core/engine.js';
import { roadChoice } from '../core/route.js';
import { buildMap, idFor as idOf, sceneNo as sceneOf } from '../core/screens.js';

export function createDevPlay({ contents, config, clock, newId, getGame, start, devUi, chapterNo, onJumped }) {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const hist = [];
  const idFor = (g, o) => idOf(contents, g, o);
  // The Back history is kept in this browser with the run it belongs to, so a reload, a resume from the title screen
  // or a way back from the map still has Back (a playtest, 2026-11-15: after a reload the Back button was dead).
  const HIST_KEY = `${config.game}-dev-sandbox-hist-v1`;
  const keep = () => { try { const g = getGame(); if (g) localStorage.setItem(HIST_KEY, JSON.stringify({ run: g.run().run, hist })); } catch (e) { /* no storage: Back lasts as long as the page */ } };

  // ── The screen ID and Back ──
  function onScreen(beat) {
    const g = getGame(); const last = hist[hist.length - 1]; const cur = g.cursor();
    const standalone = beat.type === 'choice' && !(last && last.ch === cur.ch && last.type === 'line' && last.next);   // a choice with no passage above it is a screen of its own
    if (beat.type === 'line' || beat.type === 'end' || standalone) { hist.push({ n: g.eventCount(), ch: cur.ch, beats: cur.beats, type: beat.type, next: !!beat.choiceNext }); try { history.pushState({ everyRoadDev: hist.length }, ''); } catch (e) {} }
    if (hist.length > 600) hist.splice(0, hist.length - 600);
    keep();
    if (!(beat.type === 'choice' && !standalone)) devUi.screen(idFor(g, beat));   // a choice under a passage keeps the passage's ID
    devUi.canGoBack(hist.length > 1);
  }
  function reset() { hist.length = 0; devUi.canGoBack(false); try { localStorage.removeItem(HIST_KEY); } catch (e) {} }
  // A resume of the run the history was kept for: every screen before the one it comes back to. That screen is
  // shown again as the run resumes (onScreen), so it is left off here.
  function restore(run) {
    hist.length = 0;
    try { const k = JSON.parse(localStorage.getItem(HIST_KEY) || 'null'); if (k && k.run === run.run && Array.isArray(k.hist)) hist.push(...k.hist.filter((h) => h && Number.isInteger(h.n) && h.n <= run.events.length)); } catch (e) {}
    hist.pop();
    devUi.canGoBack(hist.length > 0);
  }
  function back() {
    if (hist.length < 2) return false;
    hist.pop(); const h = hist.pop();
    const run = getGame().run(); run.events = run.events.slice(0, h.n);
    start({ run, cursor: { ch: h.ch, beats: Math.max(0, h.beats - 1) } }, { keepHist: true, rewind: true });   // rewind: an agent in the seat goes back too
    keep();
    return true;
  }

  // Open a run cut to its first n events at the first screen after that point that `want` names. A choice opens with
  // the passage it sits under, so it looks exactly as it did in play.
  function openAt(run, n, want) {
    const g = createGame({ contents, config, clock, newId, run: { ...run, events: run.events.slice(0, n) }, enforcePace: false });
    let prev = null;
    for (let guard = 0; guard < 4000; guard++) {
      const o = g.observe();
      if (o.type !== 'gap' && want(o, g)) {
        const c = g.cursor(); const back2 = o.type === 'choice' && prev && prev.type === 'line' && prev.choiceNext ? 2 : 1;
        if (onJumped) onJumped();
        start({ run: g.run(), cursor: { ...c, beats: Math.max(0, c.beats - back2) } }, { rewind: true });
        return true;
      }
      if (o.type === 'choice' || o.type === 'end' || !g.actions().length) return false;   // went past it
      prev = o; g.act({ type: 'advance' });
    }
    return false;
  }

  // ── The Test map ──
  let map = null;
  function testMap(body) {
    if (!map) map = buildMap({ contents, config, createGame, roadChoice, clock, newId });
    body.append(el('p', 'tmap-note', 'Every scene, on the story\'s own road (everything before it plays that road). A scene opens on its first screen; a row opens that exact screen. Rows marked "another road" are input screens the story\'s own road never reaches; they open on a road that does. IDs read chapter · scene · screen; `every-road show <ID>` prints one.'));
    for (const c of contents.chapters) {
      const n = chapterNo(c.id);
      body.append(el('p', 'tmap-ch', `Chapter ${n} · ${c.meta.title}`));
      c.meta.scenes.forEach((sc, si) => {
        const list = map.road.screens.filter((x) => x.ch === c.id && x.scene === sc.id);
        const lines = list.filter((x) => x.type === 'line');
        const head = el('button', 'tmap-scene'); head.type = 'button'; head.dataset.ch = c.id; head.dataset.scene = sc.id;
        head.append(el('span', 'tmap-id', `${n}·${si + 1}`), el('span', 'tmap-what', sc.title), el('span', 'tmap-kind', lines.length ? `${lines.length} screens` : 'another road'));
        head.addEventListener('click', () => {
          const first = lines[0];
          if (first) openAt(map.road.run, first.n, (o, g) => o.type === 'line' && g.chapter() === c.id && g.screen().scene === sc.id);
          else { const o2 = map.off.find((x) => x.ch === c.id && x.scene === sc.id); if (o2) openAt(o2.run, o2.n, (o, g) => o.type === 'choice' && g.chapter() === c.id && o.point === o2.point); }
        });
        body.append(head);
        const rows = [...list.filter((x) => x.kind), ...map.off.filter((x) => x.ch === c.id && x.scene === sc.id).map((x) => ({ ...x, off: true }))];
        for (const r of rows) {
          const b = el('button', 'tmap-row' + (r.off ? ' tmap-off' : '')); b.type = 'button'; b.dataset.point = r.point || ''; b.dataset.kind = r.kind; b.dataset.id = r.id;
          b.append(el('span', 'tmap-id', r.id), el('span', 'tmap-what', r.ask || (r.text || '').replace(/[¶◆]/g, ' ').slice(0, 70) || r.point), el('span', 'tmap-kind', r.off ? `${r.kind} · another road` : r.kind));
          b.addEventListener('click', () => {
            const run = r.off ? r.run : map.road.run;
            if (r.type === 'choice') openAt(run, r.n, (o, g) => o.type === 'choice' && g.chapter() === r.ch && o.point === r.point);
            else openAt(run, r.n, (o, g) => o.type === 'line' && idFor(g, o) === r.id);
          });
          body.append(b);
        }
      });
    }
  }

  // ── The Journal: every choice in this run, and a jump to where it was made ──
  // Each row re-plays the run up to that choice to find its screen ID, so the ID is exact on every road.
  function whereMade(run, k, e) {
    const g = createGame({ contents, config, clock, newId, run: { ...run, events: run.events.slice(0, k) }, enforcePace: false });
    let lastLine = null;
    for (let guard = 0; guard < 4000; guard++) {
      const o = g.observe();
      if (o.type === 'choice' && g.chapter() === e.ch && o.point === e.point) return lastLine && lastLine.next ? lastLine.id : idFor(g, o);
      if (o.type === 'line') lastLine = { id: idFor(g, o), next: !!o.choiceNext };
      if (o.type === 'choice' || o.type === 'end' || !g.actions().length) break;
      g.act({ type: 'advance' });
    }
    return `${chapterNo(e.ch)}·${sceneOf(contents, e.ch, e.scene) || '?'}`;
  }
  function journal(body) {
    const run = getGame().run();
    const picks = run.events.map((e, k) => ({ e, k })).filter(({ e }) => e.point && !e.point.startsWith('spot.'));
    if (!picks.length) { body.append(el('p', 'tmap-note', 'No choices in this run yet.')); return; }
    body.append(el('p', 'tmap-note', 'Every choice in this run, in order. A row opens the screen where it was made, with everything before it as it was played; choose again from there.'));
    const fmt = (x) => ('set' in x ? `${x.set} = ${JSON.stringify(x.to)}` : `${x.add} ${x.by >= 0 ? '+' : '−'}${Math.abs(x.by)}`);
    for (const { e, k } of picks) {
      const b = el('button', 'tmap-row journal-row'); b.type = 'button'; b.dataset.point = e.point; b.dataset.seq = String(e.seq);
      const id = whereMade(run, k, e); b.dataset.id = id;
      b.append(el('span', 'tmap-id', id), el('span', 'tmap-what', `${e.point} → ${e.id}${e.effects && e.effects.length ? ` (${e.effects.map(fmt).join(', ')})` : ''}`), el('span', 'tmap-kind', e.by === 'timer' ? 'timed out' : e.game || 'choice'));
      b.addEventListener('click', () => openAt(run, k, (o, g) => o.type === 'choice' && g.chapter() === e.ch && o.point === e.point));
      body.append(b);
    }
  }

  // The browser's Back: one screen back in the game. With nothing left to go back to, it stays on this screen.
  try { history.pushState({ everyRoadDev: 0 }, ''); } catch (e) {}
  window.addEventListener('popstate', () => {
    if (!getGame() || !back()) { try { history.pushState({ everyRoadDev: hist.length }, ''); } catch (e) {} }
  });

  return { onScreen, reset, restore, back, testMap, journal };
}
