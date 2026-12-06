// The engine. One door for every player: observe(), actions(), act(). The screen, the tests and any future
// agent all go through it. Every choice becomes one event in the run's log; nothing else is saved.
//
// No screen, no network, no storage, no clock of its own: the caller passes clock() and newId().
//
//   const game = createGame({ contents, config, clock, newId })             a new run
//   const game = createGame({ contents, config, run, cursor })              resume (or re-play) a saved run
//   game.observe()  what is on screen now (never the hidden values)
//   game.actions()  what can be done now
//   game.act(action, { by })  do it; returns { ok, events, beat }
//
// getState() and listChoices() are the test seam (window.everyRoad); they are not part of the agent door.
import { loadStory, runAhead } from './story.js';
import { SCHEMA, DIGEST_FORM, diffVars, initEffects } from './events.js';
import { fold } from './fold.js';
import { migrate } from './migrate.js';
import { minMsFor, DEFAULT_PACE } from './pace.js';
import { gameFor, MINIGAMES } from '../minigames/index.js';
import { resolveTimed } from '../minigames/common.js';
import { test } from './rules.js';
import { checkSeat, authorize, seatFields, seatFromFields } from './seats.js';

export class ReplayError extends Error {}

export function createGame(opts) {
  // carry: tools only. Values handed to the FIRST chapter as if an earlier chapter had left them (the carries check
  // plays one chapter alone with chosen carried-in values). The game itself never passes it.
  // seat: an agent seat for a new run ({ mode, agent, slot?, lead? }, engine/core/seats.js). tools: the engine's own
  // players (walk, checks) may sit in any well-formed seat. strictBy: a held run, where a script may not act.
  const { contents, config = {}, clock = () => 0, newId = () => 'r_local0', strict = false, carry = null, tools = false, strictBy = false } = opts;
  const pace = { ...DEFAULT_PACE, ...(config.pace || {}) };
  const enabledGames = (config.content && config.content.minigames) || Object.keys(MINIGAMES);
  const chapters = contents.chapters;
  if (!chapters || !chapters.length) throw new Error('no chapters');

  let tNow = null;                       // during a re-play, the recorded time of the event being re-played
  const now = () => (tNow === null ? clock() : tNow);
  let run = { schema: SCHEMA, game: config.game || 'story', run: '', created: 0, content: {}, seat: { driver: 'human' }, digest: DIGEST_FORM, events: [] };
  let ci = -1, story = null, shadow = null, meta = null, pointsById = {};
  let obs = { type: 'gap' }, lastTags = {}, beats = 0, ended = false, chPicks = [], seen = [];
  let cp = null, cpGame = null;          // the current choice point, in full, and the plug-in that runs it
  let scene = '', bg = '';               // where the story is: the scene (from scene: tags) and the art on screen
  let shotScene = '', shotN = 0;         // which screen of its scene this is (the dev screen ID); a re-play counts it the same way
  let seat = null;                       // who holds the agent seat now (null: the person plays alone)
  let grant = null;                      // co-op: one choice point the person handed to the agent ({ agent, point }), until it is taken
  let vars = {};                         // the story values as the log has them (the running fold)
  const found = new Set();               // spots already touched in this run
  let obsAt = 0;
  let lastEvents = [];                   // events made by the current act()
  const listeners = new Set();
  const problems = [];

  // ── Chapters ──
  function startChapter(i) {
    ci = i; const c = chapters[i]; meta = c.meta;
    pointsById = Object.fromEntries((meta.points || []).map((p) => [p.id, p]));
    story = loadStory(c.json); shadow = loadStory(c.json);
    ended = false; beats = 0; chPicks = []; seen = []; lastTags = {}; obs = { type: 'gap' }; cp = null; cpGame = null; shotScene = ''; shotN = 0; grant = null;
    scene = (meta.scenes && meta.scenes[0] && meta.scenes[0].id) || ''; bg = '';
    if (i > 0) {   // carry-in: every value an earlier chapter left that this chapter's story also declares
      const st = fold(run.events);
      for (const k of story.names) if (k in st.vars) story.setVar(k, st.vars[k]);
    } else if (carry) {
      for (const k of story.names) if (k in carry) story.setVar(k, carry[k]);
    }
    const init = story.vars();
    shadow.load(story.save()); runAhead(shadow);
    run.content[c.id] = c.hash;
    record({ ch: c.id, scene, type: 'chapter.start', by: 'engine', effects: [...initEffects(init), ...diffVars(init, shadow.vars())] });
  }
  function finishChapter() {
    if (ended) return; ended = true;
    record({ ch: chapters[ci].id, scene, type: 'chapter.end', by: 'engine', effects: diffVars(known(), story.vars()) });
  }
  function record(fields) {
    const ev = { seq: run.events.length + 1, t: now(), ...fields };
    const effects = ev.effects; delete ev.effects; ev.effects = effects;   // keep effects last, for reading
    run.events.push(ev); lastEvents.push(ev);
    for (const e of effects) { if ('set' in e) vars[e.set] = e.to; else if ('add' in e) vars[e.add] = (Number.isInteger(vars[e.add]) ? vars[e.add] : 0) + e.by; }
    if (ev.point && ev.point.startsWith('spot.')) found.add(ev.point.slice(5));
    return ev;
  }
  // What the log says this chapter's story values are. Effects are always measured against this, so the log and
  // the story cannot drift apart, whatever happened between two picks.
  const known = () => { const o = {}; for (const k of story.names) o[k] = vars[k]; return o; };

  // ── Beats ──
  // Tags carried from a text-less step onto the line after it: the later line's own value wins, sounds and effects
  // add up in story order (rule A8: no background tag is ever lost).
  function carryTags(a, b) {
    if (!a) return { ...b, sfx: [...(b.sfx || [])], fx: [...(b.fx || [])] };
    return { ...a, ...b, sfx: [...(a.sfx || []), ...(b.sfx || [])], fx: [...(a.fx || []), ...(b.fx || [])] };
  }
  function advance() {
    if (ended) return obs;
    beats++;
    let carried = null;   // tags from steps with no text (a tag-only line before a conditional block): never dropped
    while (story.canContinue()) {
      const { text, tags } = story.step();
      lastTags = tags;
      if (typeof tags.scene === 'string') scene = tags.scene;
      if (typeof tags.bg === 'string') bg = tags.bg;
      if (tags.end) { finishChapter(); obs = { type: 'end', tags }; return obs; }
      if (!text) { carried = carryTags(carried, tags); continue; }
      const more = story.canContinue();
      const lineTags = carried ? carryTags(carried, tags) : { ...tags };
      delete lineTags.point; delete lineTags.game; delete lineTags.scene;   // engine tags are lifted off the line
      if (scene !== shotScene) { shotScene = scene; shotN = 0; }
      shotN++;
      obs = { type: 'line', text, tags: lineTags, choiceNext: !more && story.choices().length > 0, scene };
      seen.push(obs);
      return obs;
    }
    if (story.choices().length > 0) { obs = openChoice(); return obs; }
    finishChapter(); obs = { type: 'end', tags: {} };
    return obs;
  }
  function openChoice() {
    cp = {
      ask: typeof lastTags.ask === 'string' ? lastTags.ask : '',
      timed: lastTags.timed ? Number(lastTags.timed) : 0,
      hold: lastTags.hold ? Number(lastTags.hold) : 0,
      grip: lastTags.grip ? Number(lastTags.grip) : 0,
      point: typeof lastTags.point === 'string' ? lastTags.point : '',
      tagGame: typeof lastTags.game === 'string' ? lastTags.game : '',
      choices: story.choices(),
    };
    cpGame = gameFor(cp, enabledGames);
    return publicChoice();
  }
  // What a person sees at a choice point: the question, the visible options, any countdown. Hidden fallbacks are
  // not shown; "wait" (let the countdown run out) stands for them.
  function publicChoice() {
    return {
      type: 'choice', ask: cp.ask, timed: cp.timed, hold: cp.hold, ...(cp.grip ? { grip: cp.grip } : {}), point: cp.point, scene,
      // a game may say what of its data a person sees before they play (public); the rest stays in the story
      game: cpGame ? { id: cpGame.id, ...cpGame.params(cp), ...(cpGame.public ? cpGame.public(gameData(), { vars }) : gameData()) } : null,
      // a blind game (a die, a count) shows no options: they are what can happen, not what is offered
      choices: cpGame && cpGame.blind ? [] : cp.choices.filter((c) => !c.hidden).map((c) => ({ id: c.id, text: c.text })),
      wait: cp.timed > 0,
    };
  }

  // The choice that follows the line on screen, as a person will see it, without moving the story: the page lays it
  // out under the words before they start to come, so nothing moves when it shows (UX rule R12). Null anywhere else.
  function peekChoice() {
    if (obs.type !== 'line' || !obs.choiceNext) return null;
    const keep = [cp, cpGame]; const out = { ...openChoice(), chapter: chapters[ci].id }; [cp, cpGame] = keep;
    return out;
  }
  // Data a chapter gives a mini-game at one choice point (chapter.json, "games"): for layers, what can be read.
  const gameData = () => (meta.games && cp && meta.games[cp.point]) || {};
  function choose(id, by, data) {
    const c = cp && cp.choices.find((x) => x.id === id);
    if (!c) throw new Error(`No such choice: ${id}`);
    story.choose(c.index);
    shadow.load(story.save()); runAhead(shadow);   // run ahead to the next stop: these are this choice's effects
    const p = pointsById[cp.point] || {};
    const fields = { ch: chapters[ci].id, scene: p.scene || scene, type: p.kind || 'choice', point: cp.point, id, by };
    if (cpGame) fields.game = cpGame.id;
    if (data) fields.data = data;
    fields.effects = diffVars(known(), shadow.vars());
    const ev = record(fields);
    chPicks.push(id); beats = 0; obs = { type: 'gap' }; cp = null; cpGame = null; grant = null;
    return ev;
  }

  // ── Spots: things on the art that can be touched. Optional, logged, never required ──
  // A spot may carry a condition on the run's values, so one place can say different things on different runs.
  const spotsHere = () => (obs.type === 'line' ? (chapters[ci].spots || []).filter((sp) => sp.bg === bg && (!sp.scene || sp.scene === scene) && !found.has(sp.id) && (!sp.when || test(sp.when, vars))) : []);
  // A find (a playtest, 2026-11-15): spots marked "need" must all be found before the screen moves on. No timer. They are
  // the spots of this one screen: a needed spot is offered on the line it belongs to ("line": the screen's first
  // words, or the first line on its picture) and nowhere else.
  const needHere = () => spotsHere().filter((sp) => sp.need);
  const findAsk = () => (obs.tags && typeof obs.tags.find === 'string' ? obs.tags.find : 'Find them.');
  function touch(id, by) {
    const sp = spotsHere().find((x) => x.id === id);
    if (!sp) throw new Error(`Nothing to touch: ${id}`);
    const flag = sp.flag || `saw_${sp.id}`;
    if (story.names.includes(flag)) story.setVar(flag, true);
    return record({ ch: chapters[ci].id, scene, type: 'interaction', point: `spot.${sp.id}`, id: 'touch', by, at: beats, effects: [{ set: flag, to: true }] });
  }
  // A mini-game's result may set story values (which layer was read first) before the story moves on.
  function play(input, by) {
    const out = cpGame.resolve({ cp, input: input || {}, params: gameData(), state: fold(run.events), seed: `${run.run}|${chapters[ci].id}|${cp.point}|${run.events.length}` });
    for (const e of out.effects || []) { const k = e.set || e.add; if (!story.names.includes(k)) continue; story.setVar(k, 'set' in e ? e.to : (story.vars()[k] || 0) + e.by); }
    choose(out.id, out.by || by, out.data);
  }

  // ── The seat: who may act. Recorded as an event, so a re-play knows it and the fingerprint covers it ──
  // The scene on a seat event is a label for a reader of the log, not story state: a re-play takes it from the event
  // as it stands. (It used to be worked out again, from wherever the re-play stood, so a seat taken after a scene
  // change with no pick since failed its own re-play, and the held run could not be served.)
  function setSeat(next, by, label) {
    const norm = next ? checkSeat(config, next, { tools }) : null;
    seat = norm; grant = null;
    return record({ ch: chapters[ci].id, scene: typeof label === 'string' ? label : scene, type: 'seat', by, ...seatFields(norm), effects: [] });
  }

  // A hand-off (a playtest, 2026-11-16: "can you roll?"): in co-op the person gives the agent one choice point. It is an
  // event, so a re-play knows the agent's move there was allowed, and it is used up by whoever takes that choice. A
  // re-play sets it where the log has it, without moving the story (point: the choice it was given for).
  function handOver(by, label, point) {
    grant = { agent: seat.agent, point };
    return record({ ch: chapters[ci].id, scene: typeof label === 'string' ? label : scene, type: 'handoff', by, to: seat.agent, for: point, effects: [] });
  }

  // ── The door ──
  function observe() {
    const where = { chapter: chapters[ci].id, seat: seat ? { ...seat } : null };
    if (seat && obs.type === 'choice' && cp) where.turn = authorize(seat, { type: 'choose' }, `agent:${seat.agent}`, here()) ? 'human' : 'agent';
    if (seat && obs.type === 'choice' && cp && grant && grant.point === cp.point) where.handoff = grant.agent;
    if (obs.type === 'choice') return { ...publicChoice(), ...where };
    if (obs.type === 'line') { const sp = spotsHere(); const need = sp.filter((x) => x.need).length; return { ...obs, ...where, spots: sp.map((x) => ({ id: x.id, x: x.x, y: x.y, r: x.r || 7, ...(x.need ? { need: true } : {}) })), ...(need ? { find: { left: need, ask: findAsk() } } : {}) }; }
    return { ...obs, ...where };
  }
  // actions(by): only what `by` may do now (an agent in its seat, or the person); with no `by`, everything on offer.
  function actions(by) {
    const all = offered();
    return by ? all.filter((a) => !authorize(seat, a, by, here(), { strictBy })) : all;
  }
  const here = () => (obs.type === 'choice' && cp ? { crew: (pointsById[cp.point] || {}).crew || '', granted: grant && grant.point === cp.point ? grant.agent : '' } : null);
  function offered() {
    if (obs.type === 'gap' || obs.type === 'line') { const sp = spotsHere(); const touches = sp.map((x) => ({ type: 'touch', id: x.id, ...(x.need ? { need: true } : {}) })); return sp.some((x) => x.need) ? touches : [{ type: 'advance' }, ...touches]; }
    if (obs.type === 'choice') {
      if (cpGame) return cpGame.moves(cp, pace, gameData());
      const moves = cp.choices.filter((c) => !c.hidden).map((c) => ({ type: 'choose', id: c.id, minMs: pace.minChoiceMs }));
      if (cp.timed > 0) moves.push({ type: 'wait', minMs: pace.minChoiceMs });
      return moves;
    }
    if (obs.type === 'end' && ci + 1 < chapters.length) return [{ type: 'advance' }];
    return [];
  }
  function act(a, o = {}) {
    const by = o.by || 'human';
    const why = authorize(seat, a, by, here(), { strictBy });
    if (why) return { ok: false, refused: true, reason: why, events: [], beat: observe() };
    if (opts.enforcePace !== false && by.startsWith('agent:')) {
      const need = minMsFor(observe(), pace), waited = clock() - obsAt;
      if (waited < need) return { ok: false, reason: 'too soon', retryInMs: need - waited, events: [], beat: observe() };
    }
    // A find: an agent (or a seat's person, through the door) must touch every needed spot before reading on. The
    // page holds its own Continue back the same way; the engine's own tools (the walk, the map) may read past one.
    if (a.type === 'handoff' && (obs.type !== 'choice' || !cp || (grant && grant.point === cp.point))) return { ok: false, refused: true, reason: obs.type === 'choice' && cp ? 'this one is already handed over' : 'nothing to hand over: there is no choice up', events: [], beat: observe() };
    if (a.type === 'advance' && obs.type === 'line' && by.startsWith('agent:') && needHere().length) return { ok: false, refused: true, reason: `find them first: touch ${needHere().map((x) => x.as || x.id).join(', ')}`, events: [], beat: observe() };
    lastEvents = [];
    if (a.type === 'advance') {
      if (obs.type === 'choice') throw new Error('at a choice: choose, wait or play');
      if (obs.type === 'end') { if (ci + 1 < chapters.length) startChapter(ci + 1); else return { ok: true, events: [], beat: observe() }; }
      advance();
    } else if (a.type === 'choose') {
      if (obs.type !== 'choice') throw new Error('not at a choice');
      if (cpGame && cpGame.blind && by.startsWith('agent:')) throw new Error('this moment is played, not chosen: play');   // an agent does not pick what a die shows (the engine's own tools may, to walk every road)
      choose(a.id, by);
    } else if (a.type === 'wait') {
      if (obs.type !== 'choice' || !(cp.timed > 0)) throw new Error('nothing to wait for');
      choose(resolveTimed(cp, { kind: 'timeout' }).id, by);
    } else if (a.type === 'play') {
      if (obs.type !== 'choice' || !cpGame) throw new Error('no mini-game here');
      play(a.input, by);
    } else if (a.type === 'touch') {
      touch(a.id, by);
    } else if (a.type === 'seat') {
      setSeat(a.seat || null, by, a.scene);   // scene: only a re-play of a log passes it (engine/core/view.js)
    } else if (a.type === 'handoff') {
      handOver(by, a.scene, cp.point);
    } else throw new Error(`unknown action ${a.type}`);
    obsAt = clock();
    const res = { ok: true, events: lastEvents.slice(), beat: observe() };
    for (const fn of listeners) { try { fn(res); } catch (e) { /* a watcher never breaks the game */ } }
    return res;
  }

  // ── Re-play a saved run: every event is taken again and must come out the same ──
  function replay(src, cursor) {
    const header = migrate(src);
    run = { ...run, ...header, content: {}, events: [] };
    const fail = (why) => { problems.push(why); if (strict) throw new ReplayError(why); };
    const evs = header.events;
    for (let n = 0; n < evs.length; n++) {
      const ev = evs[n]; tNow = ev.t;
      const before = run.events.length;
      if (ev.type === 'seat') {
        const why = authorize(seat, { type: 'seat' }, ev.by, null, { strictBy });
        if (why) { fail(`event ${ev.seq}: ${why}`); break; }
        try { setSeat(seatFromFields(ev), ev.by, ev.scene); } catch (e) { fail(`event ${ev.seq}: ${e.message}`); break; }
        const made0 = run.events[before];
        if (!made0 || JSON.stringify(made0) !== JSON.stringify(ev)) fail(`event ${ev.seq} came out different on re-play`);
        continue;
      }
      if (ev.type === 'handoff') {
        const why = authorize(seat, { type: 'handoff' }, ev.by, null, { strictBy });
        if (why || !seat || seat.agent !== ev.to) { fail(`event ${ev.seq}: ${why || 'a hand-off to an agent that is not seated'}`); break; }
        handOver(ev.by, ev.scene, ev.for);
        const made1 = run.events[before];
        if (!made1 || JSON.stringify(made1) !== JSON.stringify(ev)) fail(`event ${ev.seq} came out different on re-play`);
        continue;
      }
      if (ev.type === 'chapter.start') {
        const i = chapters.findIndex((c) => c.id === ev.ch);
        if (i < 0) throw new ReplayError(`unknown chapter ${ev.ch}`);
        if (header.content && header.content[ev.ch] && header.content[ev.ch] !== chapters[i].hash) fail(`chapter ${ev.ch} was played on other content (${header.content[ev.ch].slice(0, 12)})`);
        startChapter(i);
      } else if (ev.type === 'chapter.end') {
        while (!ended && obs.type !== 'choice') advance();
        if (!ended) { fail(`expected the end of ${ev.ch} at event ${ev.seq}`); break; }
      } else if (ev.point && ev.point.startsWith('spot.')) {
        while (beats < ev.at && obs.type !== 'choice' && !ended) advance();
        const id = ev.point.slice(5);
        if (!spotsHere().some((sp) => sp.id === id)) { fail(`event ${ev.seq}: nothing to touch called "${id}" here`); continue; }   // the art changed under a save: the touch is dropped, the run goes on
        const whyT = authorize(seat, { type: 'touch' }, ev.by, null, { strictBy });
        if (whyT) { fail(`event ${ev.seq}: ${whyT}`); break; }
        touch(id, ev.by);
      } else {
        while (obs.type !== 'choice' && !ended) advance();
        if (ended || cp.point !== ev.point || !cp.choices.some((c) => c.id === ev.id)) {
          const why = `event ${ev.seq}: "${ev.id}" at "${ev.point}" is not on offer here`;
          if (strict) throw new ReplayError(why);
          problems.push(why);
          // The story changed under a save: restart this chapter, keep every earlier one.
          const startAt = run.events.findIndex((e) => e.type === 'chapter.start' && e.ch === chapters[ci].id);
          run.events = run.events.slice(0, startAt); tNow = null; startChapter(ci); cursor = null;
          break;
        }
        const whyC = authorize(seat, { type: ev.data && ev.data.input ? 'play' : 'choose' }, ev.by, here(), { strictBy });
        if (whyC) { fail(`event ${ev.seq}: ${whyC}`); break; }
        if (ev.data && ev.data.input && cpGame) play(ev.data.input, ev.by); else choose(ev.id, ev.by);
      }
      const made = run.events[before];
      if (!made || JSON.stringify(made) !== JSON.stringify(ev)) fail(`event ${ev.seq} came out different on re-play`);
    }
    tNow = null;
    if (cursor && chapters[ci] && cursor.ch === chapters[ci].id && Number.isInteger(cursor.beats)) {
      // Up to the screen the cursor names, counted from the last pick. Re-playing a touch has already shown some of
      // those screens, so this counts what is left, not the whole number again.
      while (beats < cursor.beats && !ended && obs.type !== 'choice') advance();
    }
  }

  if (opts.run) replay(opts.run, opts.cursor);
  else { run.run = newId(); run.created = clock(); startChapter(0); if (opts.seat) setSeat(opts.seat, 'human'); }
  // A held run is rebuilt for every request: the pace floor counts from when the last action was taken, not from now.
  obsAt = Number.isInteger(opts.obsAt) ? opts.obsAt : clock();

  return {
    observe, actions, act, peek: peekChoice,
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    run: () => JSON.parse(JSON.stringify(run)),
    cursor: () => ({ ch: chapters[ci].id, beats }),
    state: () => fold(run.events),
    seen: () => seen.slice(),
    problems: () => problems.slice(),
    chapter: () => chapters[ci].id,
    seat: () => (seat ? { ...seat } : null),
    contents, config,
    scene: () => scene,
    bg: () => bg,   // the picture on screen now (a choice keeps the picture above it)
    // Which screen this is: the chapter, its scene and the line screen's number in that scene (a choice keeps the
    // number of the passage it sits under). The dev screen ID, and the agent door's (observation.screen).
    screen: () => ({ ch: chapters[ci].id, scene: shotScene || scene, n: shotN }),
    eventCount: () => run.events.length,
    spot: (id) => (chapters[ci].spots || []).find((sp) => sp.id === id) || null,
    meta: () => meta,
    // The test seam. Hidden values: tests and the window.everyRoad hook only, never an agent seat.
    getState() {
      return { ...story.vars(), choices: chPicks.slice(), atChoice: !story.canContinue() && story.choices().length > 0, ended };
    },
    listChoices() {
      return obs.type === 'choice' ? cp.choices.map((c) => ({ id: c.id, text: c.text, hidden: c.hidden, index: c.index })) : (story.canContinue() ? [] : story.choices().map((c) => ({ id: c.id, text: c.text, hidden: c.hidden, index: c.index })));
    },
  };
}
