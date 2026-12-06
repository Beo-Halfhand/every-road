// Pick your cast (0.0.21; made for the kids edition, open to any story): the reader picks characters, or a place,
// from big picture cards, and the story uses them by name and by picture from then on. The cards are the chapter's
// (chapter.json, "games": { "<point>": {
//     "pick": 3,                                    how many to pick (1 to 6)
//     "vars": ["friend1", "friend2", "friend3"],    the story values the picks go into, in the order they are picked
//     "cards": [{ "id": "cow", "name": "Daisy", "art": "sticker.cow", "sound": "moo", "kind": "cow", ... }],
//     "title": "Who lives in the barn?",            optional: the words over the cards (else the question)
//     "go": "Off we go!" } })                       optional: the button once enough are picked (more than one)
// A pick sets each value in "vars" to a card's id, and every other word on that card to <value>_<field> wherever the
// story declares one (VAR friend1_name = "" gets "Daisy"), so the story says {friend1_name} and a sticker scene shows
// friend1's picture (engine/ui/stickers.js). Everything a card says is the chapter's own data: one place for it.
// The Ink under it is one option (# game:cast on the question line); nobody picks the option, the cards do. A pick is
// one event like any other: it is saved, re-played, carried into later chapters and drawn on the choice map.
//   input: { kind: 'cast', ids: ['cow', 'duck', 'pig'] }
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const VAR = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
const cardsOf = (params) => (Array.isArray(params.cards) ? params.cards.filter((c) => c && typeof c === 'object' && ID.test(c.id || '')) : []);
const pickOf = (params) => (Number.isInteger(params.pick) && params.pick >= 1 && params.pick <= 6 ? params.pick : 1);
const show = (c) => ({ id: c.id, name: typeof c.name === 'string' ? c.name : c.id, ...(typeof c.art === 'string' ? { art: c.art } : {}), ...(typeof c.sound === 'string' ? { sound: c.sound } : {}) });

// The picks a run would make with no reader (the walk, the checks, an agent): a window over the cards, so the walk
// meets every card in every slot.
function windows(params) {
  const cards = cardsOf(params), n = cards.length, k = Math.min(pickOf(params), n), out = [];
  for (let s = 0; s < n; s++) out.push(Array.from({ length: k }, (_, j) => cards[(s + j) % n].id));
  return out;
}

export default {
  id: 'cast', version: 1, fullscreen: true, blind: true, start: 'Choose', verbs: 'choose who, pick a place',
  claims: () => false,          // only where the story asks for it with a game:cast tag
  params: () => ({}),
  // What the reader sees: the cards (their names, pictures and sounds; never the other words the story keeps).
  public: (params) => ({ pick: pickOf(params), cards: cardsOf(params).map(show), title: typeof params.title === 'string' ? params.title : '', go: typeof params.go === 'string' ? params.go : '', start: typeof params.start === 'string' ? params.start : '' }),
  moves(cp, pace, params = {}) {
    const names = new Map(cardsOf(params).map((c) => [c.id, show(c).name]));
    return windows(params).map((ids) => ({ type: 'play', input: { kind: 'cast', ids }, label: `choose ${ids.map((id) => names.get(id)).join(', ')}`, minMs: pace.minChoiceMs }));
  },
  resolve({ cp, input, params = {} }) {
    const cards = cardsOf(params), k = pickOf(params), vars = Array.isArray(params.vars) ? params.vars : [];
    const ids = input && input.kind === 'cast' && Array.isArray(input.ids) ? input.ids : null;
    if (!ids || ids.length !== k || new Set(ids).size !== k || ids.some((id) => !cards.some((c) => c.id === id))) throw new Error(`cannot resolve ${JSON.stringify(input)}: pick ${k} different cards`);
    const effects = [];
    ids.forEach((id, i) => {
      const v = vars[i]; if (!v) return; const card = cards.find((c) => c.id === id);
      effects.push({ set: v, to: id });
      for (const [f, w] of Object.entries(card)) if (f !== 'id' && (typeof w === 'string' || typeof w === 'number' || typeof w === 'boolean')) effects.push({ set: `${v}_${f}`, to: w });
    });
    const opt = cp.choices.find((c) => !c.hidden) || cp.choices[0];
    return { id: opt.id, effects, data: { input: { kind: 'cast', ids: ids.slice() } } };
  },
  mount(ui, cp) { ui.cast(cp); },
  wrong(cp, params = {}) {
    if (cp.timed > 0 || cp.hold > 0 || cp.grip > 0) return 'a cast is never against the clock: no # timed:, # hold: or # grip: here';
    if (cp.choices.length !== 1 || cp.choices[0].hidden) return 'one option under the cards (the cards decide; the option is the way on)';
    const all = Array.isArray(params.cards) ? params.cards : [];
    if (all.length < 2) return '"cards": at least two, each { "id", "name", "art" }';
    const seen = new Set();
    for (const c of all) {
      if (!c || !ID.test(c.id || '')) return `a card's "id" is lowercase letters, digits and - (${JSON.stringify(c && c.id)})`;
      if (seen.has(c.id)) return `card "${c.id}" is listed twice`; seen.add(c.id);
      if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 24) return `card "${c.id}" needs a "name" a child can read, 24 characters at most`;
      if (typeof c.art !== 'string' || !/^(sticker|bg|portrait)\.[a-z0-9_-]+$/.test(c.art)) return `card "${c.id}" needs its "art" (a picture's key: sticker.cow, bg.barn-pond)`;
    }
    if (params.pick !== undefined && pickOf(params) !== params.pick) return '"pick" is how many to pick: a whole number from 1 to 6';
    if (pickOf(params) >= all.length) return `"pick": ${pickOf(params)} of ${all.length} cards is no choice: give more cards than are picked`;
    const vars = params.vars;
    if (!Array.isArray(vars) || vars.length !== pickOf(params) || !vars.every((v) => typeof v === 'string' && VAR.test(v)) || new Set(vars).size !== vars.length) return `"vars": ${pickOf(params)} story value name${pickOf(params) === 1 ? '' : 's'}, one for each pick, in order`;
    for (const f of ['title', 'go', 'start']) if (params[f] !== undefined && (typeof params[f] !== 'string' || !params[f].trim() || params[f].length > 60)) return `"${f}": a short line, 60 characters at most`;
    return '';
  },
};
