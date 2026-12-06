// Shared helpers for tools: play a path through the one door and describe each stretch between picks.
export function playPath(game, pick) {
  const segs = []; let cur = { screens: [], ask: null, options: null, state: null, picked: null };
  for (let guard = 0; guard < 4000; guard++) {
    const o = game.observe();
    if (o.type === 'end') { cur.state = game.getState(); cur.end = true; segs.push(cur); break; }
    if (o.type === 'choice') {
      const all = game.listChoices();
      cur.ask = o.ask; cur.point = o.point; cur.timed = o.timed; cur.hold = o.hold; cur.options = all.map((c) => [c.id, c.text, c.hidden]); cur.state = game.getState();
      const id = pick({ ...o, choices: all }, segs.length); cur.picked = id;
      segs.push(cur); cur = { screens: [], ask: null, options: null, state: null, picked: null };
      game.act({ type: 'choose', id }, { by: 'script' }); continue;
    }
    const b = game.act({ type: 'advance' }).beat;
    if (b.type === 'line') cur.screens.push(b);
  }
  return segs;
}
// The words of a stretch with every marker removed: paragraph marks, portrait markers, the ◆ note mark.
// A spoken paragraph becomes "@Name: words" in both the old form (a speaker tag) and the new (an @Name: prefix).
export const words = (screens) => screens.map((b) => {
  let t = b.text.replace(/\^[a-z_]+ /g, '');
  if (b.tags && b.tags.speaker) t = `@${b.tags.speaker}: ${t}`;
  if (b.tags && b.tags.consequence) t = `◆ ${t}`;
  return t;
}).join(' ¶ ').split(/\s*¶\s*/).map((p) => p.replace(/^◆\s*/, '◆ ').replace(/\s+/g, ' ').trim()).filter(Boolean);
