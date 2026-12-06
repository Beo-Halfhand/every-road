// The kids edition's stand-in for engine/ui/seat-ui.js (lib/build.mjs puts this file in its place when a story is
// built with "edition": "kids"). There is no agent seat in a kids build: none of the seat's code is in the bundle,
// so nothing on the page can pair, listen for or talk to an agent. The page asks for a seat only when the story
// turns agents on, which the config check refuses for a kids story; if it ever asked, it would get none.
export const HOLD_MS = 0;
export const WAIT_MS = 0;
export const NUDGE_MS = 0;
export function createSeatUi() { return null; }
