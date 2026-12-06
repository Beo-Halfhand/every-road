// Reading time (UX rule R1): how long a countdown waits before its own window starts, and how long its bar stays
// still. Pure: no screen, no clock. The game (engine/ui/main.js), the reading check (lib/checks/reading.mjs) and the
// walk all use these, so what is checked is what is played.
//
// The reading part is the words on the screen above the choice, the question and the options, at
// reading.wordsPerMinute (220). Up to the knee (17.5 s of reading, about 64 words) every word counts in full. Past
// it each word counts for reading.longShare (half), and the reading part never passes capMs less the grace: on a
// long passage a reader who is still reading sees the bar moving, and one who has finished is not left waiting.
// Then the grace (2 s). The bar is still for the first reading.moveAt (half) of that wait, and never for more than
// stillMaxMs (9.8 s). After the wait comes the story's own window (its timed: tag), urgent. Where a countdown ends
// and what it falls to are the story's: nothing here can change a road.
//
//   readingOf(config)          the story's reading settings over the defaults
//   wordsIn(text)              the words a reader reads (marks like ¶, ◆, ^key and @Name: are not words)
//   fullMs(words, R)           how long those words take to read at wordsPerMinute, with no cap
//   readMs(words, R)           the reading part of the wait (knee and cap applied), without the grace
//   waitMs(words, R)           readMs + the grace: the whole wait, counted from when the passage started
//   stillMs(wait, R)           how long the bar is full and still
//   leftAfterReading(words, timedS, R)   for a reader who reads everything first: what is left when they finish
//   needMs({ hold })           what that reader needs left: the hold's length and half a second, or 2 s for a tap
export const READING_DEFAULTS = { wordsPerMinute: 220, graceMs: 2000, moveAt: 0.5, kneeMs: 17500, longShare: 0.5, capMs: 26000, stillMaxMs: 9800 };
export const readingOf = (config) => ({ ...READING_DEFAULTS, ...((config && config.reading) || {}) });
export const wordsIn = (t) => String(t || '').replace(/\^[a-z_]+ /g, ' ').replace(/@[\p{L}][\p{L}\p{N} .'’-]{0,38}?: /gu, ' ').replace(/[¶◆]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
export const fullMs = (words, R = READING_DEFAULTS) => (words / R.wordsPerMinute) * 60000;
export function readMs(words, R = READING_DEFAULTS) {
  const full = fullMs(words, R);
  const r = full <= R.kneeMs ? full : R.kneeMs + (full - R.kneeMs) * R.longShare;
  return Math.max(0, Math.min(r, R.capMs - R.graceMs));
}
export const waitMs = (words, R = READING_DEFAULTS) => readMs(words, R) + R.graceMs;
export const stillMs = (wait, R = READING_DEFAULTS) => Math.min(Math.round(wait * R.moveAt), R.stillMaxMs);
export const leftAfterReading = (words, timedS, R = READING_DEFAULTS) => waitMs(words, R) + timedS * 1000 - fullMs(words, R);
export const needMs = ({ hold = 0 } = {}) => (hold > 0 ? hold * 1000 + 500 : 2000);

// The typewriter: how fast the words come at each text speed (Settings), the quiet between paragraphs, and the
// silence before an impact lands. [characters per tick, ms per tick]: normal is 2 characters every 30 ms, about 67
// a second. One place, so the page and the tests read the same numbers.
export const TYPING = { speeds: { slow: [1, 36], normal: [2, 30], fast: [5, 24] }, pauseMs: { slow: 420, normal: 300, fast: 120 }, hitHoldMs: 1100 };
export const charsPerSecond = (speed) => { const [n, ms] = TYPING.speeds[speed] || TYPING.speeds.normal; return (n / ms) * 1000; };
// How long a passage takes to come out: its paragraphs (plain strings), at a speed.
export function typeMs(paras, speed = 'normal') {
  const [n, ms] = TYPING.speeds[speed] || TYPING.speeds.normal;
  return paras.reduce((a, p) => a + Math.ceil(String(p).length / n) * ms, 0) + Math.max(0, paras.length - 1) * Math.round(TYPING.pauseMs[speed] / ms) * ms;
}
