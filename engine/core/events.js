// Event shapes, the effect registry, and the checks every event passes.
// No screen, no network, no storage, no clock. Runs in the browser, in Node and in the Worker.

export const SCHEMA = 1;
export const DIGEST_FORM = 'sha256-c1';

// Event types. A choice or interaction is one pick at one choice point; chapter events frame a chapter.
// A seat event records who holds the agent seat from that point on (engine/core/seats.js); it changes no story value.
// A handoff event records that the person, in co-op, gave the agent one choice point to take ("Let <agent> roll"):
// `to` is the agent, `for` the choice point. It changes no story value either.
export const TYPES = ['chapter.start', 'choice', 'interaction', 'minigame', 'chapter.end', 'seat', 'handoff'];

// Who took an action: a person, the countdown running out, a script (tests, the window.everyRoad seam), an agent, the engine itself.
export const BY = /^(human|timer|script|engine|agent:[a-z0-9_-]{1,40})$/;

// The effect registry. Each operation changes the folded state in one way. A new operation is one entry here.
// set/add change story values; give/take keep a list of items.
export const EFFECTS = {
  set: { check: (e) => typeof e.set === 'string' && okValue(e.to), apply: (st, e) => { st.vars[e.set] = e.to; } },
  add: { check: (e) => typeof e.add === 'string' && Number.isInteger(e.by), apply: (st, e) => { st.vars[e.add] = (Number.isInteger(st.vars[e.add]) ? st.vars[e.add] : 0) + e.by; } },
  give: { check: (e) => typeof e.give === 'string', apply: (st, e) => { if (!st.items.includes(e.give)) st.items.push(e.give); } },
  take: { check: (e) => typeof e.take === 'string', apply: (st, e) => { st.items = st.items.filter((x) => x !== e.take); } },
};
export const opOf = (e) => Object.keys(EFFECTS).find((k) => k in e);

// Values in a run are strings, whole numbers and true/false only, so the canonical form (digest.js) is unambiguous.
export function okValue(v) {
  return typeof v === 'string' || typeof v === 'boolean' || Number.isInteger(v);
}

// Effects between two snapshots of the story's values: numbers that changed become add, everything else set.
export function diffVars(before, after) {
  const out = [];
  for (const k of Object.keys(after)) {
    const a = before[k], b = after[k];
    if (a === b) continue;
    if (Number.isInteger(a) && Number.isInteger(b)) out.push({ add: k, by: b - a });
    else out.push({ set: k, to: b });
  }
  return out;
}

// The initial values of a chapter's story, as set effects (the first part of a chapter.start event).
export function initEffects(vars) {
  return Object.keys(vars).map((k) => ({ set: k, to: vars[k] }));
}

// Throws on anything that is not a well-formed event. Used on load, on ingest and in tests.
export function checkEvent(ev, prevSeq) {
  const bad = (why) => { throw new Error(`bad event ${ev && ev.seq}: ${why}`); };
  if (!ev || typeof ev !== 'object') bad('not an object');
  if (!Number.isInteger(ev.seq) || ev.seq !== prevSeq + 1) bad(`seq must be ${prevSeq + 1}`);
  if (!Number.isInteger(ev.t) || ev.t < 0) bad('t must be a whole number of milliseconds');
  if (!TYPES.includes(ev.type)) bad(`unknown type ${ev.type}`);
  if (typeof ev.ch !== 'string' || !ev.ch) bad('ch missing');
  if (!BY.test(String(ev.by))) bad(`by "${ev.by}" not allowed`);
  if (ev.type === 'choice' || ev.type === 'interaction' || ev.type === 'minigame') {
    if (typeof ev.point !== 'string' || typeof ev.id !== 'string') bad('point and id are required');
    if (typeof ev.scene !== 'string') bad('scene is required');
  }
  if (ev.type === 'seat') {
    if (!['none', 'watch', 'together', 'crew'].includes(ev.mode)) bad('a seat event names its mode');
    if (ev.effects && ev.effects.length) bad('a seat event changes no story value');
  }
  if (ev.type === 'handoff') {
    if (typeof ev.to !== 'string' || !ev.to || typeof ev.for !== 'string' || !ev.for) bad('a handoff event names the agent (to) and the choice point (for)');
    if (ev.effects && ev.effects.length) bad('a handoff event changes no story value');
  }
  if (!Array.isArray(ev.effects)) bad('effects must be a list');
  for (const e of ev.effects) { const op = opOf(e); if (!op || !EFFECTS[op].check(e)) bad(`bad effect ${JSON.stringify(e)}`); }
  for (const [k, v] of Object.entries(ev)) {
    if (k === 'effects' || k === 'data') continue;
    if (!okValue(v)) bad(`field ${k} holds a value that is not a string, whole number or true/false`);
  }
  return true;
}

export function checkRun(run) {
  if (!run || typeof run !== 'object') throw new Error('not a run');
  if (run.schema !== SCHEMA) throw new Error(`schema ${run.schema}, expected ${SCHEMA} (migrate first)`);
  if (typeof run.run !== 'string' || !/^r_[A-Za-z0-9]{4,40}$/.test(run.run)) throw new Error('bad run id');
  if (!Array.isArray(run.events)) throw new Error('events missing');
  let prev = 0; for (const ev of run.events) { checkEvent(ev, prev); prev = ev.seq; }
  return true;
}
