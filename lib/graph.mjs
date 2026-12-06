// The choice graph of a chapter: every choice point, its questions and options, and which point follows which.
// Made at build time from seeded random paths through the engine (cached by content hash); the engine walk
// then checks that it saw nothing the graph does not hold.
import { createGame } from '../engine/core/engine.js';

export function buildGraph(contents, chapterId, { paths = 1500, seed = 7, config = {} } = {}) {
  const ch = contents.chapters.find((c) => c.id === chapterId);
  const upTo = contents.chapters.findIndex((c) => c.id === chapterId);
  const solo = { chapters: contents.chapters.slice(0, upTo + 1) };   // a later chapter is reached by playing the ones before it
  const declared = new Map(ch.meta.points.map((p, i) => [p.id, { ...p, order: i, column: p.column || p.id, asks: new Set(), options: new Map(), reached: 0 }]));
  const edges = new Map(); const unknown = new Set();
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let n = 0; n < paths; n++) {
    const g = createGame({ contents: solo, config, clock: () => 0, newId: () => 'r_graph0', enforcePace: false });
    let from = 'start', via = '';
    for (let guard = 0; guard < 3000; guard++) {
      const o = g.observe();
      if (o.type === 'end') { if (g.actions().length) { g.act({ type: 'advance' }); from = 'start'; via = ''; continue; } const k = `${from}|${via}|end`; edges.set(k, (edges.get(k) || 0) + 1); break; }
      if (o.type !== 'choice') { g.act({ type: 'advance' }); continue; }
      if (o.chapter !== chapterId) { const all0 = g.listChoices(); g.act({ type: 'choose', id: all0[Math.floor(rnd() * all0.length)].id }); continue; }
      const pt = declared.get(o.point); if (!pt) { unknown.add(o.point || '(no point tag)'); }
      const all = g.listChoices();
      if (pt) {
        pt.reached++; pt.asks.add(o.ask);
        for (const c of all) { if (!pt.options.has(c.id)) pt.options.set(c.id, { id: c.id, hidden: c.hidden, labels: new Set() }); pt.options.get(c.id).labels.add(c.text); }
      }
      const k = `${from}|${via}|${o.point}`; edges.set(k, (edges.get(k) || 0) + 1);
      const pick = all[Math.floor(rnd() * all.length)].id;
      g.act({ type: 'choose', id: pick }); from = o.point; via = pick;
    }
  }
  const points = [...declared.values()].map((p) => ({
    id: p.id, scene: p.scene, kind: p.kind, title: p.title, column: p.column, order: p.order, reached: p.reached > 0, road: p.road || '', crew: p.crew || '',
    asks: [...p.asks], options: [...p.options.values()].map((o) => ({ id: o.id, hidden: o.hidden, labels: [...o.labels] })),
  }));
  const problems = [];
  for (const u of unknown) problems.push(`choice point "${u}" is not declared in ${chapterId}/chapter.json`);
  for (const p of points) if (!p.reached) problems.push(`declared point "${p.id}" was never reached in ${paths} paths`);
  return {
    graph: {
      chapter: chapterId, title: ch.meta.title, content: ch.hash, scenes: ch.meta.scenes, points,
      edges: [...edges.entries()].map(([k, n]) => { const [from, option, to] = k.split('|'); return { from, option, to, paths: n }; }),
      note: `Sampled from ${paths} seeded paths at build time.`,
    },
    problems,
  };
}
