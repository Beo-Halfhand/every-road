// Gather: a short game of its own. Things drift about the screen and the reader taps each one to bring it in before
// the time is up: the sheep, the papers in the wind, the fireflies. How many came in decides the option (chapter.json,
// "games": { "<point>": { "items": 6, "seconds": 12, "noun": "sheep", "bands": [{ "upTo": 3, "id": "few" }, { "upTo":
// 6, "id": "all" }], "flag": "<a value to put the count in>", "hint": "...", "glyph": "<one character drawn on each>" } }). Once it has begun it runs to its end.
// With "targets": { "<bg>": [[x, y, w, h], ...] } the things are the animals painted in that picture: each gets a
// hit area and a ring at its feet, and they are played on the picture (Storm Night 2·2·5, the author's pick, 2026-11-15).
// An agent gets one plain move for each band and is never asked to be quick.
//   input: { kind: 'gather', got: <how many> }
import { bandFor, bandsWrong } from './common.js';

const itemsOf = (params) => (Number.isInteger(params.items) && params.items >= 2 && params.items <= 12 ? params.items : 6);
export default {
  id: 'gather', version: 1, fullscreen: true, blind: true, start: 'Begin', verbs: 'round up, catch, collect',
  claims: () => false,          // only where the story asks for it with a game:gather tag
  params: () => ({}),
  public: (params) => ({ items: itemsOf(params), seconds: Number(params.seconds) > 0 ? Number(params.seconds) : 12, noun: typeof params.noun === 'string' ? params.noun : '', hint: typeof params.hint === 'string' ? params.hint : '', start: typeof params.start === 'string' ? params.start : '', glyph: typeof params.glyph === 'string' ? [...params.glyph].slice(0, 2).join('') : '', targets: params.targets && typeof params.targets === 'object' ? params.targets : null }),
  moves(cp, pace, params = {}) {
    const top = itemsOf(params);
    return (params.bands || []).map((b) => ({ type: 'play', input: { kind: 'gather', got: Math.min(top, b.upTo) }, label: `bring in ${Math.min(top, b.upTo)} of ${top}`, minMs: pace.minChoiceMs + 1500 }));
  },
  resolve({ input, params = {} }) {
    if (!input || input.kind !== 'gather' || !Number.isInteger(input.got)) throw new Error(`cannot resolve ${JSON.stringify(input)}`);
    const got = Math.max(0, Math.min(itemsOf(params), input.got)), band = bandFor(params.bands, got);
    return { id: band.id, effects: params.flag ? [{ set: params.flag, to: got }] : [], data: { input: { kind: 'gather', got } } };
  },
  wrong(cp, params = {}) {
    if (cp.timed > 0 || cp.hold > 0) return 'gather keeps its own time ("seconds" in chapter.json): no # timed: or # hold: here';
    if (params.items !== undefined && itemsOf(params) !== params.items) return '"items" is a whole number from 2 to 12';
    if (params.seconds !== undefined && !(Number(params.seconds) >= 4 && Number(params.seconds) <= 30)) return '"seconds" is from 4 to 30: it is a short game';
    if (params.targets !== undefined) {   // the things themselves, on the picture: { "<bg>": [[x, y, w, h], ...] } in percent of it
      if (!params.targets || typeof params.targets !== 'object' || Array.isArray(params.targets)) return '"targets" is { "<picture>": [[x, y, w, h], ...] }: where each one stands, in percent of the picture';
      for (const [bg, list] of Object.entries(params.targets)) {
        if (!Array.isArray(list) || list.length !== itemsOf(params)) return `"targets" for "${bg}": ${Array.isArray(list) ? list.length : 0} of them; "items" is ${itemsOf(params)}`;
        if (list.some((t) => !Array.isArray(t) || t.length !== 4 || t.some((v) => typeof v !== 'number' || v < 0 || v > 100))) return `"targets" for "${bg}": each is [x, y, w, h], from 0 to 100`;
      }
    }
    return bandsWrong(params.bands, cp.choices.map((c) => c.id), itemsOf(params));
  },
  // Browser only: drawn by engine/ui/games.js.
  mount(ui, cp) { ui.gather(cp); },
};
