// Agent seats. An agent plays through the same door as a person (observe, actions, act), sees only what a person
// sees, and is held to the pace floor. A seat says what it may do:
//
//   watch      the agent plays; the person watches. Every action is the agent's.
//   together   one advises, the other decides. lead "human": the person decides every choice and the agent only
//              suggests (its acts are refused). lead "agent": the agent decides every choice; either may read on.
//              With lead "human" (co-op) the person may hand the agent one choice point ("Let <agent> roll"): a
//              handoff event in the log, good for that one point, and the agent's act there is then allowed.
//   crew       the agent fills a named character slot the story declares (story.config.json agents.crew). It
//              decides that character's choices, the ones whose choice point names the slot (chapter.json points[]
//              "crew"), and nothing else. The person reads, looks around and decides every other choice.
//
// A story declares which seats and crew slots it offers; checkSeat refuses any other. authorize() is asked before
// every act and again for every event when a run is re-played, so a run can never claim a move its seat did not
// allow. Pure: no screen, no storage, no clock.
export const MODES = ['watch', 'together', 'crew'];
export const LEADS = ['human', 'agent'];
const NAME = /^[a-z0-9_-]{1,40}$/;
const CHOICE_ACTIONS = new Set(['choose', 'wait', 'play']);

// Returns the seat in its normal form, or throws with the reason. tools: the engine's own players (the walk, the
// checks) may sit in any well-formed seat; a game may only offer the seats its story declares, and only when
// agents are switched on.
export function checkSeat(config = {}, seat, { tools = false } = {}) {
  if (!seat || typeof seat !== 'object') throw new Error('a seat is { mode, agent }');
  const mode = seat.mode, agent = seat.agent;
  if (!MODES.includes(mode)) throw new Error(`seat mode "${mode}" is not one of ${MODES.join(', ')}`);
  if (typeof agent !== 'string' || !NAME.test(agent)) throw new Error('an agent needs a name: lowercase letters, digits, - and _, up to 40');
  const out = { mode, agent };
  if (mode === 'together') {
    const lead = seat.lead || 'human';
    if (!LEADS.includes(lead)) throw new Error(`together: lead must be ${LEADS.join(' or ')}`);
    out.lead = lead;
  }
  const a = config.agents || {};
  const slots = Array.isArray(a.crew) ? a.crew : [];
  if (mode === 'crew') {
    if (typeof seat.slot !== 'string' || !seat.slot) throw new Error('a crew seat names the character slot it fills');
    if (!slots.some((s) => s && s.id === seat.slot)) throw new Error(`crew slot "${seat.slot}" is not declared in story.config.json agents.crew`);
    out.slot = seat.slot;
  }
  if (!tools) {
    if (!a.enabled) throw new Error('agents are switched off in story.config.json (agents.enabled)');
    if (!Array.isArray(a.seats) || !a.seats.includes(mode)) throw new Error(`this story does not offer the "${mode}" seat (agents.seats)`);
  }
  return out;
}

// May `by` do `action` now? at: { crew, granted } of the current choice point (or null when not at one): crew is the
// slot the point belongs to; granted is the agent the person handed this one point to, if they did.
// Returns '' when allowed, or the reason it is not.
export function authorize(seat, action, by, at = null, { strictBy = false } = {}) {
  const type = action && action.type;
  if (by === 'engine') return '';
  if (by === 'script') return strictBy ? 'a script may not act in a held run' : '';
  const isAgent = typeof by === 'string' && by.startsWith('agent:');
  const human = by === 'human' || by === 'timer';
  if (!isAgent && !human) return `"${by}" may not act`;
  if (type === 'seat') return human ? '' : 'only the player changes the seat';
  if (type === 'handoff') return !human ? 'only the player hands a moment over' : suggestOnly(seat) ? '' : 'a hand-off is for co-op: the person decides, and hands one moment to their agent';
  const choice = CHOICE_ACTIONS.has(type);
  if (isAgent) {
    const name = by.slice(6);
    if (!seat) return `no seat for agent ${name}: the player has not given one`;
    if (seat.agent !== name) return `the seat is ${seat.agent}'s, not ${name}'s`;
    if (seat.mode === 'watch') return '';
    if (seat.mode === 'together') return seat.lead === 'agent' || (choice && at && at.granted === name) ? '' : 'together, the person decides: the agent may only suggest';
    // crew
    if (!choice) return 'a crew agent decides its character\'s choices; the person reads on';
    return at && at.crew === seat.slot ? '' : `this choice is not ${seat.slot}'s`;
  }
  // the person
  if (!seat) return '';
  if (seat.mode === 'watch') return 'an agent is playing this run: watch, or take the seat back';
  if (seat.mode === 'together') return seat.lead === 'agent' && choice ? 'together, the agent decides: suggest, or take the lead back' : '';
  // crew
  return choice && at && at.crew === seat.slot ? `this choice is ${seat.slot}'s, and an agent holds that seat` : '';
}

// The seat as the run's header keeps it, and as a seat event carries it (strings only, so the digest stays simple).
export function seatFields(seat) {
  if (!seat) return { mode: 'none', agent: '', slot: '', lead: '' };
  return { mode: seat.mode, agent: seat.agent, slot: seat.slot || '', lead: seat.lead || '' };
}
export function seatFromFields(f) {
  if (!f || !f.mode || f.mode === 'none') return null;
  const s = { mode: f.mode, agent: f.agent };
  if (f.slot) s.slot = f.slot;
  if (f.lead) s.lead = f.lead;
  return s;
}

// What an agent in a seat sees: the person's view, plus whose turn the current choice is. Never a hidden value.
export function suggestOnly(seat) { return !!seat && seat.mode === 'together' && seat.lead !== 'agent'; }
