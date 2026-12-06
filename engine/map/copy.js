// "Copy my map": the run's choices as plain data, in words: chapter, question, the option picked and the ones not
// picked. Never a hidden value: it is made from the same player's view the map draws (the read API's events and the
// chapter's graph), and carries labels and ids only. Two copies can be put side by side (lib/compare.mjs) to say
// where two players parted and what each never saw.
export const MAP_KIND = 'every-road map';
export function mapCopy({ game, title, chapters, events, graphs, reached = [] }) {
  const out = { kind: MAP_KIND, version: 1, game, title, chapters: [] };
  for (const c of chapters) {
    const graph = graphs[c.id]; const mine = events.filter((e) => e.ch === c.id && e.point && !String(e.point).startsWith('spot.'));
    const here = reached.find((x) => x.id === c.id);
    if (!graph || (!mine.length && !here)) continue;
    const byPoint = new Map(mine.map((e) => [e.point, e]));
    const choices = [];
    for (const p of [...graph.points].sort((a, b) => a.order - b.order)) {
      const ev = byPoint.get(p.id); if (!ev) continue;
      const scene = graph.scenes.findIndex((s) => s.id === p.scene);
      choices.push({ point: p.id, scene: scene >= 0 ? `Scene ${scene + 1} · ${graph.scenes[scene].title}` : '', question: ev.ask || p.title, picked: ev.label, pickedId: ev.id, ...(ev.by === 'timer' ? { timer: true } : {}), notPicked: p.options.filter((o) => o.id !== ev.id).map((o) => o.labels[0]) });
    }
    out.chapters.push({ id: c.id, n: chapters.indexOf(c) + 1, title: graph.title || c.title || '', finished: !!(here && here.finished), choices });
  }
  return out;
}
