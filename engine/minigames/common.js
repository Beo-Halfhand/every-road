// Shared helpers for the mini-game plug-ins. Pure.
export const visibleOf = (cp) => cp.choices.filter((c) => !c.hidden);
// The outcome when the countdown runs out: the hidden fallback, or the first visible option if there is none.
export const fallbackOf = (cp) => (cp.choices.find((c) => c.hidden) || visibleOf(cp)[0]).id;
// Moves for any timed moment: every visible option, plus "wait" (let the countdown run out). An agent never has to be fast.
export function timedMoves(cp, minMs) {
  const moves = visibleOf(cp).map((c) => ({ type: 'choose', id: c.id, minMs }));
  moves.push({ type: 'wait', minMs });
  return moves;
}
// input: { kind: 'pick', id } | { kind: 'held' } | { kind: 'timeout' }
export function resolveTimed(cp, input) {
  if (input.kind === 'timeout') return { id: fallbackOf(cp), by: 'timer' };
  if (input.kind === 'held') return { id: visibleOf(cp)[0].id };
  if (input.kind === 'pick' && cp.choices.some((c) => c.id === input.id)) return { id: input.id };
  throw new Error(`cannot resolve ${JSON.stringify(input)}`);
}

// A hold or a keep-hold may name the thing in the picture it is about: "ring": [x, y] in percent of the picture.
export const ringWrong = (params = {}) => (params.ring === undefined || (Array.isArray(params.ring) && params.ring.length === 2 && params.ring.every((v) => typeof v === 'number' && v >= 0 && v <= 100)) ? '' : '"ring" is [x, y] in percent of the picture: the thing the hold is about');

// A number from a seed, the same every time: the engine gives a small game a seed made of the run, the choice point
// and how far the run has come, so a throw comes out the same when the run is played again (a run is a log).
export function seeded(seed) {
  let h = 2166136261; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
// Which option a number lands on: bands are [{ upTo, id }], lowest first; the last band takes everything above it.
export function bandFor(bands, n) { return (bands || []).find((b) => n <= b.upTo) || (bands || [])[(bands || []).length - 1] || null; }
// What is wrong with a list of bands for these option ids, in words; '' if nothing. top: the highest number possible.
export function bandsWrong(bands, ids, top) {
  if (!Array.isArray(bands) || !bands.length) return 'needs "bands": [{ "upTo": 2, "id": "<option>" }, ...]';
  let last = -Infinity;
  for (const b of bands) {
    if (!b || !Number.isInteger(b.upTo) || typeof b.id !== 'string') return 'each band is { "upTo": <whole number>, "id": "<option id>" }';
    if (b.upTo <= last) return 'bands go from the lowest "upTo" to the highest';
    if (!ids.includes(b.id)) return `band "${b.id}" is not an option at this point (${ids.join(', ')})`;
    last = b.upTo;
  }
  if (Number.isInteger(top) && last < top) return `the last band stops at ${last}; the highest number here is ${top}`;
  const missing = ids.filter((id) => !bands.some((b) => b.id === id)); if (missing.length) return `no band leads to ${missing.join(', ')}`;
  return '';
}
