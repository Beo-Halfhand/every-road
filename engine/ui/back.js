// Back (the kids edition, docs/KIDS.md K9): one screen back, as often as a child likes, as far as the first page,
// and then the title. A choice already made is unmade, so a place or a cast can be picked again. Nothing is patched:
// every step back re-plays the run, cut at where that screen began, through the engine's one door.
//
//   onScreen(beat)   after each screen is shown: remember where it began
//   back()           one screen back; false when there is none before this one (the caller goes to the title)
//   reset()          a new run: nothing to go back to
//   restore(run)     a resume of the run the history was kept for (after a reload): every screen before the one it
//                    comes back to
//   depth()          how many screens are remembered
// The history is kept in this browser with the run it belongs to, so a reload still has its Back.
export function createBack({ key, getGame, start, onChange = () => {} }) {
  const hist = [];
  const KEY = `${key}-kids-hist-v1`;
  const keep = () => { try { const g = getGame(); if (g) localStorage.setItem(KEY, JSON.stringify({ run: g.run().run, hist })); } catch (e) { /* no storage: Back lasts as long as the page */ } };
  function onScreen(beat) {
    const g = getGame(); const last = hist[hist.length - 1]; const cur = g.cursor();
    const standalone = beat.type === 'choice' && !(last && last.ch === cur.ch && last.type === 'line' && last.next);   // a choice with no passage above it is a screen of its own
    if (beat.type === 'line' || beat.type === 'end' || standalone) hist.push({ n: g.eventCount(), ch: cur.ch, beats: cur.beats, type: beat.type, next: !!beat.choiceNext });
    if (hist.length > 400) hist.splice(0, hist.length - 400);
    keep(); onChange(hist.length);
  }
  function reset() { hist.length = 0; try { localStorage.removeItem(KEY); } catch (e) {} onChange(0); }
  function restore(run) {
    hist.length = 0;
    try { const k = JSON.parse(localStorage.getItem(KEY) || 'null'); if (k && k.run === run.run && Array.isArray(k.hist)) hist.push(...k.hist.filter((h) => h && Number.isInteger(h.n) && h.n <= run.events.length)); } catch (e) {}
    hist.pop();   // the screen the run comes back to is shown again (onScreen)
    onChange(hist.length);
  }
  function back() {
    if (hist.length < 2) return false;
    hist.pop(); const h = hist.pop();
    const run = getGame().run(); run.events = run.events.slice(0, h.n);
    start({ run, cursor: { ch: h.ch, beats: Math.max(0, h.beats - 1) } }, { keepHist: true, rewind: true });
    keep();
    return true;
  }
  return { onScreen, back, reset, restore, depth: () => hist.length };
}
