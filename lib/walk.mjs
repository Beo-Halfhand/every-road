// The walk: thousands of random runs through every chapter, played by an agent through the engine's one door. The
// walker sits in a "watch" seat as agent:walk and sees only what a person sees (observe() and actions()), so the
// walk is also the first proof that the agent door is enough to play a whole story. The pace floor is on: the
// walker's clock is virtual, and every action that comes too soon is refused and taken again after the wait.
//
// What it checks on every run: never more than rules.maxIdle screens with nothing to do; every choice has a question
// and a point id; every countdown can be waited out and every hold has a fallback; no hidden value reaches what an
// agent sees; no markup leaks onto a screen; every screen knows its scene; folding the log gives the story's own
// values at every chapter end. Over all runs: every option and every spot is reached, and every pick is in the
// choice graph. It also keeps what each run showed, for the beats, carries, choices and lists checks.
import { createGame } from '../engine/core/engine.js';
import { fold } from '../engine/core/fold.js';
import { valueNames } from '../engine/core/story.js';
import { wordsIn } from '../engine/core/reading.js';
import { idFor } from '../engine/core/screens.js';

export const plain = (t) => String(t || '').replace(/\^[a-z_]+ /g, ' ').replace(/@[\p{L}][\p{L}\p{N} .'’-]{0,38}?: /gu, ' ').replace(/[¶◆]/g, ' ').replace(/\s+/g, ' ').trim();
const words = (t) => plain(t).split(' ').filter(Boolean).length;
export const AGENT = 'walk';

export function walk({ contents, config, graphs = {}, paths = 2000, seed = 20261113 } = {}) {
  const by = `agent:${AGENT}`;
  const maxIdle = (config.rules && config.rules.maxIdle) || 3;
  let s0 = seed >>> 0; const rnd = () => { s0 = (s0 * 1664525 + 1013904223) >>> 0; return s0 / 4294967296; };
  const problems = new Set();
  const varNames = [...new Set(contents.chapters.flatMap((c) => valueNames(c.json)))];
  // A hidden value would show up as a key in what the agent is handed: "name": …
  const HIDDEN = varNames.length ? new RegExp(`"(${['effects', ...varNames].map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})"\\s*:`) : /"effects"\s*:/;
  const inGraph = new Set(Object.entries(graphs).flatMap(([ch, g]) => g.points.flatMap((p) => p.options.map((o) => `${ch}|${p.id}|${o.id}`))));
  const per = Object.fromEntries(contents.chapters.map((c) => [c.id, { options: new Map(), taken: new Map(), screens: new Set(), touched: new Set(), spots: new Set((c.spots || []).map((x) => x.id)), worstIdle: 0, minW: 1e9, maxW: 0, minC: 1e9, maxC: 0 }]));
  const runs = [];
  const clocks = new Map();   // every countdown and hold, with the most words any run put in front of it
  const screens = new Map();  // every distinct screen the walk was shown, with its screen ID (for the plain-language check)
  const asks = new Map();     // every choice point: its screen ID, its question and options as shown, its small game
  let paceHolds = 0, actsTaken = 0;

  for (let i = 0; i < paths; i++) {
    let t = 0;
    const g = createGame({ contents, config, clock: () => t, newId: () => `r_walk${i}`, seat: { mode: 'watch', agent: AGENT }, tools: true });
    const rec = { id: `r_walk${i}`, actions: [], points: [], chapters: {} };   // id: a replay of this road rolls its dice the same (LESSONS.md)
    const at = (ch) => (rec.chapters[ch] = rec.chapters[ch] || { text: [], scenes: [], tags: [], at: [], who: [] });
    let idle = 0, lastScene = null, lastCh = null, w = 0, k = 0, lastText = '';
    const act = (a) => {
      let r = g.act(a, { by });
      if (!r.ok && r.retryInMs) { paceHolds++; t += r.retryInMs; r = g.act(a, { by }); }
      if (!r.ok) { problems.add(`the agent door refused the walker: ${r.reason}`); return null; }
      rec.actions.push(a); actsTaken++; t += 1;
      return r;
    };
    // A screen the walker has just been shown.
    const seeLine = (b) => {
      const ch = b.chapter; const P = per[ch];
      idle++; w += words(b.text); P.screens.add(b.text); lastText = b.text;
      if (!screens.has(`${ch}|${b.text}`)) screens.set(`${ch}|${b.text}`, { ch, id: idFor(contents, g, b), text: b.text });
      const C = at(ch);
      C.text.push(plain(b.text)); C.tags.push(b.tags); C.at.push(b.scene);
      C.who.push((String(b.text).match(/(^|¶\s*)\^([a-z_]+) /g) || []).map((m) => m.replace(/^[¶\s]*\^/, '').trim()));   // a paragraph that opens with ^key shows that portrait
      if (b.scene !== lastScene || ch !== lastCh) C.scenes.push({ scene: b.scene, hasBg: !!(b.tags.bg || b.tags.cue || b.tags.hit), text: plain(b.text).slice(0, 60) });
      lastScene = b.scene; lastCh = ch;
      if (/[{}]|->|<>/.test(b.text)) problems.add(`${ch}: markup leaked onto a screen: ${b.text.slice(0, 80)}`);
      if (/\s[,.;:!?](\s|$)/.test(plain(b.text))) problems.add(`${ch}: a space before punctuation (an inline condition with a space before its | or }): ${plain(b.text).match(/.{0,30}\s[,.;:!?](\s|$)/)[0]}`);
      for (const para of String(b.text).split(/\s*¶\s*/)) { const q = para.trim().replace(/^\^[a-z_]+ /, ''); if (/@\p{L}/u.test(q.replace(/^@[\p{L}][\p{L}\p{N} .'’-]{0,38}?: /u, ''))) problems.add(`${ch}: a speaker mark (@Name:) that is not at the start of a paragraph, so it shows as plain text: ${q.slice(0, 60)}`); }
      if (/¶\s*$/.test(b.text) || /¶\s*¶/.test(b.text) || /^\s*¶/.test(b.text)) problems.add(`${ch}: an empty paragraph: ${b.text.slice(0, 80)}`);
      if (!b.scene) problems.add(`${ch}: a screen with no scene: ${b.text.slice(0, 60)}`);
    };
    for (let guard = 0; guard < 20000; guard++) {
      const o = g.observe(); const acts = g.actions(by);
      const ch = o.chapter || g.chapter(); const P = per[ch];
      if (HIDDEN.test(JSON.stringify(o)) || HIDDEN.test(JSON.stringify(acts))) problems.add(`${ch}: a hidden value reached what an agent sees`);
      if (o.type === 'end') {
        if (idle > maxIdle) problems.add(`${ch}: ${idle} screens with nothing to do before the end`);
        P.worstIdle = Math.max(P.worstIdle, idle);
        P.minW = Math.min(P.minW, w); P.maxW = Math.max(P.maxW, w); P.minC = Math.min(P.minC, k); P.maxC = Math.max(P.maxC, k);
        const own = { ...g.getState() }; delete own.choices; delete own.atChoice; delete own.ended; const folded = fold(g.run().events).vars;
        for (const key of Object.keys(own)) if (JSON.stringify(own[key]) !== JSON.stringify(folded[key])) { problems.add(`${ch}: fold(log) gives ${key} = ${JSON.stringify(folded[key])}, the story has ${JSON.stringify(own[key])}`); break; }
        at(ch).end = folded;                    // what the run's values were when this chapter ended (the end card reads them)
        if (!acts.length) break;              // the last chapter: nothing follows its end card
        idle = 0; w = 0; k = 0; lastScene = null;
        const r0 = act({ type: 'advance' }); if (!r0) break;
        if (r0.beat.type === 'line') seeLine(r0.beat);   // the next chapter's first screen
        continue;
      }
      if (o.type === 'choice') {
        const all = g.listChoices();          // the tool's own view, for coverage only: the agent never sees it
        const shown = Math.max(0, idle - 1);  // the screen the choice appears on is not an idle screen
        if (shown > maxIdle) problems.add(`${ch}: ${shown} screens with nothing to do before "${o.ask}"`);
        P.worstIdle = Math.max(P.worstIdle, shown);
        if (!o.ask) problems.add(`${ch}: a choice with no question (point "${o.point}")`);
        if (!o.point) problems.add(`${ch}: a choice point with no point: tag ("${o.ask}")`);
        if (o.hold && !all.some((c) => c.hidden)) problems.add(`${ch}: a hold with no fallback: ${o.ask}`);
        if (o.timed && !acts.some((a) => a.type === 'wait')) problems.add(`${ch}: a countdown that cannot be waited out: ${o.ask}`);
        for (const a of acts) if (a.type === 'choose' && all.find((c) => c.id === a.id && c.hidden)) problems.add(`${ch}: a hidden option was offered to the agent at "${o.point}"`);
        if (!P.options.has(o.point)) { P.options.set(o.point, new Set()); P.taken.set(o.point, new Set()); }
        all.forEach((c) => P.options.get(o.point).add(c.id));
        const kind = o.game ? o.game.id : o.timed > 0 ? 'timed' : '';   // which small game runs this point ('' for a plain choice)
        rec.points.push({ ch, point: o.point, at: rec.actions.length, kind });
        if (!asks.has(`${ch}|${o.point}`)) asks.set(`${ch}|${o.point}`, { ch, point: o.point, id: idFor(contents, g, o), ask: o.ask, options: (o.choices || []).map((c) => c.text), kind, timed: o.timed || 0, hold: o.hold || 0, grip: o.grip || 0, choices: all.map((c) => ({ id: c.id, hidden: !!c.hidden })) });
        if (o.timed > 0) {   // a moment against the clock: the most words any run put in front of it (the reading check)
          const n = wordsIn(lastText) + wordsIn(o.ask) + (o.choices || []).reduce((a2, c) => a2 + wordsIn(c.text), 0);
          const key = `${ch}|${o.point}`; const was = clocks.get(key);
          if (!was || n > was.words) clocks.set(key, { ch, point: o.point, ask: o.ask, timed: o.timed, hold: o.hold || 0, kind: o.game ? o.game.id : 'timed', words: n, least: was ? Math.min(was.least, n) : n });
          else was.least = Math.min(was.least, n);
        }
        const a = acts[Math.floor(rnd() * acts.length)];
        const r = act(a); if (!r) break;
        const ev = r.events.find((e) => e.point === o.point);
        if (ev) { P.taken.get(o.point).add(ev.id); if (!inGraph.has(`${ch}|${o.point}|${ev.id}`) && Object.keys(graphs).length) problems.add(`not in the choice graph: ${ch}/${o.point}/${ev.id}`); }
        idle = 0; k++; continue;
      }
      // a line, or the gap before the first one. Sometimes look at something first: a touch never moves the story.
      for (const a of acts.filter((x) => x.type === 'touch')) if (a.need || rnd() < 0.5) { if (act(a)) { P.touched.add(a.id); idle = 0; } }   // a find's spots, always; the rest, sometimes
      const r = act({ type: 'advance' }); if (!r) break;
      if (r.beat.type === 'line') seeLine(r.beat);
    }
    if (g.observe().type !== 'end' || g.chapter() !== contents.chapters.at(-1).id) problems.add(`a run did not reach the end of the last chapter (run ${i})`);
    // What each chapter started from: the values its chapter.start event set (everything carried in).
    for (const ev of g.run().events.filter((e) => e.type === 'chapter.start')) at(ev.ch).start = Object.fromEntries(ev.effects.filter((e) => 'set' in e).map((e) => [e.set, e.to]));
    rec.endVars = g.state().vars;
    runs.push(rec);
  }
  const stats = {};
  for (const c of contents.chapters) {
    const P = per[c.id];
    for (const [point, ids] of P.options) for (const id of ids) if (!P.taken.get(point).has(id)) problems.add(`${c.id}: never taken by the walker: "${id}" at "${point}"`);
    const gph = graphs[c.id];
    if (gph) for (const p of gph.points) for (const o of p.options) if (!P.options.has(p.id) || !P.options.get(p.id).has(o.id)) problems.add(`${c.id}: in the choice graph but never offered: ${p.id}/${o.id}`);
    for (const id of P.spots) if (!P.touched.has(id)) problems.add(`${c.id}: a spot that never came up: ${id}`);
    stats[c.id] = { points: P.options.size, options: [...P.options.values()].reduce((a, x) => a + x.size, 0), screens: P.screens.size, worstIdle: P.worstIdle, words: [P.minW, P.maxW], choices: [P.minC, P.maxC] };
  }
  return { problems: [...problems], stats, runs, paceHolds, actsTaken, paths, clocks: [...clocks.values()], screens: [...screens.values()], asks: [...asks.values()] };
}
