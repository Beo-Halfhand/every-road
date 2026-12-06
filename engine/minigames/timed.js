// A choice against a countdown. When it runs out, the story's hidden fallback is taken.
import { timedMoves, resolveTimed } from './common.js';

export default {
  id: 'timed', version: 1, verbs: 'decide, answer, choose in a hurry',
  claims: (cp) => cp.timed > 0 && !cp.hold && cp.choices.filter((c) => !c.hidden).length > 1,
  params: (cp) => ({ seconds: cp.timed }),
  moves: (cp, pace) => timedMoves(cp, pace.minChoiceMs),
  resolve: ({ cp, input }) => resolveTimed(cp, input),
  // Browser only. ui gives the shared countdown; when it runs out the engine resolves { kind: 'timeout' }.
  mount(ui, cp) { ui.countdown(cp.timed * 1000); },
};
