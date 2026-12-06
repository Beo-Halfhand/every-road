// State + data -> what the player is shown at a chapter's end: the recap, in sentences, never numbers.
// Pure. The recap holds no state of its own; it is a view of the folded log and content/shared/recap-<chapter>.json.
import { test, firstMatch } from './rules.js';

// The end card: [label, sentence] pairs. Each section shows when its condition holds; its first matching line wins.
export function recap(vars, data) {
  const out = [];
  for (const sec of (data && data.sections) || []) {
    if (!test(sec.when, vars)) continue;
    const line = firstMatch(sec.lines, vars);
    if (line) out.push([sec.label, line.text]);
  }
  return out;
}
