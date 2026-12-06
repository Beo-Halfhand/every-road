// every-road compare <a.json> <b.json>: two copied choice maps side by side. Says, chapter by chapter, where the two
// runs parted (the first question they answered differently), every question only one of them was asked, and the
// options each one never took. Words only; a copied map has no hidden values in it.
import { readFileSync } from 'node:fs';
import { MAP_KIND } from '../engine/map/copy.js';

export function readMap(file) {
  const m = JSON.parse(readFileSync(file, 'utf8'));
  if (m.kind !== MAP_KIND || !Array.isArray(m.chapters)) throw new Error(`${file} is not a copied choice map ("Copy my map" on the map page)`);
  return m;
}
export function compareMaps(a, b, { names = ['A', 'B'] } = {}) {
  if (a.game !== b.game) throw new Error(`the two maps are from different stories (${a.game}, ${b.game})`);
  const [A, B] = names; const chapters = [];
  const ids = [...new Set([...a.chapters, ...b.chapters].map((c) => c.id))].sort((x, y) => Number(x.slice(2)) - Number(y.slice(2)));
  for (const id of ids) {
    const ca = a.chapters.find((c) => c.id === id), cb = b.chapters.find((c) => c.id === id);
    const title = (ca || cb).title, n = (ca || cb).n;
    if (!ca || !cb) { chapters.push({ id, n, title, only: ca ? A : B }); continue; }
    const pa = new Map(ca.choices.map((x) => [x.point, x])), pb = new Map(cb.choices.map((x) => [x.point, x]));
    const order = [...new Set([...ca.choices.map((x) => x.point), ...cb.choices.map((x) => x.point)])];
    let parted = null; const same = [], differ = [], onlyA = [], onlyB = [];
    for (const p of order) {
      const x = pa.get(p), y = pb.get(p);
      if (x && y) { if (x.pickedId === y.pickedId) same.push(x); else { differ.push({ question: x.question, a: x.picked, b: y.picked, scene: x.scene }); if (!parted) parted = differ[differ.length - 1]; } }
      else if (x) onlyA.push(x); else onlyB.push(y);
    }
    const untaken = (mine, other) => mine.map((x) => ({ question: x.question, never: x.notPicked.filter((o) => !(other.get(x.point) && other.get(x.point).picked === o)) })).filter((x) => x.never.length);
    chapters.push({ id, n, title, same: same.length, parted, differ, onlyA, onlyB, neverA: untaken(ca.choices, pb), neverB: untaken(cb.choices, pa) });
  }
  return { game: a.game, title: a.title, names, chapters };
}
export function compareText(r) {
  const [A, B] = r.names; const L = [`${r.title}: ${A} and ${B}`];
  for (const c of r.chapters) {
    L.push('', `Chapter ${c.n}: ${c.title}`);
    if (c.only) { L.push(`  Only ${c.only} has reached it.`); continue; }
    L.push(c.parted ? `  Parted at "${c.parted.question}" (${c.parted.scene}): ${A} picked "${c.parted.a}", ${B} picked "${c.parted.b}".` : `  The same road: all ${c.same} answers alike.`);
    for (const d of c.differ.slice(1)) L.push(`  Also "${d.question}": ${A} "${d.a}", ${B} "${d.b}".`);
    for (const x of c.onlyA) L.push(`  Only ${A} was asked "${x.question}" (picked "${x.picked}").`);
    for (const x of c.onlyB) L.push(`  Only ${B} was asked "${x.question}" (picked "${x.picked}").`);
    const both = (list, who) => { const never = list.flatMap((x) => x.never.map((o) => `"${o}"`)); if (never.length) L.push(`  ${who} never took: ${never.join(', ')}.`); };
    both(c.neverA, A); both(c.neverB, B);
  }
  return L.join('\n');
}
