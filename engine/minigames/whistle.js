// Whistle: drag to shape a sound (a playtest, 2026-11-15, Storm Night 1·2·2). The picture takes the screen; the reader
// presses and drags up along a faint amber line, and a real whistle (made in the browser) rises in pitch and
// loudness as the finger goes. Let go at the top and the call carries: the visible option. Let go low, or take too
// long over it, and the wind swallows it: they may try again while the time lasts. When the time is up, the hidden
// fallback. A plain tap is a short, weak whistle: the "weak" option if the chapter names one, or else the call
// itself (a tap always does something). The picture answers as the whistle rises: the chapter can give three
// pictures (away, at half way, at the top), so the dog's ears prick half way and his head turns at the top.
//   chapter.json "games": { "<point>": { "art": ["<bg away>", "<bg ears>", "<bg turn>"], "weak": "<option id>",
//                                        "hint": "...", "start": "Whistle" } }   and # timed:<seconds> on the line
// An agent gets one plain move, "whistle", and is never asked to drag.
//   input: { kind: 'whistle', reach: 0..1, ms } | { kind: 'whistle', tap: true } | { kind: 'timeout' }
import { fallbackOf, visibleOf } from './common.js';

export const WHISTLE_TOP = 0.9;   // how far up the line a whistle must go to carry
const str = (v) => (typeof v === 'string' ? v : '');
export default {
  id: 'whistle', version: 1, fullscreen: true, pressStarts: true, start: 'Whistle', verbs: 'whistle, call, shout across',
  claims: () => false,          // only where the story asks for it with a game:whistle tag
  params: (cp) => ({ seconds: cp.timed }),
  public: (params) => ({ art: Array.isArray(params.art) ? params.art.filter((x) => typeof x === 'string').slice(0, 3) : [], hint: str(params.hint), start: str(params.start), title: str(params.title) }),
  moves(cp, pace, params = {}) {
    const weak = params.weak && cp.choices.some((c) => c.id === params.weak) ? [{ type: 'play', input: { kind: 'whistle', tap: true }, label: 'a short whistle', minMs: pace.minChoiceMs }] : [];
    return [{ type: 'play', input: { kind: 'whistle', reach: 1 }, label: 'whistle', minMs: pace.minChoiceMs }, ...weak, { type: 'wait', minMs: pace.minChoiceMs }];
  },
  resolve({ cp, input, params = {} }) {
    if (input && input.kind === 'timeout') return { id: fallbackOf(cp), by: 'timer' };
    if (!input || input.kind !== 'whistle') throw new Error(`cannot resolve ${JSON.stringify(input)}`);
    const call = visibleOf(cp)[0].id;
    if (input.tap) { const weak = params.weak && cp.choices.some((c) => c.id === params.weak) ? params.weak : call; return { id: weak, data: { input: { kind: 'whistle', tap: true } } }; }
    const reach = Math.max(0, Math.min(1, Number(input.reach) || 0));
    return { id: reach >= WHISTLE_TOP ? call : fallbackOf(cp), data: { input: { kind: 'whistle', reach: Math.round(reach * 100) / 100 } } };
  },
  wrong(cp, params = {}) {
    if (!(cp.timed > 0)) return 'a whistle needs how long there is: # timed:<seconds> (counted once the picture is up)';
    if (cp.hold > 0 || cp.grip > 0) return 'a whistle is not a hold: no # hold: or # grip: here';
    if (visibleOf(cp).length !== 1) return 'a whistle has one visible option (the call that carries)';
    if (!cp.choices.some((c) => c.hidden)) return 'a whistle needs a fallback: a # hidden option for the whistle the wind swallows';
    if (params.weak !== undefined && !cp.choices.some((c) => c.id === params.weak)) return `"weak": "${params.weak}" is not an option at this point`;
    if (params.art !== undefined && (!Array.isArray(params.art) || params.art.length > 3 || params.art.some((x) => typeof x !== 'string'))) return '"art" is a list of up to three pictures: away, half way, at the top';
    return '';
  },
  // Browser only: drawn by engine/ui/scene-games.js.
  // from: the press that opened it ({ x, y, id }), when the reader pressed the button and kept the finger down.
  mount(ui, cp, from) { ui.whistle(cp, from); },
};
