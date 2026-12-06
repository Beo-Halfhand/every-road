// Hold on: something pulls for `timed` seconds and the reader keeps a grip on it. The meter starts full and runs
// down only while they are not holding; `grip` is how many seconds of letting go it forgives. Held to the end, the
// first visible option is taken; a grip that runs out takes the hidden fallback. The reverse of press-and-hold: there
// the reader does a thing until it is done, here they keep a thing from happening until it is over.
// Underneath it is an ordinary choice with a hidden fallback, so an agent takes it with one move.
// On the picture: chapter.json "games": { "<point>": { "ring": [x, y], "pull": "Keep holding. Don't let go." } } puts
// a ring on the thing held, takes the bar away, and makes letting go a flinch: the picture jerks back and the hidden
// option is taken at once (a finger's bounce is forgiven; `grip` is then the time allowed to take hold).
// "soft": true (0.0.33, from a sister game: letting go of a child should not shake the screen) makes that moment quiet:
// nothing jerks or shakes, no miss sound; the picture glows once, slowly, and a phone gives one light buzz.
import { timedMoves, resolveTimed, ringWrong } from './common.js';

export default {
  id: 'grip', version: 1, verbs: 'hang on, hold the gate, keep hold',
  claims: (cp) => cp.grip > 0,
  params: (cp) => ({ seconds: cp.timed, slack: cp.grip }),
  moves: (cp, pace) => timedMoves(cp, pace.minChoiceMs),
  resolve: ({ cp, input }) => resolveTimed(cp, input),
  wrong(cp, params = {}) {
    if (ringWrong(params)) return ringWrong(params);
    if (params.soft !== undefined && typeof params.soft !== 'boolean') return '"soft" is true or false (true: letting go glows once instead of a jerk)';
    if (params.pull !== undefined && (typeof params.pull !== 'string' || params.pull.length > 60)) return '"pull" is the few words the ask line says while it pulls (up to 60 characters)';
    if (!(cp.timed > 0)) return 'a grip needs how long the pull lasts: # timed:<seconds> beside # grip:<seconds>';
    if (!cp.choices.some((c) => c.hidden)) return 'a grip needs a fallback: a # hidden option for letting go';
    if (cp.choices.filter((c) => !c.hidden).length !== 1) return 'a grip has one visible option (holding on) and one hidden (letting go)';
    return '';
  },
  // Browser only: the one visible button becomes the thing to hold on to; then the shared countdown is the pull.
  decorate(ui, button, choice, i, cp, live) { if (i !== 0) return false; ui.makeGrip(button, choice, cp.grip * 1000, live, cp); return true; },
  mount(ui, cp) { ui.countdown(cp.timed * 1000, { relax: false }); },
};
