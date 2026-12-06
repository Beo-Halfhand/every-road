// Screen IDs: "2·1·4" is chapter 2, scene 1, the 4th screen of that scene. A choice sits under the passage above it
// and shares its ID (a choice with no passage above it is a screen of its own and gets the next number). The dev
// sandbox shows them; `every-road show <id>` prints one; an author and their agent talk in them.
//
// Pure: no screen, no storage. The same map is built in the browser (dev sandbox) and in Node (show).
//   chapterNo(contents, id)        1-based
//   sceneNo(contents, ch, scene)   1-based, 0 if unknown
//   idFor(contents, game, obs)     the ID of what the game shows now
//   kindOf(obs)                    plain choice, timed choice, hold, tap, drag, touch (optional), or '' for a line
//   parseId("2·1·4" | "2.1.4" | "2 1 4" | "2·1")   -> [2, 1, 4] or [2, 1]; null if not an ID
//   buildMap({ contents, config, createGame, roadChoice, clock, newId, tries })
//       { road: { screens, run }, off: [...] }. The story's own road through every chapter (chapter.json "road"),
//       every screen on it in order, and the input screens only other roads reach (found on `tries` random roads,
//       each with the run that reaches it). A screen: { ch, scene, id, type, kind, point, ask, text, n, run? }; n is
//       how many events the run had when the screen was shown (cut the run there to stand on it).
export const KINDS = { timed: 'timed choice', hold: 'hold', tap: 'tap', grip: 'grip', trace: 'trace', dice: 'dice', runes: 'three to pick from', layers: 'drag', gather: 'gather', whistle: 'whistle', tug: 'tug', lift: 'lift' };
export function kindOf(o) {
  if (!o || o.type !== 'choice') return o && o.find ? 'find' : o && o.spots && o.spots.length ? 'touch (optional)' : '';
  if (o.game) return KINDS[o.game.id] || 'other';
  return o.timed > 0 ? 'timed choice' : 'plain choice';
}
export const chapterNo = (contents, id) => contents.chapters.findIndex((c) => c.id === id) + 1;
export function sceneNo(contents, ch, sceneId) { const c = contents.chapters.find((x) => x.id === ch); return c ? c.meta.scenes.findIndex((s) => s.id === sceneId) + 1 : 0; }
export function idFor(contents, g, o) {
  const n = chapterNo(contents, g.chapter());
  if (o && o.type === 'end') return `${n}·end`;
  const sc = g.screen(); return `${n}·${sceneNo(contents, g.chapter(), sc.scene) || '?'}·${sc.n || 1}`;
}
export function parseId(s) {
  const parts = String(s || '').trim().split(/[·.\-\s:]+/).filter(Boolean).map(Number);
  if (!parts.length || parts.length > 3 || parts.some((x) => !Number.isInteger(x) || x < 1)) return null;
  return parts;
}

export function buildMap({ contents, config, createGame, roadChoice, clock = () => 0, newId = () => 'r_screens', tries = 80 }) {
  const road = { screens: [], run: null };
  const off = new Map();
  const walk = (choose, record) => {
    const g = createGame({ contents, config, clock, newId, enforcePace: false });
    for (let guard = 0; guard < 20000; guard++) {
      const acts = g.actions(); if (!acts.length) break;
      const o = g.observe();
      if (o.type === 'line' || o.type === 'choice' || o.type === 'end') record(o, g);
      if (o.type === 'choice') {
        const plays = acts.filter((a) => a.type === 'play' && a.input);   // a full-screen mini-game: one of its plain moves
        if (plays.length) { g.act(choose.play(plays), { by: 'script' }); continue; }
        const all = g.listChoices(); const c = choose.pick(g, o, all);
        g.act(c.hidden ? { type: 'wait' } : { type: 'choose', id: c.id }, { by: c.hidden ? 'timer' : 'script' }); continue;
      }
      g.act({ type: 'advance' });
    }
    return g;
  };
  const shot = (o, g, id) => ({
    ch: g.chapter(), scene: o.type === 'end' ? '' : g.screen().scene, id, type: o.type, kind: kindOf(o), point: o.point || '',
    ask: o.type === 'choice' ? (o.ask || o.point) : '', text: o.type === 'line' ? o.text : '', n: g.eventCount(),
    tags: o.type === 'line' ? o.tags : o.type === 'choice' ? { timed: o.timed, hold: o.hold, game: o.game ? o.game.id : '' } : {},
    spots: o.type === 'line' ? (o.spots || []).map((sp) => sp.id) : [],
  });
  let lastLine = null;   // the passage above a choice: a choice shares its ID only when it sits right under one
  const rg = walk({ play: (p) => p[0], pick: (g, o, all) => roadChoice(g.meta(), o, all) }, (o, g) => {
    const id = o.type === 'choice' && lastLine && lastLine.next ? lastLine.id : idFor(contents, g, o);
    lastLine = o.type === 'line' ? { id, next: !!o.choiceNext } : null;
    road.screens.push(shot(o, g, id));
  });
  road.run = rg.run();
  const onRoad = new Set(road.screens.filter((s) => s.type === 'choice').map((s) => `${s.ch}:${s.point}`));
  for (let i = 0; i < tries; i++) {
    let s = (i + 1) * 2654435761 >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const found = []; let line = null;
    const g = walk({ play: (p) => p[Math.floor(rnd() * p.length)], pick: (gg, o, all) => all[Math.floor(rnd() * all.length)] }, (o, gg) => {
      const id = o.type === 'choice' && line && line.next ? line.id : idFor(contents, gg, o);
      line = o.type === 'line' ? { id, next: !!o.choiceNext } : null;
      if (o.type === 'choice' && !onRoad.has(`${gg.chapter()}:${o.point}`) && !off.has(`${gg.chapter()}:${o.point}`)) found.push(shot(o, gg, id));
    });
    if (found.length) { const run = g.run(); for (const f of found) if (!off.has(`${f.ch}:${f.point}`)) off.set(`${f.ch}:${f.point}`, { ...f, run }); }
  }
  return { road, off: [...off.values()] };
}
