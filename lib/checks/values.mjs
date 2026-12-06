// Dead values: a value a story sets but nothing ever reads (no line, no condition, no rule file, no later chapter)
// is a choice whose consequence was never written. Reported as a warning: a value may be waiting for a chapter that
// is not written yet. A value declared and never set or read is reported too.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { result } from './result.mjs';

const stripComments = (l) => l.replace(/\/\/.*$/, '');
function scanInk(src) {
  const declared = new Set(), sets = new Map(), reads = new Map();
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const raw of src.split('\n')) {
    const line = stripComments(raw);
    let m = /^\s*VAR\s+([A-Za-z_][\w]*)\s*=/.exec(line); if (m) { declared.add(m[1]); continue; }
    m = /^\s*~\s*([A-Za-z_][\w]*)\s*(\+=|-=|=|\+\+|--)(.*)$/.exec(line);
    let readPart = line;
    if (m && m[2] !== '==' ) { bump(sets, m[1]); readPart = m[3] || ''; }
    for (const w of readPart.match(/[A-Za-z_][\w]*/g) || []) bump(reads, w);
  }
  return { declared, sets, reads };
}

export function checkValues({ root, contents, config }) {
  const warnings = [], notes = [];
  const all = contents.chapters.map((c) => ({ c, ...scanInk(readFileSync(join(root, config.chapters.find((x) => x.id === c.id).dir, c.meta.story), 'utf8')) }));
  const readAnywhere = new Map();
  for (const x of all) for (const [k, n] of x.reads) readAnywhere.set(k, (readAnywhere.get(k) || 0) + n);
  // rule files and chapter files read values too: "flag": "name", "value": "name"
  const jsonText = [];
  const shared = join(root, config.content.shared);
  if (existsSync(shared)) for (const f of readdirSync(shared).filter((x) => x.endsWith('.json'))) jsonText.push(readFileSync(join(shared, f), 'utf8'));
  for (const c of contents.chapters) { jsonText.push(JSON.stringify(c.meta)); jsonText.push(JSON.stringify(c.spots || [])); }
  const inJson = (k) => jsonText.some((t) => new RegExp(`"(flag|value)"\\s*:\\s*"${k}"`).test(t));
  let n = 0;
  for (const x of all) for (const k of x.declared) {
    n++;
    const set = all.some((y) => y.sets.has(k));
    const read = (readAnywhere.get(k) || 0) > 0 || inJson(k);
    if (set && !read) warnings.push(`${x.c.id}: "${k}" is set but never read: no line, condition or rule changes because of it yet`);
    else if (!set && !read) warnings.push(`${x.c.id}: "${k}" is declared but never set or read`);
  }
  notes.push(`${n} values declared`);
  return result('values', { warnings, notes });
}
