// A throw of a die. The reader flicks it (or taps it); the number that comes up is the engine's, from a seed made of
// the run and the moment, so it is the same when the run is played again. The chapter says what each number means
// (chapter.json, "games": { "<point>": { "sides": 6, "bands": [{ "upTo": 2, "id": "caught" }, { "upTo": 6, "id":
// "clear" }], "add": "<a number the story keeps>", "flag": "<a value to put the number in>" } }).
// The options under it are ordinary Ink options: one for each band. Nobody chooses among them: the die does.
// "faces": the die the reader sees, when it has more faces than the roll has numbers (a playtest, 2026-11-17: a
// tabletop die, with the story's odds unchanged). faces is a whole multiple of sides; each number of the roll is
// shown as one of its own run of faces ({ sides: 6, faces: 12 }: a 1 shows as 1 or 2, a 2 as 3 or 4 … a 6 as 11 or
// 12), picked by the same seed. So the bands, the odds and every recorded run stay exactly as they were, and the face
// shown always lies in the band that was taken. Bands may then be read in faces too: a face f is the roll ceil(f/k).
//   input: { kind: 'roll' }
import { seeded, bandFor, bandsWrong } from './common.js';

const sidesOf = (params) => (Number.isInteger(params.sides) && params.sides >= 2 && params.sides <= 100 ? params.sides : 6);
// The faces shown: a whole multiple of sides, up to 100, or 0 (the die shows its own numbers).
export const facesOf = (params) => { const s = sidesOf(params), f = params.faces; return Number.isInteger(f) && f > s && f <= 100 && f % s === 0 ? f : 0; };
// The face shown for a roll: one of that number's own run of faces, chosen by the seed (never by the screen).
export const shownFace = (face, sides, faces, seed) => { const k = faces / sides; return (face - 1) * k + 1 + (seeded(`${seed}|face`) % k); };
export default {
  id: 'dice', version: 1, blind: true, verbs: 'throw, chance it, try your luck',
  claims: () => false,          // only where the story asks for it with a game:dice tag
  params: () => ({}),
  // What a person sees before the throw: the die and its label. Never which number leads where.
  public: (params) => ({ sides: sidesOf(params), ...(facesOf(params) ? { faces: facesOf(params) } : {}), label: typeof params.label === 'string' ? params.label : '', add: typeof params.add === 'string' ? params.add : '' }),
  moves: (cp, pace) => [{ type: 'play', input: { kind: 'roll' }, label: 'throw the die', minMs: pace.minChoiceMs }],
  resolve({ input, params = {}, state, seed }) {
    if (!input || input.kind !== 'roll') throw new Error(`cannot resolve ${JSON.stringify(input)}`);
    const sides = sidesOf(params), face = 1 + (seeded(String(seed)) % sides);
    const plus = params.add && state && state.vars && Number.isInteger(state.vars[params.add]) ? state.vars[params.add] : 0;
    const band = bandFor(params.bands, face + plus);
    const faces = facesOf(params), shown = faces ? { shown: shownFace(face, sides, faces, seed), faces } : {};
    return { id: band.id, effects: params.flag ? [{ set: params.flag, to: face }] : [], data: { input: { kind: 'roll' }, face, total: face + plus, ...shown } };
  },
  wrong(cp, params = {}) {
    const ids = cp.choices.map((c) => c.id);
    if (params.sides !== undefined && sidesOf(params) !== params.sides) return '"sides" is a whole number from 2 to 100';
    if (params.faces !== undefined && !facesOf(params)) return `"faces" is the die the reader sees: a whole multiple of "sides" (${sidesOf(params)}) above it, up to 100`;
    if (params.faces !== undefined && params.add) return '"faces" and "add" do not go together: the face shown would not be the number that counts';
    return bandsWrong(params.bands, ids, params.add ? undefined : sidesOf(params));
  },
  render(ui, cp, live) { ui.die(cp, live); return true; },
};
