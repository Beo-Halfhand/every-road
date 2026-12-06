// every-road play: the story a screen at a time, through the agent door, as a person sees it. For an agent that
// plays, and for a cold reviewer who must not read the story's files: it shows only what a reader is shown (the
// words, the question, the options, what a small game asks the hand to do) and never a hidden value.
//
//   every-road play --new          start a new run (Chapter 1) and show everything up to the first choice
//   every-road play --pick 2       take the second thing on offer, then show everything up to the next choice
//   every-road play                show where the run stands again
//
// The run is kept in build/play.json (or --save <file>): a log of what was done, re-played on every call, so a
// call can never see further than a reader would have got. Each screen is shown with its screen ID (1·2·4).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { buildData } from './build.mjs';
import { createGame } from '../engine/core/engine.js';
import { idFor, KINDS } from '../engine/core/screens.js';
import { recap } from '../engine/core/system.js';
import { sceneLabel, mainOf } from '../engine/core/pov.js';

const AGENT = 'reader';
const BY = `agent:${AGENT}`;
const para = (t) => String(t).replace(/\^[a-z_]+ /g, '').split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean)
  .map((p) => p.replace(/^@([\p{L}][\p{L}\p{N} .'’-]{0,38}?): (.*)$/u, '$1: “$2”').replace(/^◆\s*/, '◆ '));
// What a small game asks the hand to do, in a reader's words (never what an outcome leads to).
const HAND = {
  timed: 'a countdown: pick before the time runs out', tap: 'one tap, before the time runs out', hold: 'press and hold the button until it fills, before the time runs out',
  grip: 'press and keep hold until the pull is over; let go too long and you lose it', trace: 'a full-screen game: drag a finger along one of the lines',
  dice: 'a die: flick it, and the number decides', runes: 'three things face down, and one of them stands out: take one', layers: 'a full-screen game: drag down through each band to read it, in any order',
  gather: 'a full-screen game: tap each one to bring it in before the time is up',
  whistle: 'on the picture: drag up to shape a whistle, and let go at the top', tug: 'on the picture: press on the gate, push toward the post and hold it there against each gust, until the wind drops',
  lift: 'on the picture: take hold of it and swing it up to the line; let go and it sinks back',
};

export function stepPlay(root, { save = null, pick = null, fresh = false } = {}) {
  const file = resolve(root, save || join('build', 'play.json'));
  const { data } = buildData(root, { quiet: true });
  const contents = { chapters: data.chapters }, config = data.config, main = mainOf(config);
  const seat = { mode: 'watch', agent: AGENT };
  let saved = null;
  if (!fresh && existsSync(file)) { try { saved = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { saved = null; } }
  if (!fresh && !saved) return { code: 2, text: 'no run yet: every-road play --new' };
  const g = saved ? createGame({ contents, config, seat, tools: true, enforcePace: false, run: saved.run, cursor: saved.cursor }) : createGame({ contents, config, seat, tools: true, enforcePace: false, clock: () => Date.now(), newId: () => `r_${randomBytes(10).toString('hex')}` });   // a run of its own, so a throw of the die is its own
  const out = [];
  let pending = null;
  let shown = (saved && saved.shown) || 0;
  const offers = () => {
    const o = g.observe();
    if (o.type === 'end') return g.actions(BY).filter((a) => a.type === 'advance').map((a) => ({ a, label: 'Continue to the next chapter' }));
    if (o.type === 'line' && o.find) return g.actions(BY).filter((a) => a.type === 'touch' && a.need).map((a) => ({ a, label: `touch: ${(g.spot(a.id) || {}).label || a.id}` }));   // a find: each glint, touched
    if (o.type !== 'choice') return [];
    const byId = Object.fromEntries((o.choices || []).map((c) => [c.id, c.text]));
    return g.actions(BY).map((a) => ({ a, label: a.type === 'choose' ? byId[a.id] || a.id : a.type === 'wait' ? '(do nothing, and let the time run out)' : a.label || 'play' }));
  };
  // 1. what was picked
  if (pick !== null) {
    const list = offers();
    const n = Number(pick);
    if (!list.length) return { code: 2, text: 'nothing to pick here: every-road play shows where the run stands' };
    if (!Number.isInteger(n) || n < 1 || n > list.length) return { code: 2, text: `pick a number from 1 to ${list.length}` };
    const before = g.observe();
    const r = g.act(list[n - 1].a, { by: BY });
    if (!r.ok) return { code: 1, text: `that was refused: ${r.reason}` };
    out.push(`(you took: ${list[n - 1].label})`);
    // what a small game showed as it ended: the number the die landed on, what was under each stone, the lines read
    const ev = (r.events || []).find((e) => e.point && e.point === before.point);
    if (ev && ev.data && Number.isInteger(ev.data.face)) out.push(`(rolled ${ev.data.shown || ev.data.face}${ev.data.faces ? ` out of ${ev.data.faces}` : ''}${!ev.data.shown && ev.data.total !== ev.data.face ? `, ${ev.data.total} in all` : ''})`);
    if (ev && before.game && before.game.id === 'runes') { const faces = ((g.meta().games || {})[before.point] || {}).faces || {}; out.push(`(all three turn over: ${(before.choices || []).map((c) => `${c.text}: ${faces[c.id] || '?'}`).join('; ')})`); }
    if (ev && before.game && before.game.id === 'layers') { const ls = before.game.layers || []; const order = (ev.data && ev.data.input && ev.data.input.order) || ls.map((l) => l.id); for (const id of order) { const l = ls.find((x) => x.id === id); if (l) out.push(`(${l.label}: ${l.line})`); } }
    if (ev && ev.data && ev.data.input && Number.isInteger(ev.data.input.got)) out.push(`(you brought in ${ev.data.input.got})`);
    if (r.beat && r.beat.type === 'line') pending = r.beat;   // continuing past an end card shows the next chapter's first screen
    if (list[n - 1].a.type === 'touch') { const sp = g.spot(list[n - 1].a.id); if (sp) out.push(`(on the picture: ${sp.line})`); pending = null; }
  }
  // 2. the screens up to the next choice or end card
  let lastCrumb = '';
  const show = (b) => {
    if (!b || b.type !== 'line') return;
    const n = contents.chapters.findIndex((c) => c.id === g.chapter()) + 1;
    const crumb = sceneLabel(n, g.meta(), b.scene, main);
    if (crumb !== lastCrumb) { out.push('', `── ${crumb}${b.tags && b.tags.ctx ? ` · ${b.tags.ctx}` : ''} ──`); lastCrumb = crumb; }
    out.push('', `[${idFor(contents, g, b)}]`, ...para(b.text));
    if ((b.spots || []).length) out.push(`(something on the picture can be touched here; it is optional)`);
    shown++;
  };
  if (pending) show(pending);
  for (let guard = 0; guard < 500; guard++) {
    const o = g.observe();
    if (o.type === 'choice' || o.type === 'end' || (o.type === 'line' && o.find)) break;
    show(g.act({ type: 'advance' }, { by: BY }).beat);
  }
  // 3. where the run stands
  const o = g.observe();
  if (o.type === 'line' && o.find) {   // a find: the screen is up; its glints are touched before it moves on
    if (!out.some((l) => l.startsWith('[')) && !pending) { /* already shown on an earlier call */ }
    out.push('', `? ${o.find.ask}   [find: ${o.find.left} more on the picture, each with a glint; touch each one]`);
    offers().forEach((x, i) => out.push(`  ${i + 1}. ${x.label}`));
    out.push('', 'every-road play --pick <number>');
  } else if (o.type === 'choice') {
    const kind = o.game ? o.game.id : o.timed > 0 ? 'timed' : '';
    out.push('', `? ${o.ask}${kind ? `   [a small game, ${KINDS[kind] || kind}: ${HAND[kind] || ''}]` : ''}`);
    // what the screen shows that a list of options cannot: the stone that stands out, the bands to read
    if (kind === 'runes' && o.game.glint) { const c = (o.choices || []).find((x) => x.id === o.game.glint); if (c) out.push(`  (of the three, ${c.text.replace(/^The /, 'the ')} is the one that stands out)`); }
    if (kind === 'layers') out.push(`  (the bands: ${(o.game.layers || []).map((l) => l.label).join(', ')})`);
    if (kind === 'gather') out.push(`  (${o.game.items} of them, ${o.game.seconds} seconds)`);
    offers().forEach((x, i) => out.push(`  ${i + 1}. ${x.label}`));
    out.push('', 'every-road play --pick <number>');
  } else if (o.type === 'end') {
    const meta = g.meta(), end = meta.end || {};
    out.push('', `══ ${end.kicker || 'End of the chapter'}: ${end.title || ''} ══`);
    if (end.next) out.push(end.next);
    for (const [label, text] of recap(g.state().vars, data.recaps[g.chapter()])) out.push(`  ${label}: ${text}`);
    if (end.hint) out.push(`(${end.hint})`);
    const next = offers();
    if (next.length) { out.push('', `  1. ${next[0].label}`, '', 'every-road play --pick 1'); } else out.push('', 'The story is over.');
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ run: g.run(), cursor: g.cursor(), shown }, null, 1));
  return { code: 0, text: out.join('\n').trim() };
}
