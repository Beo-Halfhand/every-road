// Routes: a run played by a script through the one door, for the chapter list and the dev tools.
//   roadChoice(meta, cp, all)  the author's own road at a choice point (its "road" option in chapter.json; where a
//                              point names none, the first visible option)
//   playRoute({ contents, config, run, prefs, stop })
//       Goes on from `run` (or from the first screen) choosing, at every choice point, the option `prefs` names for
//       it ("ch2:door" -> "open") when that option is offered, else the author's road. A full-screen mini-game takes
//       its first plain move (layers: top down). Stops when stop(observe, game) says so, or at the end of the last
//       chapter. Returns the game.
//   prefixFor({ contents, config, run, chapterId })
//       The run a player starts a chapter from: their own finished chapters before it, exactly as played, and the
//       author's road for any chapter before it they have not finished. Returns { run, filled: [chapter ids played
//       on the author's road] }. The run stands at the end of the chapter before; advancing starts this one.
import { createGame } from './engine.js';
import { MINIGAMES } from '../minigames/index.js';

export function roadChoice(meta, cp, all) {
  const pt = (meta.points || []).find((p) => p.id === cp.point);
  const visible = all.filter((c) => !c.hidden);
  return (pt && pt.road && all.find((c) => c.id === pt.road)) || visible[0] || all[0];
}

export function playRoute({ contents, config, run = null, prefs = {}, stop = () => false, clock = () => 0, newId = () => 'r_route' }) {
  const g = createGame({ contents, config, clock, newId, run, enforcePace: false });
  for (let guard = 0; guard < 20000; guard++) {
    const o = g.observe();
    if (o.type !== 'gap' && stop(o, g)) return g;
    const acts = g.actions(); if (!acts.length) return g;
    if (o.type === 'end') { g.act({ type: 'advance' }); continue; }
    if (o.type === 'choice') {
      const all = g.listChoices();
      if (o.game && MINIGAMES[o.game.id] && MINIGAMES[o.game.id].fullscreen) { g.act(acts.find((a) => a.type === 'play'), { by: 'script' }); continue; }
      const want = prefs[`${o.chapter}:${o.point}`];
      const c = all.find((x) => x.id === want) || roadChoice(g.meta(), o, all);
      g.act(c.hidden ? { type: 'wait' } : { type: 'choose', id: c.id }, { by: c.hidden ? 'timer' : 'script' });
      continue;
    }
    g.act({ type: 'advance' });
  }
  return g;
}

export function prefixFor({ contents, config, run = null, chapterId, clock = () => 0, newId = () => 'r_route' }) {
  const idx = contents.chapters.findIndex((c) => c.id === chapterId);
  if (idx < 0) throw new Error(`no chapter ${chapterId}`);
  if (idx === 0) return { run: null, filled: [] };
  const before = contents.chapters.slice(0, idx).map((c) => c.id);
  // The longest stretch of the player's run that is whole chapters, finished, in order.
  let keep = 0; const evs = run && Array.isArray(run.events) ? run.events : [];
  for (const ch of before) {
    const end = evs.findIndex((e, i) => i >= keep && e.type === 'chapter.end' && e.ch === ch);
    if (end < 0 || !evs.slice(keep, end).some((e) => e.type === 'chapter.start' && e.ch === ch)) break;
    keep = end + 1;
  }
  const start = keep ? { ...run, events: evs.slice(0, keep) } : null;
  const done = new Set(evs.slice(0, keep).filter((e) => e.type === 'chapter.end').map((e) => e.ch));
  const filled = before.filter((ch) => !done.has(ch));
  const g = playRoute({ contents, config, run: start, clock, newId, stop: (o, gg) => o.type === 'end' && gg.chapter() === before[before.length - 1] });
  return { run: g.run(), filled };
}
