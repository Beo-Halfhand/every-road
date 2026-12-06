// Trace: the reader drags a finger along a line drawn on the picture: the cut, the knot, the way through. One line
// for each visible option (one, two or three); the line they finish is the option taken. Lifting the finger keeps
// what is done; they pick it up where they left it. Not against the clock. (chapter.json, "games": { "<point>":
// { "routes": [{ "id": "<option id>", "label": "<a word or two at its end>", "path": [[x, y], ...] }], "hint": "..." } };
// x and y run 0 to 100 across and down the pad.) With "art": "<bg>" the lines are drawn on that picture instead, in
// percent of it, and a point [x, y, 1] lies behind the thing in it (a wire wrapping a post: Storm Night 2·2·3).
// A line that goes on: a route with "from": "<another route's id>" carries on from where that route ends, so the two
// are one strand with a stop on it. The reader stops at the stop (a tap on its label, once the line has reached it)
// or draws on to the end; reaching the stop by itself ends nothing. "side": "below" puts a route's label under its end.
// An agent gets one plain move for each line and never drags.
//   input: { kind: 'trace', route: '<option id>' }
export default {
  id: 'trace', version: 1, fullscreen: true, start: 'Begin', verbs: 'cut, tie, lead, steer, draw',
  claims: () => false,          // only where the story asks for it with a game:trace tag
  params: () => ({}),
  moves(cp, pace, params = {}) {
    return (params.routes || []).filter((r) => cp.choices.some((c) => c.id === r.id && !c.hidden)).map((r) => ({ type: 'play', input: { kind: 'trace', route: r.id }, label: `trace: ${r.label || r.id}`, minMs: pace.minChoiceMs + 1500 }));
  },
  resolve({ cp, input, params = {} }) {
    const ok = input && input.kind === 'trace' && (params.routes || []).some((r) => r.id === input.route) && cp.choices.some((c) => c.id === input.route && !c.hidden);
    if (!ok) throw new Error(`cannot resolve ${JSON.stringify(input)}`);
    return { id: input.route, data: { input: { kind: 'trace', route: input.route } } };
  },
  wrong(cp, params = {}) {
    const ids = cp.choices.filter((c) => !c.hidden).map((c) => c.id), routes = params.routes;
    if (cp.timed > 0 || cp.hold > 0) return 'a trace is not against the clock: no # timed: or # hold: here';
    if (cp.choices.some((c) => c.hidden)) return 'a trace has no hidden option: every line is one the reader can draw';
    if (!Array.isArray(routes) || !routes.length) return 'needs "routes": [{ "id": "<option id>", "path": [[x, y], ...] }]';
    if (ids.length < 1 || ids.length > 3) return 'a trace has one, two or three options';
    for (const r of routes) {
      if (!r || !ids.includes(r.id)) return `route "${r && r.id}" is not an option at this point (${ids.join(', ')})`;
      if (!Array.isArray(r.path) || r.path.length < 2 || r.path.some((p) => !Array.isArray(p) || p.length < 2 || p.length > 3 || p.slice(0, 2).some((v) => typeof v !== 'number' || v < 0 || v > 100) || (p.length === 3 && p[2] !== 0 && p[2] !== 1))) return `route "${r.id}": "path" is two or more [x, y] points, each from 0 to 100 (a third number, 1, puts a point behind the thing on the picture)`;
      let len = 0; for (let i = 1; i < r.path.length; i++) len += Math.hypot(r.path[i][0] - r.path[i - 1][0], r.path[i][1] - r.path[i - 1][1]);
      if (r.from !== undefined) {   // it goes on from another line: that line must be there, and no line goes on from itself or in a ring
        if (typeof r.from !== 'string' || r.from === r.id || !routes.some((x) => x && x.id === r.from)) return `route "${r.id}": "from" names the line it goes on from (${routes.filter((x) => x && x.id !== r.id).map((x) => x.id).join(', ') || 'there is no other line'})`;
        if (routes.filter((x) => x && x.from === r.from).length > 1) return `two lines go on from "${r.from}": a strand does not fork`;
        let seen = [r.id], at = r; while (at && at.from) { at = routes.find((x) => x.id === at.from); if (at && seen.includes(at.id)) return `route "${r.id}": its "from" leads back to itself`; if (at) seen.push(at.id); }
        continue;   // its own part may be short: the strand as a whole is what is drawn
      }
      if (len < 30) return `route "${r.id}" is too short to draw (make it cross at least a third of the pad)`;
    }
    const missing = ids.filter((id) => !routes.some((r) => r.id === id)); if (missing.length) return `no line leads to ${missing.join(', ')}`;
    if (new Set(routes.map((r) => r.id)).size !== routes.length) return 'two lines lead to the same option';
    return '';
  },
  // Browser only: drawn by engine/ui/games.js.
  mount(ui, cp) { ui.trace(cp); },
};
