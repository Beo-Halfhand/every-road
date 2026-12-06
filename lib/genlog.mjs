// The generation log: one line for every picture and sound made for a story, kept or thrown away, and one line for
// every verdict on it. generations.jsonl at the story's root, append-only, committed with the story.
//
//   a take    { t, kind: "picture" | "sound", key, take, tool, prompt?, hash?, source?, file?, seconds?, cost?, verdict: "open" }
//   a verdict { t, kind, key, take, verdict: "picked" | "rejected", why? }
//
// key: the picture's key (bg-yard-dusk) or the bed's name (storm). take: the picture's roll, or a sound's own number.
// tool: what made it (the local model, ffmpeg from noise, a recording's own page). The art tool writes pictures' lines
// itself (render, reroll, pick); `every-road log` writes the rest. The generations check holds the rule that only
// picked takes reach the build.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

export const LOG_FILE = 'generations.jsonl';
export const KINDS = ['picture', 'sound'];
export const promptHash = (text) => createHash('sha256').update(String(text)).digest('hex').slice(0, 12);
export const logPath = (root) => join(root, LOG_FILE);
export function appendLog(root, entry) {
  if (!KINDS.includes(entry.kind)) throw new Error(`a log line's kind is ${KINDS.join(' or ')}`);
  if (!entry.key || entry.take === undefined || entry.take === null || entry.take === '') throw new Error('a log line names its key and its take');
  appendFileSync(logPath(root), JSON.stringify({ t: new Date().toISOString(), ...entry }) + '\n');
}
// Every line, in order. A line that is not JSON is reported, not dropped silently.
export function readLog(root) {
  const f = logPath(root); if (!existsSync(f)) return { exists: false, lines: [], bad: [] };
  const lines = [], bad = [];
  readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (!l.trim()) return; try { lines.push(JSON.parse(l)); } catch (e) { bad.push(i + 1); } });
  return { exists: true, lines, bad };
}
// The takes, folded: Map "kind|key" -> Map take -> { ...the take's own line, verdict, why, verdicts: [...] }.
export function foldLog(lines) {
  const out = new Map();
  for (const l of lines) {
    const k = `${l.kind}|${l.key}`; if (!out.has(k)) out.set(k, new Map());
    const takes = out.get(k), id = String(l.take);
    const was = takes.get(id) || { kind: l.kind, key: l.key, take: l.take, verdict: 'open', verdicts: [] };
    if (l.tool) Object.assign(was, l, { verdicts: was.verdicts, verdict: was.verdict === 'open' ? (l.verdict || 'open') : was.verdict });
    else { was.verdict = l.verdict; was.why = l.why || ''; was.verdicts.push({ t: l.t, verdict: l.verdict, why: l.why || '' }); }
    if (!l.tool && !was.tool) was.orphan = true;   // a verdict with no take before it
    else delete was.orphan;
    takes.set(id, was);
  }
  return out;
}
export function logTable(lines) {
  const rows = [...foldLog(lines).values()].flatMap((m) => [...m.values()]);
  return rows.map((r) => `${r.kind.padEnd(8)} ${String(r.key).padEnd(26)} take ${String(r.take).padEnd(4)} ${String(r.verdict).padEnd(9)} ${r.seconds !== undefined ? `${r.seconds}s`.padEnd(6) : '      '}${(r.tool || '').slice(0, 52)}${r.why ? `  (${r.why})` : ''}`).join('\n');
}
