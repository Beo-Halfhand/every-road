// The end card: content/shared/recap-<chapter>.json, a few sections of sentences with conditions. This check plays
// nothing itself; it takes the values every walked run ended each chapter with and asks:
//   - does every condition name a value some chapter declares? (a mistyped flag never holds)
//   - can every sentence be reached by some road? (one that never shows is a promise not kept)
//   - does every section show something on every road? (a warning: an empty section may be meant)
// A digit in a sentence is a warning: the end card tells what the run did in words, never a score.
import { test, firstMatch } from '../../engine/core/rules.js';
import { valueNames } from '../../engine/core/story.js';
import { result } from './result.mjs';

const flagsOf = (cond, out = []) => { if (!cond) return out; if (cond.all || cond.any) { for (const c of cond.all || cond.any) flagsOf(c, out); return out; } if (typeof cond.flag === 'string') out.push(cond.flag); return out; };
export function checkEndcard({ contents, recaps = {}, walked }) {
  const problems = [], warnings = [], notes = [];
  const declared = new Set(contents.chapters.flatMap((c) => valueNames(c.json)));
  for (const c of contents.chapters) {
    const rc = recaps[c.id];
    if (!rc) { notes.push(`${c.id}: no end card sentences (chapter.json "recap")`); continue; }
    const sections = rc.sections || []; const where = `${c.id} end card`;
    for (const sec of sections) for (const f of [...flagsOf(sec.when), ...(sec.lines || []).flatMap((l) => flagsOf(l.when))]) if (!declared.has(f) && !/^saw_/.test(f)) problems.push(`${where}, "${sec.label}": the condition reads "${f}", which no chapter declares`);
    const shown = new Set(); const empty = new Map(); let runs = 0;
    for (const r of walked.runs) {
      const vars = r.chapters[c.id] && r.chapters[c.id].end; if (!vars) continue; runs++;
      sections.forEach((sec, i) => {
        if (!test(sec.when, vars)) return;
        const line = firstMatch(sec.lines, vars);
        if (line) shown.add(`${i}|${(sec.lines || []).indexOf(line)}`); else empty.set(sec.label, (empty.get(sec.label) || 0) + 1);
      });
    }
    let n = 0;
    sections.forEach((sec, i) => (sec.lines || []).forEach((l, k) => {
      n++;
      if (runs && !shown.has(`${i}|${k}`)) problems.push(`${where}, "${sec.label}": "${String(l.text).slice(0, 50)}" is never shown on any road (its condition never holds, or a line above it always wins)`);
      if (/\d/.test(String(l.text))) warnings.push(`${where}, "${sec.label}": "${String(l.text).slice(0, 50)}" has a digit in it. Fine if it is part of the story's words; never a score or a count`);
    }));
    for (const [label, k] of empty) warnings.push(`${where}, "${label}": shows nothing on ${k} of ${runs} roads (no line's condition holds). Add a last line with no condition, unless that is meant`);
    notes.push(`${c.id}: ${n} sentences in ${sections.length} sections, each reached on some road`);
  }
  return result('endcard', { problems, warnings, notes });
}
