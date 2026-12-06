// Re-play a run through the story and build the player's view of it. This is also the check that a run is
// real: every event is taken again, and must come out byte for byte the same (effects included).
//
// The player's view holds what the player was shown: the question, the option picked and its words, the ◆ lines
// that followed, and what they looked at. It never holds a flag, a counter or an effect. Those open per chapter,
// only once that chapter is finished, in its recap.
import { createGame } from './engine.js';
import { migrate } from './migrate.js';
import { fold } from './fold.js';
import { recap } from './system.js';

const paragraphs = (t) => String(t).split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean);

// tools: the run may hold a seat the config does not offer (a walk's or a check's). strictBy: a held run.
export function replayRun(src, contents, { cursor = null, config = {}, recapData = {}, strict = true, tools = false, strictBy = false } = {}) {
  const run = migrate(src);
  const problems = [];
  const evs = run.events;
  if (!evs.length || evs[0].type !== 'chapter.start') throw new Error('a run starts with chapter.start');
  let tNow = evs[0].t;
  const game = createGame({ contents, config, clock: () => tNow, newId: () => run.run, enforcePace: false, tools, strictBy });
  const viewEvents = [], noticed = [];
  let last = null;
  const note = (why) => { problems.push(why); if (strict) throw new Error(why); };
  const same = (made, ev) => { if (!made || JSON.stringify(made) !== JSON.stringify(ev)) note(`event ${ev.seq} came out different on re-play`); };
  const seeBeat = (b) => {
    if (b.type !== 'line') return;
    if (!last) return;
    if (b.tags.consequence) last.consequence.push(b.text.replace(/^◆\s*/, ''));
    else for (const p of paragraphs(b.text)) if (p.startsWith('◆')) last.consequence.push(p.replace(/^◆\s*/, ''));
  };
  const step = () => { const r = game.act({ type: 'advance' }); seeBeat(r.beat); return r; };

  same(game.run().events[0], evs[0]);
  for (let n = 1; n < evs.length; n++) {
    const ev = evs[n]; tNow = ev.t;
    if (ev.type === 'seat') {
      const r = game.act({ type: 'seat', scene: ev.scene, seat: ev.mode === 'none' ? null : { mode: ev.mode, agent: ev.agent, ...(ev.slot ? { slot: ev.slot } : {}), ...(ev.lead ? { lead: ev.lead } : {}) } }, { by: ev.by });
      if (!r.ok) note(`event ${ev.seq}: ${r.reason}`); else same(r.events[0], ev);
      continue;
    }
    if (ev.type === 'handoff') {   // co-op: the person gave the agent one choice point; made at that choice
      let g0 = 0; while (game.observe().type !== 'choice' && game.observe().type !== 'end' && g0++ < 5000) step();
      if (game.observe().type !== 'choice' || game.observe().point !== ev.for) { note(`event ${ev.seq}: no choice point "${ev.for}" to hand over here`); break; }
      const r = game.act({ type: 'handoff', scene: ev.scene }, { by: ev.by });
      if (!r.ok) note(`event ${ev.seq}: ${r.reason}`); else same(r.events[0], ev);
      continue;
    }
    if (ev.type === 'chapter.start') {
      if (game.observe().type !== 'end') note(`event ${ev.seq}: a chapter starts before the last one ended`);
      const r = game.act({ type: 'advance' }); same(r.events[0], ev); continue;
    }
    if (ev.type === 'chapter.end') {
      let guard = 0; while (game.observe().type !== 'end' && guard++ < 5000) { if (game.observe().type === 'choice') { note(`event ${ev.seq}: expected the end, found a choice`); break; } step(); }
      same(game.run().events[game.run().events.length - 1], ev); continue;
    }
    if (ev.point && ev.point.startsWith('spot.')) {   // something touched on the art: optional, at a known screen
      let g2 = 0; while (game.cursor().beats < ev.at && game.observe().type !== 'choice' && game.observe().type !== 'end' && g2++ < 5000) step();
      const id = ev.point.slice(5); const sp = game.spot(id);
      if (!game.actions().some((a) => a.type === 'touch' && a.id === id)) { note(`event ${ev.seq}: nothing to touch called "${id}" here`); continue; }
      const r = game.act({ type: 'touch', id }, { by: ev.by }); same(r.events[0], ev);
      noticed.push({ seq: ev.seq, ch: ev.ch, scene: ev.scene, id, line: sp ? sp.line : '' });
      continue;
    }
    let guard = 0; while (game.observe().type !== 'choice' && guard++ < 5000) { if (game.observe().type === 'end') break; step(); }
    const cp = game.observe();
    if (cp.type !== 'choice' || cp.point !== ev.point) { note(`event ${ev.seq}: no choice point "${ev.point}" here`); break; }
    const full = game.listChoices().find((c) => c.id === ev.id);
    if (!full) { note(`event ${ev.seq}: "${ev.id}" is not on offer at "${ev.point}"`); break; }
    const r = ev.data && ev.data.input ? game.act({ type: 'play', input: ev.data.input }, { by: ev.by }) : game.act({ type: 'choose', id: ev.id }, { by: ev.by });
    same(r.events[0], ev);
    last = { seq: ev.seq, t: ev.t, ch: ev.ch, scene: ev.scene, type: ev.type, point: ev.point, id: ev.id, by: ev.by, game: ev.game || '', ask: cp.ask, label: full.text, hidden: !!full.hidden, consequence: [] };
    viewEvents.push(last);
  }
  // After the last pick: only the screens the player has actually been shown (the cursor), never further.
  const done = evs[evs.length - 1].type === 'chapter.end';
  if (!done && cursor && Number.isInteger(cursor.beats)) {
    let g3 = 0; while (game.cursor().beats < cursor.beats && game.observe().type !== 'choice' && game.observe().type !== 'end' && g3++ < 5000) step();   // what is left of them: a touch may already have shown some
  }

  const state = fold(evs);
  const chapters = contents.chapters.filter((c) => state.chapters[c.id]).map((c) => ({ id: c.id, title: c.meta.title, finished: !!state.chapters[c.id].finished, content: run.content[c.id] || '' }));
  const recaps = {};
  for (const c of chapters) {
    if (!c.finished) continue;
    const endSeq = state.chapters[c.id].finished;
    const vars = fold(evs, { until: endSeq }).vars;
    const data = recapData[c.id];
    recaps[c.id] = {
      chapter: c.id,
      sentences: data ? recap(vars, data).map(([label, text]) => ({ label, text })) : [],
      hidden: {
        values: vars,
        effects: evs.filter((e) => e.ch === c.id && e.effects.length).map((e) => ({ seq: e.seq, type: e.type, point: e.point || '', id: e.id || '', effects: e.effects })),
      },
    };
  }
  return {
    ok: problems.length === 0, problems,
    header: { run: run.run, game: run.game, schema: run.schema, created: run.created, content: run.content, seat: run.seat, digest: run.digest },
    events: viewEvents, noticed, chapters, recaps, state, finished: done,
  };
}
