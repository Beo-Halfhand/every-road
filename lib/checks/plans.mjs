// Plans: every chapter is planned and signed off by the author before its story is written. A chapter's plan is
// plans/<id>.md, and the author's sign-off is a line in it that starts "Signed off:" with their name and the date.
// A missing or unsigned plan is a warning here (a starter chapter has none), and promote refuses the chapter.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { result } from './result.mjs';

export const planFile = (root, id) => join(root, 'plans', `${id}.md`);
export function signedOff(root, id) {
  const f = planFile(root, id); if (!existsSync(f)) return { plan: false, signed: '' };
  const m = /^[>*_\s-]*Signed off:[*_\s]*(.+)$/im.exec(readFileSync(f, 'utf8'));
  const who = m ? m[1].replace(/[*_]/g, '').trim() : '';
  return { plan: true, signed: /[A-Za-z]/.test(who) && !/^</.test(who) ? who : '' };
}
export function checkPlans({ root, contents }) {
  const warnings = [], notes = [];
  for (const c of contents.chapters) {
    const s = signedOff(root, c.id);
    if (!s.plan) warnings.push(`${c.id}: no plan (plans/${c.id}.md). Plan a chapter and get the author's sign-off before writing it`);
    else if (!s.signed) warnings.push(`${c.id}: plans/${c.id}.md has no sign-off yet (a line "Signed off: <the author's name>, <date>", typed by the author)`);
    else notes.push(`${c.id}: plan signed off: ${s.signed}`);
  }
  return result('plans', { warnings, notes });
}
