// Lift (a playtest, 2026-11-15, Storm Night 2·1·4; reworked 2026-11-16): something heavy, stood up by hand. The picture
// takes the screen with the thing lying where it fell, its foot at its hole, and a dashed line where it has to stand.
// The reader takes hold of it and swings it up to the line: it follows the hand smoothly, as fast as a heavy thing
// can; held still it stays, let go it sinks back slowly. At the line it stands and drops into its hole. Different
// from the whistle (a quick sweep) by its weight. Space held raises it too. When the time runs out first, it falls
// back: the hidden fallback.
//   chapter.json "games": { "<point>": { "art": "<bg: the place, without it>", "thing": "<bg: the thing alone on
//     flat paper, upright>", "pivot": [x, y], "length": 46, "from": -78, "hint": "...", "start": "Lift" } }
//   pivot: where its foot goes, in percent of the picture; length: how tall it stands, in percent of the picture's
//   height; from: the angle it lies at (degrees from upright); thingBox: [x0, y0, x1, y1], the part of the thing's
//   own picture it stands in (the rest is paper). And # timed:<seconds> on the line. Optional: turn: 90 or -90, for
//   a thing painted lying on its side (a whole post fits a wide picture that way): it is stood up by a quarter turn,
//   -90 putting its left end at the foot; aspect: its width over its height as it should be drawn, where that is not
//   what its picture shows; hole:
//   [x0, y0, x1, y1], the hole in the place's picture, so all of it is kept on screen; sink: how far it drops into
//   the hole at the end, in percent of the picture's height (6); rim: the near edge of the hole (percent down the
//   picture): what goes below it is hidden; target: the words on the line ("Stand it here"); intro: the one plain line said first, while a
//   ghost hand shows the swing once ("The post is down. Swing it up and stand it in its hole."). The clock waits for it.
// An agent gets one plain move, "lift", or waits.
//   input: { kind: 'lift', up: true } | { kind: 'timeout' }
import { fallbackOf, visibleOf } from './common.js';

const str = (v) => (typeof v === 'string' ? v : '');
export default {
  id: 'lift', version: 1, fullscreen: true, start: 'Lift', verbs: 'lift, raise, heave up',
  claims: () => false,          // only where the story asks for it with a game:lift tag
  params: (cp) => ({ seconds: cp.timed }),
  public: (params) => ({ art: str(params.art), thing: str(params.thing), thingBox: Array.isArray(params.thingBox) && params.thingBox.length === 4 ? params.thingBox : null, pivot: Array.isArray(params.pivot) ? params.pivot.slice(0, 2) : [50, 80], length: Number(params.length) || 40, from: Number.isFinite(params.from) ? params.from : -78,
    turn: params.turn === 90 || params.turn === -90 ? params.turn : 0, aspect: Number(params.aspect) > 0 ? Number(params.aspect) : 0, hole: Array.isArray(params.hole) && params.hole.length === 4 ? params.hole : null, sink: Number(params.sink) > 0 ? Number(params.sink) : 0, rim: Number.isFinite(params.rim) ? params.rim : null, target: str(params.target), intro: str(params.intro), hint: str(params.hint), start: str(params.start), title: str(params.title) }),
  moves(cp, pace) { return [{ type: 'play', input: { kind: 'lift', up: true }, label: 'lift it', minMs: pace.minChoiceMs + 1500 }, { type: 'wait', minMs: pace.minChoiceMs }]; },
  resolve({ cp, input }) {
    if (input && input.kind === 'timeout') return { id: fallbackOf(cp), by: 'timer' };
    if (!input || input.kind !== 'lift') throw new Error(`cannot resolve ${JSON.stringify(input)}`);
    return { id: input.up ? visibleOf(cp)[0].id : fallbackOf(cp), data: { input: { kind: 'lift', up: !!input.up } } };
  },
  wrong(cp, params = {}) {
    if (!(cp.timed > 0)) return 'a lift needs how long there is: # timed:<seconds>';
    if (cp.grip > 0) return 'a lift is not a grip: no # grip: here';
    if (visibleOf(cp).length !== 1 || !cp.choices.some((c) => c.hidden)) return 'a lift has one visible option (it is up) and one # hidden (it drops back)';
    if (typeof params.art !== 'string' || typeof params.thing !== 'string') return 'a lift needs "art" (the place) and "thing" (the thing alone, upright, on flat paper)';
    const p = params.pivot; if (!Array.isArray(p) || p.length !== 2 || p.some((v) => typeof v !== 'number' || v < 0 || v > 100)) return '"pivot" is [x, y] in percent of the picture: where its foot goes';
    if (!(Number(params.length) > 5 && Number(params.length) <= 100)) return '"length" is how tall it stands, in percent of the picture\'s height (5 to 100)';
    if (params.turn !== undefined && params.turn !== 90 && params.turn !== -90) return '"turn" is 90 or -90: a quarter turn that stands up a thing painted lying down';
    if (params.aspect !== undefined && !(Number(params.aspect) > 0.02 && Number(params.aspect) < 5)) return '"aspect" is its width over its height as it should be drawn (a post: about 0.15)';
    if (params.hole !== undefined && (!Array.isArray(params.hole) || params.hole.length !== 4 || params.hole.some((v) => typeof v !== 'number' || v < 0 || v > 100))) return '"hole" is [x0, y0, x1, y1] in percent of the picture: the hole it goes into';
    if (params.intro !== undefined && (typeof params.intro !== 'string' || !params.intro.trim() || params.intro.length > 90)) return '"intro" is one plain line said before the clock starts, up to 90 characters';
    if (params.sink !== undefined && !(Number(params.sink) > 0 && Number(params.sink) <= 30)) return '"sink" is how far it drops into its hole, in percent of the picture\'s height (up to 30)';
    return '';
  },
  mount(ui, cp) { ui.lift(cp); },
};
