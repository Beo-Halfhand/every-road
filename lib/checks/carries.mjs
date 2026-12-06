// Carries: a later chapter that says it reads a value from an earlier one ("reads": [{ value, from, scenes? }] in its
// chapter.json) must really change what it shows because of it. For each value read, the check takes real starting
// points from the walk (everything the chapter was handed), changes only that one value to another value the walk
// saw it take, plays the chapter twice along the same road, and compares the words. If no pair of starts ever gives
// different words, the carry is not real. It also fails when the chapter's story does not declare the value (the
// engine hands over only values a chapter declares) or when no earlier chapter ever sets it.
import { createGame } from '../../engine/core/engine.js';
import { roadChoice } from '../../engine/core/route.js';
import { plain } from '../walk.mjs';
import { valueNames } from '../../engine/core/story.js';
import { result } from './result.mjs';

function playAlone(c, config, carry) {
  const g = createGame({ contents: { chapters: [c] }, config, carry, enforcePace: false });
  const shown = [];
  for (let guard = 0; guard < 20000; guard++) {
    const o = g.observe();
    if (o.type === 'end') break;
    if (o.type === 'choice') { const all = g.listChoices(); const pick = roadChoice(g.meta(), o, all); g.act(pick.hidden ? { type: 'wait' } : { type: 'choose', id: pick.id }, { by: 'script' }); continue; }
    const b = g.act({ type: 'advance' }).beat;
    if (b.type === 'line') shown.push({ scene: b.scene, text: plain(b.text) });
  }
  return shown;
}

export function checkCarries({ contents, config, walked }) {
  const problems = [], warnings = [], notes = [];
  // Payoff tags (demo mode, rule D3): "# payoff:<value>" marks the screen where a carry pays off ("# payoff:a,b" where
  // two land on one screen). Each must name a value its chapter reads; "# payoffat:<n>" (which paragraph a note sits
  // above, from the first; "2,3" for two) is whole numbers.
  const payoffs = {};
  for (const r of walked.runs) for (const [ch, C] of Object.entries(r.chapters)) for (const t of C.tags) {
    if (t.payoff !== undefined) for (const v of String(t.payoff).split(',')) (payoffs[ch] ||= new Set()).add(v.trim());   // one value, or several on one screen
    if (t.payoffat !== undefined && !String(t.payoffat).split(',').every((x) => Number.isInteger(Number(x)) && Number(x) >= 1)) problems.push(`${ch}: payoffat:${t.payoffat}: the paragraph each note sits above, whole numbers from 1`);
  }
  for (const [ch, vals] of Object.entries(payoffs)) {
    const c = contents.chapters.find((x) => x.id === ch); const reads = new Set(((c && c.meta.reads) || []).map((x) => (typeof x === 'string' ? x : x.value)));
    for (const v of vals) {
      if (v === 'true' || !v) problems.push(`${ch}: a payoff tag needs the value it pays off (payoff:<value>)`);
      else if (!reads.has(v)) problems.push(`${ch}: payoff:${v}, but the chapter does not read "${v}" (chapter.json "reads": ${[...reads].join(', ') || 'none'})`);
    }
    if (vals.size) notes.push(`${ch}: payoff tags for ${[...vals].join(', ')}`);
  }
  contents.chapters.forEach((c, idx) => {
    const reads = c.meta.reads || [];
    const declared = valueNames(c.json);
    const earlier = contents.chapters.slice(0, idx);
    const setEarlier = new Set(earlier.flatMap((e) => valueNames(e.json)));
    if (idx > 0) {
      const handed = declared.filter((v) => setEarlier.has(v) && !reads.some((r) => r.value === v));
      if (handed.length) warnings.push(`${c.id}: carried in but not listed in "reads": ${handed.join(', ')}`);
    }
    if (!reads.length) return;
    if (idx === 0) { problems.push(`${c.id}: the first chapter lists "reads", but nothing comes before it`); return; }
    const starts = walked.runs.map((r) => r.chapters[c.id] && r.chapters[c.id].start).filter(Boolean);
    for (const rd of reads) {
      const v = rd.value;
      if (!declared.includes(v)) { problems.push(`${c.id}: reads "${v}" but its story does not declare it (add VAR ${v} = … to ${c.meta.story})`); continue; }
      if (!setEarlier.has(v)) { problems.push(`${c.id}: reads "${v}", but no earlier chapter has a value called "${v}"`); continue; }
      const seen = [...new Set(walked.runs.map((r) => JSON.stringify(r.chapters[c.id] && r.chapters[c.id].start ? r.chapters[c.id].start[v] : undefined)))].filter((x) => x !== undefined).map((x) => JSON.parse(x));
      if (seen.length < 2) { problems.push(`${c.id}: "${v}" came into the chapter with only one value on every run the walk played (${JSON.stringify(seen[0])}): no earlier choice changes it`); continue; }
      const scenes = Array.isArray(rd.scenes) && rd.scenes.length ? new Set(rd.scenes) : null;
      const pick = (shown) => JSON.stringify(shown.filter((x) => !scenes || scenes.has(x.scene)).map((x) => x.text));
      let changed = 0, tried = 0;
      for (const start of starts.slice(0, 40)) {
        const base = pick(playAlone(c, config, start));
        for (const other of seen) {
          if (JSON.stringify(other) === JSON.stringify(start[v])) continue;
          tried++;
          if (pick(playAlone(c, config, { ...start, [v]: other })) !== base) changed++;
        }
        if (changed) break;
      }
      if (!changed) problems.push(`${c.id}: reads "${v}", but the words${scenes ? ` in ${[...scenes].join(', ')}` : ''} come out the same whatever it is (${tried} pairs tried)`);
      else notes.push(`${c.id}: "${v}" changes what the chapter shows${scenes ? ` in ${[...scenes].join(', ')}` : ''}`);
    }
  });
  return result('carries', { problems, warnings, notes });
}
