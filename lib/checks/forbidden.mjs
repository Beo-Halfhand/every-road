// Forbidden text: nothing private is served. Searches every text file the build put in dist/ for the pattern in
// EVERY_ROAD_FORBIDDEN (a case-insensitive regex kept outside the repo: a real name, a private address), and for
// any long line copied out of BIBLE.md, bible/, plans/ or cast/, which are planning files and never part of the game.
// Prints the file and line number of a hit, never the matching text.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { result } from './result.mjs';
import { decode, norm } from './release.mjs';

const TEXT = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.xml', '.md', '.webmanifest', '']);
function files(dir) { const out = []; if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { const p = join(dir, e); if (statSync(p).isDirectory()) out.push(...files(p)); else out.push(p); } return out; }

export function checkForbidden({ root, pattern = process.env.EVERY_ROAD_FORBIDDEN || '' }) {
  const problems = [], warnings = [], notes = [];
  if (!existsSync(join(root, 'dist'))) return result('forbidden', { problems: ['dist/ is not built: run every-road build first'] });
  // The preview build, and the public build when there is one.
  const served = ['dist', 'dist-public'].filter((d) => existsSync(join(root, d))).flatMap((d) => files(join(root, d)).map((f) => ({ f, d })));
  let re = null;
  if (pattern) { try { re = new RegExp(pattern, 'i'); } catch (e) { problems.push(`EVERY_ROAD_FORBIDDEN is not a valid pattern: ${e.message}`); } }
  else notes.push('no EVERY_ROAD_FORBIDDEN pattern set: only the planning files were looked for');
  const planning = [];
  const planFiles = [...['bible', 'plans', 'cast'].flatMap((d) => files(join(root, d)).filter((x) => x.endsWith('.md'))), ...(existsSync(join(root, 'BIBLE.md')) ? [join(root, 'BIBLE.md')] : [])];
  for (const f of planFiles) for (const l of readFileSync(f, 'utf8').split('\n')) { const t = l.replace(/^[#>*\-\s|]+/, '').replace(/^\d+[.)]\s+/, '').trim(); if (t.length >= 40) planning.push({ t, f: relative(root, f) }); }
  for (const { f, d } of served) {
    const rel = relative(join(root, d), f);
    if (/^(bible|plans|cast)\//.test(rel) || rel === 'BIBLE.md') problems.push(`${d}/${rel}: a planning file is being served`);
    if (re && re.test(rel)) problems.push(`${d}/${rel}: the file name matches the forbidden pattern`);
    if (!TEXT.has(extname(f))) continue;
    const text = readFileSync(f, 'utf8');
    if (re) text.split('\n').forEach((line, i) => { if (re.test(line)) problems.push(`${d}/${rel}:${i + 1}: matches the forbidden pattern`); });
    // A whole planning line found word for word in a served file. One short sentence may be the author using their
    // own words on screen, so it is a warning; a long line, or three lines, is a planning file being served.
    // Read as written and as decoded (outside review 2026-12-06, M3: the bundle writes ’ as \u2019, so a line with one was missed).
    const flat = norm(decode(text));
    const hits = planning.filter((p) => text.includes(p.t) || flat.includes(norm(p.t)));
    if (hits.some((p) => p.t.length >= 160) || hits.length >= 3) problems.push(`${d}/${rel}: holds ${hits.length === 1 ? 'a long line' : `${hits.length} lines`} from ${[...new Set(hits.map((p) => p.f))].join(', ')}`);
    else for (const p of hits) warnings.push(`${d}/${rel}: holds a line from ${p.f} (fine if you meant those words to be on screen)`);
  }
  notes.push(`${served.length} files served, ${planning.length} planning lines looked for`);
  return result('forbidden', { problems, warnings, notes });
}
