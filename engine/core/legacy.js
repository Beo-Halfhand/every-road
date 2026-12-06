// Runs from older places: a list of picks (the end card's map link when storage is blocked), and a save made on an
// older version of a chapter, placed on today's screen by its text.
import { createGame } from './engine.js';
import { loadStory } from './story.js';

// Plays a list of picks through the door. A hidden option can only have been taken by the countdown (by: timer).
function playIds(ids, { contents, config, newId }) {
  const game = createGame({ contents, config, clock: () => 0, newId });
  for (const id of ids) {
    let guard = 0;
    while (game.observe().type !== 'choice') { if (game.observe().type === 'end' || guard++ > 2000) throw new Error('the picks do not fit the story'); game.act({ type: 'advance' }); }
    const c = game.listChoices().find((x) => x.id === id);
    if (!c) throw new Error(`no "${id}" here`);
    game.act({ type: 'choose', id }, { by: c.hidden ? 'timer' : 'human' });
  }
  return game;
}

// A whole first chapter from its picks, played to its end (the map's fallback when the browser keeps nothing).
export function runFromPicks(ids, { contents, config, newId }) {
  const game = playIds(ids, { contents, config, newId });
  let guard = 0; while (game.observe().type !== 'end' && guard++ < 2000) game.act({ type: 'advance' });
  if (game.observe().type !== 'end') throw new Error('the picks do not reach the end');
  return game.run();
}

// One line of an older story: its text, or null at a choice point or the end.
function oldLine(st) {
  while (st.canContinue()) { const { text, tags } = st.step(); if (tags.end) return null; if (text) return text; }
  return null;
}
const plain = (t) => String(t).replace(/\^[a-z_]+ /g, '').replace(/@[\p{L}][\p{L}\p{N} .'’-]{0,38}?: /gu, '').replace(/[¶◆“”"]/g, ' ').replace(/\s+/g, ' ').trim();

// A save made on an older version of a chapter counts its screens in that version's screens. This finds the same
// place in today's story by text: the line the player was about to read (or, at a choice, the last one they read),
// and the screen of today's story that contains it. The player may see a few lines again; they never skip any.
//   oldJson: the compiled story the save was made on (content/archive/, by hash)   ids: the picks so far
//   oldBeats: screens shown since the last pick, in the old story                  game: today's game, replayed to the last pick
export function placeByText({ oldJson, ids, oldBeats, game }) {
  const st = loadStory(oldJson);
  for (const id of ids) {
    while (st.canContinue()) st.step();
    const c = st.choices().find((x) => x.id === id); if (!c) return 0;
    st.choose(c.index);
  }
  let last = null; for (let k = 0; k < oldBeats; k++) { const t = oldLine(st); if (t === null) break; last = t; }
  const next = oldLine(st);
  const target = plain(next !== null ? next : (last || ''));
  if (!target) return 0;
  // today's story, screen by screen from the last pick (on a copy, so the real game is not moved)
  const probe = createGame({ contents: game.contents, config: game.config, run: game.run(), clock: () => 0, enforcePace: false });
  // The same line, word for word; failing that, the line that shares the most of its words (a reworded line), if it
  // shares at least 60% of them.
  const wordsOf = (t) => t.toLowerCase().match(/[\p{L}\p{N}']+/gu) || [];
  const want = new Set(wordsOf(target)); let best = { beats: 0, score: 0 };
  for (let beats = 0; beats < 60; beats++) {
    const o = probe.observe(); if (o.type === 'choice' || o.type === 'end') break;
    const b = probe.act({ type: 'advance' }).beat;
    if (b.type === 'line' && plain(b.text).includes(target)) return beats;
    if (b.type === 'line' && want.size) { const have = new Set(wordsOf(plain(b.text))); let n = 0; for (const w of want) if (have.has(w)) n++; const score = n / want.size; if (score > best.score) best = { beats, score }; }
    if (b.type !== 'line') break;
  }
  return best.score >= 0.6 ? best.beats : 0;
}
