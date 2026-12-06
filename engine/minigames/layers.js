// Layers: read in order. The player drags down through a few bands and each one is read. Every layer is always
// read; what the player decides is the order, and the story remembers which one they went to first (chapter.json,
// "games": { "<point>": { layers, flag } }). An agent gets plain moves and never drags.
//   input: { kind: 'layers', order: ['first', 'second', 'third'] }
const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])));
const clean = (input, params) => {
  const ids = (params.layers || []).map((l) => l.id);
  const order = [...new Set(Array.isArray(input.order) ? input.order : [])].filter((id) => ids.includes(id));
  for (const id of ids) if (!order.includes(id)) order.push(id);   // every layer is read in the end, top down
  return { kind: 'layers', order };
};

export default {
  id: 'layers', version: 1, fullscreen: true, start: 'Begin', verbs: 'read, sift, dig',
  claims: () => false,          // only where the story asks for it with a game:layers tag
  params: () => ({}),
  moves(cp, pace, params = {}) {
    const ids = (params.layers || []).map((l) => l.id);
    return perms(ids).map((order) => ({ type: 'play', input: { kind: 'layers', order }, label: `read ${order.join(', then ')}`, minMs: pace.minChoiceMs + 1500 * order.length }));
  },
  resolve({ cp, input, params = {} }) {
    const got = clean(input || {}, params);
    const effects = params.flag && got.order.length ? [{ set: params.flag, to: got.order[0] }] : [];
    const open = cp.choices.find((c) => !c.hidden) || cp.choices[0];
    return { id: open.id, effects, data: { input: got } };
  },
  // Browser only: the strata are drawn by src/ui/layers.js.
  mount(ui, cp) { ui.layers(cp); },
};
