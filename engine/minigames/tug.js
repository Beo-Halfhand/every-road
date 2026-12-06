// Tug against the wind (a playtest, 2026-11-15, Storm Night 1·2·4): the gate. The picture takes the screen and the gate in
// it swings: gusts shove it open, the gap widens and the rain slants. The reader presses on the gate and drags it
// back toward the post against each gust; holding still on it braces it (weaker). The last gust is the thunder: a
// flash, a shake and the sound, and it reads with the sound off. Lose a gust and the gap shows it; let the gap open
// all the way and the latch snaps: the hidden fallback, and the picture shows what went through. Held to the end
// of the storm's pull: the visible option.
//   chapter.json "games": { "<point>": { "shut": "<bg: the gate shut>", "gap": "<bg: the gateway empty>",
//     "lost": [{ "when": { "flag": "first", "is": "horses" }, "art": "<bg>" }, { "art": "<bg>" }],
//     "panel": { "left": 15, "meet": 51, "right": 82, "top": 30, "bottom": 80 }, "gusts": 3, "hint": "..." } }
//   and # timed:<seconds> on the line (how long the storm pulls, counted once the picture is up)
// An agent gets one plain move, "brace", or waits.
//   input: { kind: 'tug', held: true|false } | { kind: 'timeout' }
import { fallbackOf, visibleOf } from './common.js';
import { firstMatch } from '../core/rules.js';

const num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi;
export default {
  id: 'tug', version: 1, fullscreen: true, start: 'Take the gate', verbs: 'hold the gate, pull against, brace',
  claims: () => false,          // only where the story asks for it with a game:tug tag
  params: (cp) => ({ seconds: cp.timed }),
  public: (params, { vars = {} } = {}) => ({
    shut: typeof params.shut === 'string' ? params.shut : '', gap: typeof params.gap === 'string' ? params.gap : '',
    lost: (firstMatch(params.lost, vars) || {}).art || '', panel: params.panel || null, gusts: Number.isInteger(params.gusts) ? params.gusts : 3,
    hint: typeof params.hint === 'string' ? params.hint : '', start: typeof params.start === 'string' ? params.start : '', title: typeof params.title === 'string' ? params.title : '',
  }),
  moves(cp, pace) { return [{ type: 'play', input: { kind: 'tug', held: true }, label: 'brace the gate', minMs: pace.minChoiceMs }, { type: 'wait', minMs: pace.minChoiceMs }]; },
  resolve({ cp, input }) {
    if (input && input.kind === 'timeout') return { id: fallbackOf(cp), by: 'timer' };
    if (!input || input.kind !== 'tug') throw new Error(`cannot resolve ${JSON.stringify(input)}`);
    return { id: input.held ? visibleOf(cp)[0].id : fallbackOf(cp), data: { input: { kind: 'tug', held: !!input.held } } };
  },
  wrong(cp, params = {}) {
    if (!(cp.timed > 0)) return 'a tug needs how long the storm pulls: # timed:<seconds>';
    if (cp.hold > 0 || cp.grip > 0) return 'a tug keeps its own grip: no # hold: or # grip: here';
    if (visibleOf(cp).length !== 1 || !cp.choices.some((c) => c.hidden)) return 'a tug has one visible option (it held) and one # hidden (the latch snaps)';
    if (typeof params.shut !== 'string') return 'a tug needs "shut": the picture of the gate shut (its halves are cut out of it and swing)';
    if (params.gap !== undefined && typeof params.gap !== 'string') return '"gap" is a picture: the gateway with nothing in it (without one, the gap behind the halves is the same picture, darkened)';
    const p = params.panel;
    if (!p || !['left', 'meet', 'right', 'top', 'bottom'].every((k) => num(p[k], 0, 100)) || !(p.left < p.meet && p.meet < p.right && p.top < p.bottom)) return '"panel" is where the gate is in its picture, in percent: { left, meet, right, top, bottom } (left < meet < right, top < bottom)';
    if (params.lost !== undefined && (!Array.isArray(params.lost) || params.lost.some((x) => !x || typeof x.art !== 'string'))) return '"lost" is a list of { "when": {...}, "art": "<bg>" }: the picture once the latch snaps';
    return '';
  },
  mount(ui, cp) { ui.tug(cp); },
};
