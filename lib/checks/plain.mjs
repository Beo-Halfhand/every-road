// Plain language (UX rule D6), for a story marked demo (features.demo): a demo story has to read with no effort, so
// the reader's attention goes to what the engine does. Every screen the walk was shown, and every question and
// option, is read sentence by sentence:
//
//   long sentences   more than `plain.maxSentenceWords` words (18 unless the story says otherwise)
//   hard words       three syllables or more once a plain ending is taken off (-s, -es, -ed, -ing, -ly), and not a
//                    name, not on the engine's list of long words everyone knows (EASY), and not on the story's own
//                    list (`plain.allow`: its people, its places, the two or three words it cannot do without)
//
// Each finding names its screen ID ("1·2·5"), so the author and their agent can go straight to it (every-road show
// 1·2·5). The whole list goes to build/plain-language.txt. Findings are warnings unless the story sets
// "plain": { "strict": true }, which makes them fail the check. Syllables are counted by rule, not by dictionary: a
// word wrongly flagged goes on `plain.allow`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { result } from './result.mjs';

export const PLAIN_DEFAULTS = { maxSentenceWords: 18, allow: [], strict: false };
// Long words everyone knows. Base forms: plain endings are taken off before a word is looked up.
export const EASY = new Set(`about above across after again against ago almost alone along already also although always among
another answer anybody anymore anyone anything anyway anywhere animal afternoon area around away
banana beautiful because before began begin behind believe below beside between bicycle body
camera careful carry century certain company computer continue corner couple cover
dangerous daughter decide deliver different difficult direction disappear discover dinosaur
easy either electric elephant eleven empty enemy energy engine enjoy enough enter evening
ever every everybody everyone everything everywhere exactly example excited exercise explain
family famous favorite favourite february final finally follow forever forget forgotten forward
general government grandfather grandmother grandparent
happen happy heavy hello history holiday hospital however hundred hungry
idea imagine important impossible inside instead interesting into island
january july june
kangaroo kitchen
lady later library little lucky
magazine many maybe medicine memory million minute money morning mountain museum music mystery
natural nearly neighbor neighbour never newspaper nobody nothing november
ocean october officer okay only open operate opposite orange order ordinary other over
paper parent party people period person piano picture police popular possible potato pretty probably problem promise
quiet quite radio ready real really reason remember restaurant river
saturday second secret september serious seven several similar somebody someone something sometimes somewhere sorry
story strawberry sudden suddenly sugar summer sunday
table telephone television terrible therefore thousand today together tomato tomorrow tonight toward towards
umbrella uncle under underneath understand understood until unusual upon usual usually
vacation vegetable very video village visit visitor
water weather wednesday welcome whatever whenever wherever whoever window winter without woman women wonderful
yellow yesterday yourself
buffalo cattle chicken horses saddle stable umbrella lantern lightning thunder shoulder blanket anyhow already
going doing being having seeing saying nothing during evening morning anything everything`.split(/\s+/).filter(Boolean));

export function syllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, ''); if (w.length <= 3) return w ? 1 : 0;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const m = w.match(/[aeiouy]{1,2}/g); return m ? m.length : 1;
}
// With a whole-syllable ending counted as one (care-less, kind-ness, hope-ful, pay-ment), so a silent e before it is not.
const ENDING = /(less|ness|ful|ment)$/;
const count = (w) => (ENDING.test(w) && w.replace(ENDING, '').length >= 3 ? syllables(w.replace(ENDING, '')) + 1 : syllables(w));
// The word with a plain ending taken off, for the count and for the lists: walked -> walk, carries -> carry.
export function baseOf(word) {
  let w = String(word).toLowerCase().replace(/[’']s$/, '').replace(/[^a-z]/g, '');
  const tries = [[/ies$/, 'y'], [/ily$/, 'y'], [/ly$/, ''], [/ing$/, ''], [/ing$/, 'e'], [/ed$/, ''], [/ed$/, 'e'], [/es$/, ''], [/s$/, '']];
  const out = [w]; for (const [re, to] of tries) if (re.test(w) && w.replace(re, to).length >= 3) out.push(w.replace(re, to));
  for (const b of out.slice(1)) { const d = b.replace(/([^aeiou])\1$/, '$1'); if (d !== b) out.push(d); }   // stopped -> stop
  return out;
}
// Is it a hard word? name: it stood capitalised in the middle of a sentence. allow: a Set of the story's own words.
export function isHard(word, { allow = new Set(), name = false } = {}) {
  if (name) return false;
  const forms = baseOf(word); if (!forms[0] || forms[0].length < 6) return false;
  if (forms.some((f) => EASY.has(f) || allow.has(f))) return false;
  return Math.min(...forms.map(count)) >= 3;
}
const SHORT = /\b(Mr|Mrs|Ms|Dr|St|Mt|No)\.$/;
// A screen's text as sentences: paragraph marks, speaker names and portrait keys are not words.
export function sentencesOf(text) {
  const out = [];
  for (const para of String(text || '').split(/\s*¶\s*/)) {
    const p = para.trim().replace(/^\^[a-z_]+ /, '').replace(/^@[\p{L}][\p{L}\p{N} .'’-]{0,38}?: /u, '').replace(/^◆\s*/, '');
    let cur = '';
    for (const piece of p.split(/(?<=[.!?…]["”’)]*)\s+/)) {
      cur = cur ? `${cur} ${piece}` : piece;
      if (SHORT.test(cur)) continue;
      if (cur.trim()) out.push(cur.trim()); cur = '';
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out;
}
export const wordsOfSentence = (s) => (String(s).match(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu) || []);
// What is hard about one sentence: { words, long, hard: [...] }.
export function readSentence(s, { max = PLAIN_DEFAULTS.maxSentenceWords, allow = new Set() } = {}) {
  const ws = wordsOfSentence(s); const hard = [];
  ws.forEach((w, i) => {
    for (const part of w.split('-')) {
      if (!/^\p{L}/u.test(part)) continue;
      const name = i > 0 && /^\p{Lu}/u.test(part);
      const shown = part.toLowerCase().replace(/[’']s?$/, '');
      if (isHard(part, { allow, name }) && !hard.includes(shown)) hard.push(shown);
    }
  });
  return { words: ws.length, long: ws.length > max, hard };
}

const order = (a, b) => { const x = a.split('·').map(Number), y = b.split('·').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
export function checkPlain({ root, config, walked }) {
  const P = { ...PLAIN_DEFAULTS, ...(config.plain || {}) };
  const allow = new Set((P.allow || []).flatMap((w) => baseOf(w)));
  const by = new Map();   // screen ID -> { long: Map(sentence -> words), hard: Set }
  const at = (id) => { if (!by.has(id)) by.set(id, { long: new Map(), hard: new Set() }); return by.get(id); };
  let sentences = 0, words = 0, syl = 0, longN = 0; const hardCount = new Map(); const seen = new Set();
  const read = (id, text) => {
    for (const s of sentencesOf(text)) {
      const fresh = !seen.has(s); seen.add(s);
      const r = readSentence(s, { max: P.maxSentenceWords, allow });
      if (fresh) { sentences++; words += r.words; syl += wordsOfSentence(s).reduce((a, w) => a + syllables(w), 0); if (r.long) longN++; for (const h of r.hard) hardCount.set(h, (hardCount.get(h) || 0) + 1); }
      if (r.long) at(id).long.set(s, r.words);
      for (const h of r.hard) at(id).hard.add(h);
    }
  };
  for (const sc of walked.screens || []) read(sc.id, sc.text);
  for (const a of walked.asks || []) { read(a.id, a.ask); for (const o of a.options) read(a.id, o); }
  const ids = [...by.keys()].filter((id) => by.get(id).long.size || by.get(id).hard.size).sort(order);
  const lines = ids.map((id) => {
    const f = by.get(id), parts = [];
    if (f.long.size) { const worst = [...f.long.entries()].sort((a, b) => b[1] - a[1]); parts.push(`${f.long.size} long sentence${f.long.size === 1 ? '' : 's'} (${worst.map((x) => x[1]).join(', ')} words; the limit is ${P.maxSentenceWords}): "${worst[0][0].length > 90 ? `${worst[0][0].slice(0, 88)}…` : worst[0][0]}"`); }
    if (f.hard.size) parts.push(`hard word${f.hard.size === 1 ? '' : 's'}: ${[...f.hard].join(', ')}`);
    return `${id}: ${parts.join('; ')}`;
  });
  const notes = [];
  const grade = sentences && words ? 0.39 * (words / sentences) + 11.8 * (syl / words) - 15.59 : 0;
  notes.push(`${(walked.screens || []).length} screens and ${(walked.asks || []).length} questions read: ${sentences} sentences, ${(words / Math.max(1, sentences)).toFixed(1)} words each on average, ${longN} over ${P.maxSentenceWords} words; reading grade about ${Math.max(0, grade).toFixed(1)} (Flesch-Kincaid, by rule)`);
  if (hardCount.size) notes.push(`${hardCount.size} hard word${hardCount.size === 1 ? '' : 's'}: ${[...hardCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 24).map((x) => x[0]).join(', ')}${hardCount.size > 24 ? ', …' : ''}`);
  if (lines.length) {
    try { mkdirSync(join(root, 'build'), { recursive: true }); writeFileSync(join(root, 'build', 'plain-language.txt'), `every-road check, plain language (D6): ${lines.length} screens to look at\n\n${ids.map((id) => { const f = by.get(id); return [`${id}`, ...[...f.long.entries()].map(([s, n]) => `  ${n} words: ${s}`), ...(f.hard.size ? [`  hard words: ${[...f.hard].join(', ')}`] : [])].join('\n'); }).join('\n\n')}\n`); notes.push(`${lines.length} screen${lines.length === 1 ? '' : 's'} to look at; every one is in build/plain-language.txt`); } catch (e) { /* the list is still printed */ }
  } else notes.push('no long sentence and no hard word on any screen');
  if (lines.length && !P.strict) notes.push('these are warnings; "plain": { "strict": true } in story.config.json makes them fail the check');
  return result('plain language', P.strict ? { problems: lines, notes } : { warnings: lines, notes });
}
