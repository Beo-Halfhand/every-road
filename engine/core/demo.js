// Demo mode's words (UX rules D1 to D5): what the notes say, worked out from the story's own data, so any story that
// turns demo mode on gets them free. Pure: no screen, no storage. The renderer (engine/ui/main.js) shows them; the
// tests and the browser check read the same functions.
//
//   carryLine(contents, ch, point)          the note at a choice a later chapter reads, or null
//   gameLine(kind, verb, first)              the note at the first small game of each kind, or null (a timed choice)
//   payoffNote(contents, recaps, ch, value, vars)    { kicker, text } for a "# payoff:<value>" screen
//   roadsFor(contents, recaps, ch, vars, paid)       the "Your roads" rows for a chapter's end card
//
// Where the words come from: chapter.json "reads" (which value, from which point, which scenes it changes), the
// points' own "demo" lines, the recap files' sentences (recap-<ch>.json already has one for every value), and the
// small-game list. Never which option is better (rule D4): a note says a choice carries, and where.
import { firstMatch } from './rules.js';

// What the reader's hand does in each small game (a timed choice is a choice: it gets no note).
export const GAME_WORDS = { tap: 'one tap, in time', hold: 'press and hold', grip: 'press and keep hold', trace: 'drag along the line', dice: 'throw the die', runes: 'take one of three', layers: 'drag to read', gather: 'a short game of its own' };
// The author's rules for small games (UX rules M1 to M3), said once, in the first small-game note of a run.
export const GAME_RULE = 'Authors match the game to the verb, never use one twice in a row, and add one new kind a chapter.';
// verb: what the character does here (the point's "verb" in chapter.json): "because here you push". first: this is
// the first small-game note of the run, so it carries the rule.
export function gameLine(kind, verb = '', first = true) {
  if (!GAME_WORDS[kind]) return null;
  const what = `${GAME_WORDS[kind]}${verb ? `, because here you ${verb}` : ''}`;
  return first ? `This is a small game: ${what}. ${GAME_RULE}` : `A small game: ${what}.`;
}

const idx = (contents, ch) => contents.chapters.findIndex((c) => c.id === ch);
const norm = (r) => (typeof r === 'string' ? { value: r, from: '' } : r || {});
const sceneNums = (c, scenes) => [...new Set((scenes || []).map((s) => c.meta.scenes.findIndex((x) => x.id === s) + 1).filter((n) => n > 0))].sort((a, b) => a - b);
// Does a recap condition name this value anywhere ({ flag, is }, { all: [...] }, { any: [...] }, { not: ... })?
const mentions = (w, v) => !!w && typeof w === 'object' && (w.flag === v || Object.values(w).some((x) => (Array.isArray(x) ? x.some((y) => mentions(y, v)) : mentions(x, v))));
// The chapter a read comes from: its "from" ("ch1:lighten"), or the nearest earlier chapter whose recap names it.
function sourceOf(contents, recaps, laterIdx, r) {
  if (r.from && r.from.includes(':')) return r.from.split(':')[0];
  for (let i = laterIdx - 1; i >= 0; i--) { const id = contents.chapters[i].id; if (sectionFor(recaps[id], r.value)) return id; }
  return laterIdx > 0 ? contents.chapters[laterIdx - 1].id : null;
}
function sectionFor(recap, v) {
  return ((recap && recap.sections) || []).find((s) => mentions(s.when, v) || (s.lines || []).some((l) => mentions(l.when, v))) || null;
}
// The recap's own sentence for a value, as this run has it: [label, sentence], or null.
function recapLine(recap, v, vars) {
  const sec = sectionFor(recap, v); if (!sec) return null;
  const line = firstMatch(sec.lines || [], vars || {}); return line ? [sec.label, line.text] : null;
}

// The later chapters' reads that come from this point: [{ c, n, r, scenes }], nearest chapter first.
export function carriesFrom(contents, ch, point) {
  const at = idx(contents, ch); if (at < 0) return [];
  const out = [];
  contents.chapters.slice(at + 1).forEach((c, k) => {
    for (const r0 of c.meta.reads || []) { const r = norm(r0); if (r.from === `${ch}:${point}`) out.push({ c, n: at + k + 2, r, scenes: sceneNums(c, r.scenes) }); }
  });
  return out;
}
// "It changes the first scene of Chapter 2." The nearest chapter that reads it; its first scene that changes.
export function carryLine(contents, ch, point) {
  const pt = ((contents.chapters[idx(contents, ch)] || {}).meta || { points: [] }).points.find((p) => p.id === point) || {};
  const hits = carriesFrom(contents, ch, point);
  if (!hits.length) return null;
  if (typeof pt.demo === 'string' && pt.demo.trim()) return pt.demo.trim();
  const { n, scenes } = hits[0];
  const where = !scenes.length ? `Chapter ${n}` : scenes[0] === 1 ? `the first scene of Chapter ${n}` : `scene ${scenes[0]} of Chapter ${n}`;
  return `Pay attention to this one. It changes ${where}.`;
}

// A "# payoff:<value>" screen: { kicker, text }. The read's own "payoff" words when it has them (one line, or one per
// value), else the earlier chapter's recap sentence for what this run chose.
export function payoffNote(contents, recaps, ch, value, vars) {
  const at = idx(contents, ch); const c = contents.chapters[at]; if (!c) return null;
  const r = (c.meta.reads || []).map(norm).find((x) => x.value === value); if (!r) return null;
  const src = sourceOf(contents, recaps, at, r); const n = idx(contents, src) + 1;
  const v = vars ? vars[value] : undefined;
  const own = typeof r.payoff === 'string' ? r.payoff : r.payoff && typeof r.payoff === 'object' ? r.payoff[String(v)] : '';
  if (own) return { kicker: `From your Chapter ${n}`, text: own };
  const line = recapLine(recaps[src], value, vars);
  if (line) return { kicker: `From your Chapter ${n} · ${line[0]}`, text: line[1] };
  return { kicker: `From your Chapter ${n}`, text: 'This comes from a choice you made there.' };
}

const listIds = (ids) => (ids.length === 1 ? `screen ${ids[0]}` : `screens ${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]}`);
const landsWords = (n, nums) => {
  if (!nums.length) return `Changes Chapter ${n}`;
  if (nums.length === 1) return `Changes Chapter ${n}, scene ${nums[0]}`;
  const run = nums.every((x, i) => i === 0 || x === nums[i - 1] + 1);
  return run ? `Changes Chapter ${n}, scenes ${nums[0]} to ${nums[nums.length - 1]}` : `Changes Chapter ${n}, scenes ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
};
// The "Your roads" card on a chapter's end card (rule D4): every carry made in this chapter and where it lands, then
// every carry from an earlier chapter that came back in this one, with the screens it came back on (paid: { value:
// ["2·1·1", ...] }, what this run was shown). Rows: { kind: 'made' | 'back', label, line, lands }.
export function roadsFor(contents, recaps, ch, vars, paid = {}) {
  const at = idx(contents, ch); if (at < 0) return [];
  const rows = [], seen = new Set();
  contents.chapters.slice(at + 1).forEach((c, k) => {
    for (const r0 of c.meta.reads || []) {
      const r = norm(r0); if (seen.has(r.value) || sourceOf(contents, recaps, at + k + 1, r) !== ch) continue;
      seen.add(r.value);
      const point = r.from && r.from.includes(':') ? r.from.split(':')[1] : '';
      const pt = (contents.chapters[at].meta.points || []).find((p) => p.id === point);
      const line = recapLine(recaps[ch], r.value, vars);
      rows.push({ kind: 'made', label: (line && line[0]) || (pt && pt.title) || r.value, line: line ? line[1] : '', lands: landsWords(at + k + 2, sceneNums(c, r.scenes)) });
    }
  });
  const here = contents.chapters[at];
  for (const r0 of here.meta.reads || []) {
    const r = norm(r0); const ids = paid[r.value]; if (!ids || !ids.length) continue;
    const note = payoffNote(contents, recaps, ch, r.value, vars);
    rows.push({ kind: 'back', label: note.kicker.replace(/^From your /, 'From '), line: note.text, lands: `Came back at ${listIds(ids)}` });
  }
  return rows;
}
