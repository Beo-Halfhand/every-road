// Press and hold: the first visible option must be held for `hold` seconds before the countdown runs out.
// Underneath it is an ordinary choice with a hidden fallback, so an agent takes it with one move.
import { timedMoves, resolveTimed, ringWrong } from './common.js';

export default {
  id: 'hold', version: 1, verbs: 'push, lean, haul, lift',
  claims: (cp) => cp.hold > 0,
  params: (cp) => ({ seconds: cp.timed, hold: cp.hold }),
  moves: (cp, pace) => timedMoves(cp, Math.max(pace.minChoiceMs, Math.round(cp.hold * 1000))),
  resolve: ({ cp, input }) => resolveTimed(cp, input),
  // Browser only: the first visible button becomes a hold button; then the shared countdown.
  // "ring": [x, y] in chapter.json "games" puts an amber ring on that thing in the picture; the picture pushes in
  // toward it as the hold fills.
  wrong(cp, params = {}) { return ringWrong(params); },
  decorate(ui, button, choice, i, cp, live) { if (i !== 0) return false; ui.makeHold(button, choice, cp.hold * 1000, live, cp); return true; },
  mount(ui, cp) { if (cp.timed) ui.countdown(cp.timed * 1000); },
};
