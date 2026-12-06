// Generations (the generation log, generations.jsonl): only picked takes reach the build. Every picture the game
// serves (a WebP in public/art) and every recorded bed in sounds.json must have a take in the log with the verdict
// "picked": a rendered picture at the roll its recipe names (a variant: its source's), a bed with the file it plays.
// A passport's reference picture is never rendered again once picked. A picked picture of a character was made from
// their passport's Prompt line as it is now. Every line must be readable and every take
// must say what made it. A story with no log yet gets a warning, not a failure, until it has one.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readLog, foldLog, LOG_FILE } from '../genlog.mjs';
import { readPassports } from '../passports.mjs';
import { result } from './result.mjs';

const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e) { return null; } };
export function checkGenerations({ root, config, system }) {
  const problems = [], warnings = [], notes = [];
  const mf = readJson(join(root, config.content.art)) || { items: {} };
  const packed = Object.entries(mf.items || {}).filter(([, it]) => it && /\.webp$/.test(it.src || '')).map(([k]) => k.replace(/^bg\./, 'bg-').replace(/^portrait\./, 'portrait-'));
  const beds = [...Object.entries((system.sounds && system.sounds.beds) || {}), ...Object.entries((system.sounds && system.sounds.cues) || {})];   // recorded beds, and cues (short recordings played once)
  const log = readLog(root);
  if (!log.exists) {
    if (packed.length || beds.length) warnings.push(`no ${LOG_FILE}: ${packed.length} picture${packed.length === 1 ? '' : 's'} and ${beds.length} recorded bed${beds.length === 1 ? '' : 's'} are not accounted for. The art tool starts the log at the next render; every-road log sound adds a bed`);
    else notes.push(`no ${LOG_FILE} yet, and nothing made to account for`);
    return result('generations', { problems, warnings, notes });
  }
  for (const n of log.bad) problems.push(`${LOG_FILE} line ${n} is not JSON`);
  const takes = foldLog(log.lines);
  const recipes = readJson(join(root, 'art/recipes.json')) || { items: [] };
  const byKey = new Map((recipes.items || []).map((it) => [it.key, it]));
  const sourceOf = (it) => { let x = it; for (let i = 0; x && x.from && i < 8; i++) x = byKey.get(x.from); return x; };
  const pickedTake = (kind, key, take) => { const m = takes.get(`${kind}|${key}`); const t = m && m.get(String(take)); return t && t.verdict === 'picked' ? t : null; };
  for (const [k, m] of takes) for (const t of m.values()) {
    if (t.orphan) problems.push(`${LOG_FILE}: a verdict for ${k.replace('|', ' ')} take ${t.take} with no take before it`);
    else if (!t.tool) problems.push(`${LOG_FILE}: ${k.replace('|', ' ')} take ${t.take} does not say what made it ("tool")`);
    if (t.kind === 'picture' && t.tool && !t.prompt && !/own/i.test(t.tool)) problems.push(`${LOG_FILE}: picture ${t.key} take ${t.take} has no prompt`);
  }
  // pictures
  let picOk = 0;
  for (const key of packed) {
    const it = byKey.get(key);
    if (!it) { problems.push(`${key}: served (public/art), and has no recipe in art/recipes.json, so no take can be traced`); continue; }
    const src = sourceOf(it);
    if (!src || src.from) { problems.push(`${key}: a variant whose source has no recipe`); continue; }
    const pt = pickedTake('picture', src.key, src.roll);
    // the passport words, as they are now, must be in the prompt that made the picked take
    if (pt && pt.prompt) for (const who of src.people || []) { const pp = readPassports(root).passports[who]; if (pp && !pt.prompt.includes(pp.prompt)) problems.push(`${key}: its picked take was made from an older ${pp.file} (the Prompt line changed since): render it again`); }
    if (!pt) problems.push(`${key}: served, but ${src.key === key ? 'its' : `its source ${src.key}'s`} take ${src.roll} is not picked in ${LOG_FILE}${takes.has(`picture|${src.key}`) ? ` (takes logged: ${[...takes.get(`picture|${src.key}`).values()].map((t) => `${t.take} ${t.verdict}`).join(', ')})` : ' (no take logged)'}`);
    else picOk++;
  }
  // a reference is never rendered again once picked
  const { passports } = readPassports(root);
  for (const p of Object.values(passports)) {
    if (!p.reference) continue; const m = takes.get(`picture|${p.reference}`); if (!m) continue;
    const events = [...m.values()].flatMap((t) => t.verdicts);
    const firstPick = events.filter((v) => v.verdict === 'picked').map((v) => v.t).sort()[0];
    const rejectedAfterPick = !!firstPick && events.some((v) => v.verdict === 'rejected' && v.t > firstPick);
    if (rejectedAfterPick) problems.push(`${p.reference}: the reference picture of ${p.file} was picked and then thrown away. A reference is never made again: give a new look its own passport`);
  }
  // sounds
  let sndOk = 0;
  for (const [name, b] of beds) {
    const m = takes.get(`sound|${name}`);
    const picked = m ? [...m.values()].filter((t) => t.verdict === 'picked') : [];
    if (!picked.length) { problems.push(`sound bed "${name}": no picked take in ${LOG_FILE}${m ? ` (takes: ${[...m.values()].map((t) => `${t.take} ${t.verdict}`).join(', ')})` : ''}: every-road log sound ${name} …, then every-road log pick sound ${name} <take>`); continue; }
    if (!picked.some((t) => !t.file || t.file === b.file)) problems.push(`sound bed "${name}" plays "${b.file}", but its picked take is "${picked.map((t) => t.file).join(', ')}"`);
    else sndOk++;
  }
  const all = [...takes.values()].flatMap((m) => [...m.values()]);
  const count = (kind, v) => all.filter((t) => t.kind === kind && (!v || t.verdict === v)).length;
  const secs = all.reduce((a, t) => a + (Number(t.seconds) || 0), 0);
  notes.push(`${count('picture')} picture takes (${count('picture', 'picked')} picked, ${count('picture', 'rejected')} thrown away, ${count('picture', 'open')} not decided) and ${count('sound')} sound takes (${count('sound', 'picked')} picked); ${Math.round(secs / 60)} minutes of making in all`);
  notes.push(`${picOk} of ${packed.length} served pictures and ${sndOk} of ${beds.length} recorded beds trace to a picked take`);
  return result('generations', { problems, warnings, notes });
}
