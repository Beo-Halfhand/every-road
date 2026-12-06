// One button against a countdown: do it in time, or the hidden fallback is taken.
import { timedMoves, resolveTimed } from './common.js';

export default {
  id: 'tap', version: 1, verbs: 'strike, knock, ring, shout, grab',
  claims: (cp) => cp.timed > 0 && !cp.hold && cp.choices.filter((c) => !c.hidden).length === 1,
  params: (cp) => ({ seconds: cp.timed }),
  moves: (cp, pace) => timedMoves(cp, pace.minChoiceMs),
  resolve: ({ cp, input }) => resolveTimed(cp, input),
  mount(ui, cp) { ui.countdown(cp.timed * 1000); },
};
