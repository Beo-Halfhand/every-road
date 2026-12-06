// Beats: the moments that must land on every road. Each chapter lists them in chapter.json ("beats": [{ id, anchor }]),
// where the anchor is a few words that appear on screen at that moment. Every run the walk played must show every
// anchor of the chapter, in the listed order.
import { result } from './result.mjs';
const norm = (t) => String(t).toLowerCase().replace(/[“”"’']/g, '').replace(/\s+/g, ' ').trim();

export function checkBeats({ contents, walked }) {
  const problems = [], warnings = [], notes = [];
  for (const c of contents.chapters) {
    const beats = c.meta.beats || [];
    if (!beats.length) { warnings.push(`${c.id}: no beats listed. Name the moments that must happen on every road (chapter.json "beats").`); continue; }
    const seen = new Set();
    for (const b of beats) { if (seen.has(b.id)) problems.push(`${c.id}: beat "${b.id}" listed twice`); seen.add(b.id); }
    const missing = new Map(), order = new Map(); let runs = 0;
    for (const r of walked.runs) {
      const ch = r.chapters[c.id]; if (!ch) continue; runs++;
      const text = norm(ch.text.join(' '));
      let from = 0;
      for (const b of beats) {
        const i = text.indexOf(norm(b.anchor), from);
        if (i < 0) { if (text.includes(norm(b.anchor))) order.set(b.id, (order.get(b.id) || 0) + 1); else missing.set(b.id, (missing.get(b.id) || 0) + 1); continue; }
        from = i + 1;
      }
    }
    for (const [id, n] of missing) problems.push(`${c.id}: beat "${id}" is missing on ${n} of ${runs} runs (its anchor never appears)`);
    for (const [id, n] of order) problems.push(`${c.id}: beat "${id}" comes out of order on ${n} of ${runs} runs`);
    if (!missing.size && !order.size) notes.push(`${c.id}: ${beats.length} beat${beats.length === 1 ? '' : 's'} on all ${runs} runs, in order`);
  }
  return result('beats', { problems, warnings, notes });
}
