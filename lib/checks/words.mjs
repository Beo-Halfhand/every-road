// Words on screen (LESSONS.md, 2026-11-18), from what the walk saw on every road:
//   No placeholder text in a question, an option or a screen (TODO, TBD, FIXME, lorem ipsum, "Option 2", a bare
//     "Outcome A").
//   A story's own never-words (story.config.json rules.neverWords: words that must never be on screen, such as a
//     system's jargon or a name the story dropped) are not on any screen, question or option.
//   A picture changes often enough: a run of more than rules.maxSameBg screens (default 4) on one picture is listed
//     (a warning: it is a judgement, and a held moment may want it).
//   A shake or a tremor has a sound on the same screen (a hit, a cue or a short sound): a warning.
import { result } from './result.mjs';

const PLACEHOLDER = [/\b(TODO|TBD|FIXME|XXX)\b/, /lorem ipsum/i, /^\s*(option|choice|outcome)\s*[0-9A-Z]\s*$/i, /\[\s*(placeholder|insert|text here)[^\]]*\]/i];

export function checkWords({ config, walked }) {
  const problems = new Set(), warnings = new Set(), notes = [];
  const rules = config.rules || {};
  const never = (rules.neverWords || []).filter((w) => typeof w === 'string' && w.trim());
  const neverRe = never.length ? new RegExp(`\\b(${never.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i') : null;
  const look = (where, text) => {
    const t = String(text || '');
    for (const re of PLACEHOLDER) if (re.test(t)) { problems.add(`${where}: placeholder text ("${t.slice(0, 60)}")`); break; }
    const m = neverRe && neverRe.exec(t); if (m) problems.add(`${where}: "${m[1]}" is one of this story's never-words ("${t.slice(0, 60)}")`);
  };
  for (const a of walked.asks || []) { look(`${a.id || a.point} question`, a.ask); for (const o of a.options || []) look(`${a.id || a.point} option`, o); }
  const maxSame = Number.isFinite(rules.maxSameBg) ? rules.maxSameBg : 4;
  const longest = {};
  for (const r of walked.runs) for (const [ch, C] of Object.entries(r.chapters)) {
    let run = 0, bg = '';
    C.text.forEach((t, i) => {
      const tags = C.tags[i] || {};
      look(`${ch} scene ${C.at[i]}`, t);
      if (typeof tags.bg === 'string' && tags.bg !== bg) { bg = tags.bg; run = 1; } else run++;
      if (run > (longest[ch] || { n: 0 }).n) longest[ch] = { n: run, bg, at: C.at[i] };
      const fx = tags.fx || [];
      if (fx.some((x) => x === 'shake' || x === 'tremor') && !tags.hit && !tags.cue && !(tags.sfx || []).length) warnings.add(`${ch} scene ${C.at[i]}: a ${fx.includes('shake') ? 'shake' : 'tremor'} with no sound on its screen ("${String(t).slice(0, 40)}…"): add a hit:, cue: or sfx:`);
    });
  }
  for (const [ch, l] of Object.entries(longest)) if (l.n > maxSame) warnings.add(`${ch}: ${l.n} screens in a row on the picture "${l.bg}" (scene ${l.at}); more than ${maxSame} (rules.maxSameBg): a new picture or a variant?`);
  notes.push(`${(walked.asks || []).length} questions and their options, and every screen of ${walked.runs.length} runs, read${never.length ? `; ${never.length} never-word${never.length === 1 ? '' : 's'}` : ''}; the longest run on one picture: ${Object.entries(longest).map(([ch, l]) => `${ch} ${l.n}`).join(', ') || 'none'}`);
  return result('words on screen', { problems: [...problems], warnings: [...warnings], notes });
}
