// Which chapters a run may see on its choice map: the first, every one the run has reached, and
// the one after a finished chapter. Any other is locked: its tab and page say "Unlocks after Chapter N", with no path
// and no choices. all: the built chapters in order ({ id }); reached: the run's chapters ({ id, finished }).
export function openChapters(all, reached) {
  const by = new Map((reached || []).map((c) => [c.id, c]));
  return new Set(all.filter((c, i) => i === 0 || by.has(c.id) || !!(by.get(all[i - 1].id) || {}).finished).map((c) => c.id));
}
