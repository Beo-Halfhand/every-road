// Three stones, face down. One of them glints. The reader takes one, and then all three turn, so they see what they
// passed up and whether the glint was honest. (From Runecast, a Shieldwall game by the same author: "cast the runes".)
// Underneath: an ordinary choice with exactly three visible options, left to right. The chapter says which glints and
// what is under each (chapter.json, "games": { "<point>": { "glint": "<option id>", "faces": { "<option id>":
// "<what is under it>", ... }, "noun": "stone" } }). What is under them is not shown until one is taken.
export default {
  id: 'runes', version: 1, verbs: 'pick blind, take one, read the tell',
  claims: () => false,          // only where the story asks for it with a game:runes tag
  params: () => ({}),
  public: (params) => ({ glint: typeof params.glint === 'string' ? params.glint : '', noun: typeof params.noun === 'string' ? params.noun : 'stone' }),
  moves: (cp, pace) => cp.choices.filter((c) => !c.hidden).map((c) => ({ type: 'choose', id: c.id, minMs: pace.minChoiceMs })),
  resolve({ cp, input }) { if (input && input.kind === 'pick' && cp.choices.some((c) => c.id === input.id)) return { id: input.id }; throw new Error(`cannot resolve ${JSON.stringify(input)}`); },
  wrong(cp, params = {}) {
    const ids = cp.choices.filter((c) => !c.hidden).map((c) => c.id);
    if (ids.length !== 3 || cp.choices.length !== 3) return 'three stones: exactly three options, none hidden';
    if (cp.timed > 0 || cp.hold > 0) return 'the stones are not against the clock: no # timed: or # hold: here';
    if (params.glint !== undefined && params.glint !== '' && !ids.includes(params.glint)) return `"glint": "${params.glint}" is not one of the three options (${ids.join(', ')})`;
    const faces = params.faces || {};
    for (const id of ids) if (typeof faces[id] !== 'string' || !faces[id].trim()) return `"faces" needs what is under "${id}" (a word or two)`;
    return '';
  },
  render(ui, cp, live) { ui.stones(cp, live); return true; },
};
