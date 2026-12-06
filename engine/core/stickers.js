// Sticker scenes (0.0.21): a screen's picture plus characters laid on it live, so any cast works on any scene and no
// picture is ever made for one reader. A screen says who stands where with one tag:
//
//   # stickers: friend1 at 24 86, friend2 at 52 88 big, friend3 at 78 86 flip drag
//   # stickers: none
//
// Each entry: who (a story value that holds a card's id, like friend1 after a pick, or a card's own id, like cow),
// "at", then x and y: where the character's feet are, in percent of the picture as the screen shows it (0 0 the top
// left). Then any of these words:
//   big, small     larger or smaller than the others
//   flip           facing the other way
//   drag           the reader may move it about (it moves nothing in the story; it is play)
//   sleep          asleep: little z's float up (a still z with motion reduced)
//   hop            hopping on the spot now and then (a hiccup, a fidget)
// A sticker set stays on until the next "stickers:" tag; "none" takes them all away. Every sticker can be tapped:
// it wiggles and makes its sound (the card's "sound"). Pure: no screen.
export const STICKER_WORDS = ['big', 'small', 'flip', 'drag', 'sleep', 'hop'];
const WHO = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,39}$/;

export function parseStickers(raw) {
  const text = String(raw === true ? '' : raw || '').trim();
  const list = [], problems = [];
  if (!text || text === 'none') return { list, problems };
  for (const part of text.split(',').map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\S+)\s+at\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)((?:\s+[a-z]+)*)$/.exec(part);
    if (!m) { problems.push(`"${part}": write it as "<who> at <x> <y>" (friend1 at 30 85), then any of ${STICKER_WORDS.join(', ')}`); continue; }
    const [, who, xs, ys, rest] = m; const words = rest.trim() ? rest.trim().split(/\s+/) : [];
    const x = Number(xs), y = Number(ys);
    if (!WHO.test(who)) problems.push(`"${part}": "${who}" is not a name (a story value or a card's id)`);
    if (x < 0 || x > 100 || y < 0 || y > 100) problems.push(`"${part}": x and y are percent of the picture, 0 to 100`);
    const bad = words.filter((w) => !STICKER_WORDS.includes(w)); if (bad.length) problems.push(`"${part}": ${bad.join(', ')} ${bad.length === 1 ? 'is' : 'are'} not a sticker word (${STICKER_WORDS.join(', ')})`);
    if (words.includes('big') && words.includes('small')) problems.push(`"${part}": big or small, not both`);
    const has = (w) => words.includes(w);
    list.push({ who, x, y, size: has('big') ? 'big' : has('small') ? 'small' : '', flip: has('flip'), drag: has('drag'), sleep: has('sleep'), hop: has('hop') });
  }
  return { list, problems };
}

// Every card a story can show as a sticker: the cards of every cast pick in every chapter (chapter.json "games"),
// by id. { id, name, art, sound }.
export function cardsOf(chapters) {
  const out = {};
  for (const c of chapters || []) for (const g of Object.values((c.meta && c.meta.games) || {})) for (const card of (g && Array.isArray(g.cards) ? g.cards : [])) if (card && card.id && !out[card.id]) out[card.id] = { id: card.id, name: card.name || card.id, art: card.art || '', sound: card.sound || '' };
  return out;
}
// Which card a sticker shows: a story value holding a card's id (after a pick), else the card of that id. Null if
// neither (a value not picked yet): that sticker is left off the screen.
export function cardFor(who, vars, cards) {
  if (vars && typeof vars[who] === 'string' && cards[vars[who]]) return cards[vars[who]];
  return cards[who] || null;
}
