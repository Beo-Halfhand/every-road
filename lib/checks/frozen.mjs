// Frozen ids: once a chapter is live, people have saves inside it. Its choice points, their option ids and its
// values may then never be renamed or removed (words may change; new options may be added). The ids are frozen in
// fixtures/frozen.json when a chapter goes live (every-road record writes it for every live chapter), and every
// check compares today's chapter with it.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { result } from './result.mjs';
import { valueNames } from '../../engine/core/story.js';

export const frozenFile = (root) => join(root, 'fixtures', 'frozen.json');
export function shapeOf(c, graph) {
  return { points: Object.fromEntries((graph ? graph.points : []).map((p) => [p.id, p.options.map((o) => o.id).sort()])), values: valueNames(c.json).slice().sort() };
}
export function freezeLive(root, contents, graphs) {
  const f = frozenFile(root); const old = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  for (const c of contents.chapters) if (c.release === 'live' && !old[c.id]) old[c.id] = { frozen: new Date().toLocaleDateString('en-CA'), ...shapeOf(c, graphs[c.id]) };
  mkdirSync(join(root, 'fixtures'), { recursive: true }); writeFileSync(f, JSON.stringify(old, null, 1) + '\n');
  return old;
}
export function checkFrozen({ root, contents, graphs }) {
  const problems = [], notes = [];
  const f = frozenFile(root); const frozen = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  for (const c of contents.chapters) {
    if (c.release !== 'live') { notes.push(`${c.id}: on the preview, not frozen yet`); continue; }
    const was = frozen[c.id];
    if (!was) { problems.push(`${c.id} is live but its ids are not frozen: run every-road record --because "${c.id} goes live"`); continue; }
    const now = shapeOf(c, graphs[c.id]);
    for (const [pt, opts] of Object.entries(was.points)) {
      if (!now.points[pt]) { problems.push(`${c.id}: choice point "${pt}" is gone, and live saves stand on it`); continue; }
      for (const o of opts) if (!now.points[pt].includes(o)) problems.push(`${c.id}: option "${o}" at "${pt}" is gone, and live saves chose it`);
    }
    for (const v of was.values) if (!now.values.includes(v)) problems.push(`${c.id}: the value "${v}" is gone, and live saves hold it`);
    if (!problems.length) notes.push(`${c.id}: live, every frozen id still there`);
  }
  return result('frozen', { problems, notes });
}
