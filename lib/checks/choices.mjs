// Real choices: at every choice point the walk reached, each pair of options must leave different values, or
// different words before the next choice. Two options that change nothing and say the same thing are a fake choice.
import { createGame } from '../../engine/core/engine.js';
import { plain } from '../walk.mjs';
import { result } from './result.mjs';

function branch(contents, config, prefix, option, id) {
  const g = createGame({ contents, config, clock: () => 0, newId: () => id, seat: { mode: 'watch', agent: 'walk' }, tools: true, enforcePace: false });
  for (const a of prefix) g.act(a, { by: 'agent:walk' });
  const r = g.act({ type: 'choose', id: option.id }, { by: 'script' });   // a hidden fallback is chosen by id here
  const ev = r.events.find((e) => e.type !== 'seat');
  const effects = JSON.stringify((ev && ev.effects) || []);
  const words = [];
  for (let guard = 0; guard < 5000; guard++) {
    const o = g.observe(); if (o.type === 'choice' || o.type === 'end') break;
    const b = g.act({ type: 'advance' }, { by: 'script' }).beat;
    if (b.type === 'line') words.push(plain(b.text));
  }
  return { effects, words: JSON.stringify(words) };
}

export function checkChoices({ contents, config, walked }) {
  const problems = [], notes = [];
  const first = new Map();   // ch|point -> the first run and action index that reached it
  for (const r of walked.runs) for (const p of r.points) { const k = `${p.ch}|${p.point}`; if (!first.has(k)) first.set(k, { r, at: p.at }); }
  let pairs = 0;
  for (const [k, { r, at }] of first) {
    const prefix = r.actions.slice(0, at);
    // the walk's own run id: a die is seeded by the run, so a replay under another id can roll another road (LESSONS.md)
    const probe = createGame({ contents, config, clock: () => 0, newId: () => r.id, seat: { mode: 'watch', agent: 'walk' }, tools: true, enforcePace: false });
    for (const a of prefix) probe.act(a, { by: 'agent:walk' });
    const options = probe.listChoices();
    const outs = options.map((o) => ({ o, ...branch(contents, config, prefix, o, r.id) }));
    for (let i = 0; i < outs.length; i++) for (let j = i + 1; j < outs.length; j++) {
      pairs++;
      if (outs[i].effects === outs[j].effects && outs[i].words === outs[j].words) problems.push(`${k.replace('|', ': point "')}": "${outs[i].o.id}" and "${outs[j].o.id}" change nothing and say the same thing (a fake choice)`);
    }
  }
  notes.push(`${first.size} choice points, ${pairs} pairs of options compared`);
  return result('choices', { problems, notes });
}
