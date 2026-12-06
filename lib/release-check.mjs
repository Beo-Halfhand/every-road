// npm run release-check: the engine's own release gate (docs/RELEASE.md). Not a story's check: this asks whether the
// engine itself may be released to the public.
//   LESSONS.md: every row names what holds it; every check file it names exists; every playbook section it names is a
//     heading in docs/PLAYBOOK.md; and the line "Playbook complete: agreed by <name>, <date>" is there, written by the
//     owner, who agrees the playbook covers what has been learned. Until then the engine is not released.
//   CHANGELOG.md has an entry for the version in package.json.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const slug = (h) => h.toLowerCase().replace(/[^a-z0-9 -]/g, '').trim().replace(/\s+/g, '-');

export function releaseCheck(root = ROOT) {
  const problems = [], notes = [];
  const lessons = existsSync(join(root, 'LESSONS.md')) ? readFileSync(join(root, 'LESSONS.md'), 'utf8') : '';
  if (!lessons) return { ok: false, problems: ['there is no LESSONS.md'], notes };
  const playbook = existsSync(join(root, 'docs/PLAYBOOK.md')) ? readFileSync(join(root, 'docs/PLAYBOOK.md'), 'utf8') : '';
  if (!playbook) problems.push('there is no docs/PLAYBOOK.md');
  const sections = new Set([...playbook.matchAll(/^##\s+(.+)$/gm)].map((m) => slug(m[1])));
  const rows = lessons.split('\n').filter((l) => /^\|\s*\d+\s*\|/.test(l));
  const count = { check: 0, part: 0, queued: 0, playbook: 0 };
  for (const row of rows) {
    const cells = row.split('|').map((c) => c.trim()); const [, n, , , status, held] = cells;
    if (!(status in count)) problems.push(`lesson ${n}: status "${status}" is not one of check, part, queued, playbook`); else count[status]++;
    const refs = [...String(held || '').matchAll(/(check|playbook):\s*([^\s·]+)/g)];
    if (!refs.length) { problems.push(`lesson ${n}: names nothing that holds it`); continue; }
    for (const [, kind, ref] of refs) {
      if (kind === 'check' && !existsSync(join(root, ref))) problems.push(`lesson ${n}: the check ${ref} does not exist`);
      if (kind === 'playbook' && !sections.has(ref.replace(/^#/, ''))) problems.push(`lesson ${n}: the playbook has no section ${ref}`);
    }
    if ((status === 'check' || status === 'part') && !refs.some(([, k]) => k === 'check')) problems.push(`lesson ${n}: marked ${status} but names no check`);
    if (status !== 'check' && !refs.some(([, k]) => k === 'playbook')) problems.push(`lesson ${n}: marked ${status} but has no playbook line`);
  }
  notes.push(`${rows.length} lessons: ${count.check} checks, ${count.part} in part, ${count.queued} checks queued, ${count.playbook} playbook lines`);
  const agreed = /^Playbook complete: agreed by (?!<)([^,\n]{2,}), (\d{4}-\d{2}-\d{2})\s*$/m.exec(lessons);
  if (!agreed) problems.push('LESSONS.md has no "Playbook complete: agreed by <name>, <date>" line: the engine is not released until its owner agrees the playbook covers what has been learned');
  else notes.push(`playbook agreed by ${agreed[1]}, ${agreed[2]}`);
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const log = existsSync(join(root, 'CHANGELOG.md')) ? readFileSync(join(root, 'CHANGELOG.md'), 'utf8') : '';
  if (!new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')}\\b`, 'm').test(log)) problems.push(`CHANGELOG.md has no entry for ${pkg.version}`);
  return { ok: !problems.length, problems, notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = releaseCheck();
  for (const n of r.notes) console.log(`· ${n}`);
  for (const p of r.problems) console.log(`✗ ${p}`);
  console.log(r.ok ? 'release-check: the engine may be released' : `release-check: not ready (${r.problems.length})`);
  process.exitCode = r.ok ? 0 : 1;
}
