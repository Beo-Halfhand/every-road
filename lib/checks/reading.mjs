// Reading (UX rule R1): every moment against the clock leaves a reader time to act. For each countdown and
// press-and-hold the walk met, with the most words any road puts in front of it (the passage above, the question and
// the options): a reader at the story's reading speed, who reads all of it first and only then acts, must still have
// what the moment needs: the hold's length and half a second, or two seconds for a tap or a choice. A long passage
// is the usual cause: past the knee its words count half toward the wait, and the wait is capped, so the story's own
// window (its timed: tag) has to carry the rest. Shorten the passage, or give it a longer window.
import { readingOf, fullMs, waitMs, stillMs, leftAfterReading, needMs } from '../../engine/core/reading.js';
import { result } from './result.mjs';
import { MINIGAMES } from '../../engine/minigames/index.js';

const s1 = (ms) => (ms / 1000).toFixed(1);
export function checkReading({ config, walked }) {
  const problems = [], warnings = [], notes = [];
  const R = readingOf(config);
  // A game on its own screen (the whistle, the gate, the lift) is opened by the reader's own press, when they have
  // read, and its clock starts there, after its picture has been up a moment: it has no reading wait to measure.
  const own = (walked.clocks || []).filter((c) => MINIGAMES[c.kind] && MINIGAMES[c.kind].fullscreen);
  const clocks = (walked.clocks || []).filter((c) => !own.includes(c));
  let long = 0;
  for (const c of clocks) {
    const full = fullMs(c.words, R), wait = waitMs(c.words, R), left = leftAfterReading(c.words, c.timed, R), need = needMs(c);
    const what = `${c.ch}: "${c.ask}" (${c.point})`;
    if (left < need) problems.push(`${what}: ${c.words} words take ${s1(full)} s to read at ${R.wordsPerMinute} words a minute, and it falls at ${s1(wait + c.timed * 1000)} s: ${left < 0 ? 'before a reader has finished' : `${s1(left)} s after`}, and ${c.hold ? `the ${c.hold} s hold` : 'a tap'} needs ${s1(need)} s. Shorten the passage, or lengthen its timed: window (${c.timed} s)`);
    const past = full > R.kneeMs; if (past) long++;
    notes.push(`${c.ch}:${c.point} (${c.hold ? `hold ${c.hold} s` : c.kind === 'tap' ? 'tap' : c.kind === 'grip' ? 'grip' : 'countdown'}), ${c.words} words${c.least !== c.words ? ` at most (${c.least} at least)` : ''}: waits ${s1(wait)} s, still for ${s1(stillMs(wait, R))} s, falls at ${s1(wait + c.timed * 1000)} s; a reader who reads first has ${s1(Math.max(0, left))} s${past ? `; past the knee (uncapped it would wait ${s1(full + R.graceMs)} s, still for ${s1((full + R.graceMs) * R.moveAt)} s)` : ''}`);
  }
  if (own.length) notes.push(`${own.map((c) => `${c.ch}:${c.point} (${c.kind})`).join(', ')}: on a screen of its own, opened by the reader's press; its clock starts once its picture is up`);
  if (!clocks.length) notes.push('no countdown or press-and-hold in this story');
  else notes.unshift(`${clocks.length} moment${clocks.length === 1 ? '' : 's'} against the clock, ${long} past the knee (${s1(R.kneeMs)} s of reading); the wait is capped at ${s1(R.capMs)} s and the bar is still for ${s1(R.stillMaxMs)} s at most`);
  return result('reading', { problems, warnings, notes });
}
