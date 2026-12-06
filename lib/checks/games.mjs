// Small games (UX rules M1 to M3): each one is set up so it can be played, and they are used the way the rules say.
//
//   set up        every small game the walk met has what it needs (a grip its window and its fallback, a die its bands,
//                 three stones their faces, a trace its lines, a gather its bands): the game's own `wrong()` says what
//                 is missing. Data for a point that no game runs is named too (a missing `# game:` tag, or the game
//                 not listed in story.config.json "content": { "minigames": [...] }).
//   M1  the verb  the game is picked from what the character does. A point may say its verb (chapter.json, on the
//                 point: "verb": "hold on"); the note lists each game with its verb so the author can read it over.
//   M2  variety   never the same small game twice in a row, on any road, inside a chapter. A plain choice between
//                 two of them does not break the row: the reader's hand still does the same thing twice.
//   M3  one new   a chapter brings in at most one kind of small game the story has not used before. A demo story
//                 (features.demo) is let off: it is there to show the range.
//
// M2 and M3 are advice to the author, so they are warnings here; set "rules": { "games": "strict" } in
// story.config.json to make them fail the check.
import { MINIGAMES } from '../../engine/minigames/index.js';
import { result } from './result.mjs';

export const GAME_WORDS = { timed: 'a choice against a countdown', tap: 'one tap in time', hold: 'press and hold', grip: 'keep hold', trace: 'trace a line', dice: 'throw the die', runes: 'three to pick from', layers: 'drag to read', gather: 'gather' };
export function checkGames({ contents, config, walked }) {
  const problems = [], warnings = [], notes = [];
  const strict = !!(config.rules && config.rules.games === 'strict'), demo = !!(config.features && config.features.demo);
  const advise = (m) => (strict ? problems : warnings).push(m);
  const asks = walked.asks || [];
  // set up
  for (const c of contents.chapters) {
    const data = (c.meta && c.meta.games) || {};
    for (const a of asks.filter((x) => x.ch === c.id)) {
      const plugin = a.kind ? MINIGAMES[a.kind] : null;
      if (plugin && plugin.wrong) { const why = plugin.wrong({ choices: a.choices, timed: a.timed, hold: a.hold, grip: a.grip }, data[a.point] || {}); if (why) problems.push(`${c.id}: "${a.ask}" (${a.point}, ${a.id}), ${a.kind}: ${why}`); }
      // (a hold and a keep-hold may carry where their thing is on the picture: "ring", and a keep-hold its "pull" words)
      const forPicture = ['hold', 'grip'].includes(a.kind) && Object.keys(data[a.point] || {}).every((k) => k === 'ring' || ((k === 'pull' || k === 'soft') && a.kind === 'grip'));
      if (data[a.point] && !forPicture && (!a.kind || ['timed', 'tap', 'hold', 'grip'].includes(a.kind))) problems.push(`${c.id}: chapter.json has "games" data for "${a.point}", and no small game uses it: the question line needs # game:<name>, and the name must be in story.config.json "content": { "minigames": [...] }`);
    }
    for (const point of Object.keys(data)) if (!asks.some((a) => a.ch === c.id && a.point === point)) problems.push(`${c.id}: chapter.json has "games" data for "${point}", and no road reaches a choice point with that name`);
  }
  // M2: the same game twice in a row, on any road
  const rows = new Map();
  for (const run of walked.runs || []) {
    let last = null;
    for (const p of run.points) {
      if (!p.kind) continue;
      // (a cast is picked from cards, not played by hand: a place and then the friends are not the same move twice)
      if (last && last.ch === p.ch && last.kind === p.kind && last.point !== p.point && p.kind !== 'cast') { const k = `${p.ch}|${last.point}|${p.point}`; if (!rows.has(k)) rows.set(k, { ch: p.ch, kind: p.kind, a: last.point, b: p.point }); }
      last = p;
    }
  }
  for (const r of rows.values()) advise(`${r.ch}: ${GAME_WORDS[r.kind] || r.kind} twice in a row ("${r.a}", then "${r.b}"): give one of them a different small game, picked from its verb (M2)`);
  // M3: at most one new kind in a chapter
  const used = new Set(), per = [];
  for (const c of contents.chapters) {
    const kinds = []; for (const a of asks.filter((x) => x.ch === c.id && x.kind)) if (!kinds.includes(a.kind)) kinds.push(a.kind);
    const fresh = kinds.filter((k) => !used.has(k)); kinds.forEach((k) => used.add(k));
    per.push({ id: c.id, kinds, fresh });
    if (fresh.length > 1 && !demo) advise(`${c.id}: ${fresh.length} new kinds of small game in one chapter (${fresh.join(', ')}): bring in one at a time (M3)`);
  }
  if (!asks.some((a) => a.kind)) notes.push('no small game in this story');
  else {
    for (const p of per) if (p.kinds.length) notes.push(`${p.id}: ${p.kinds.join(', ')}${p.fresh.length ? ` (new here: ${p.fresh.join(', ')})` : ''}`);
    const verbs = [];
    for (const c of contents.chapters) for (const a of asks.filter((x) => x.ch === c.id && x.kind)) { const pt = ((c.meta && c.meta.points) || []).find((p) => p.id === a.point) || {}; verbs.push(`${a.id} ${a.point}: ${a.kind}${pt.verb ? ` for "${pt.verb}"` : ''}`); }
    notes.push(`each game and the verb it stands for (M1): ${verbs.join('; ')}`);
    if (demo && per.some((p) => p.fresh.length > 1)) notes.push('a demo story: more than one new kind in a chapter is allowed (M3)');
  }
  return result('games', { problems, warnings, notes });
}
