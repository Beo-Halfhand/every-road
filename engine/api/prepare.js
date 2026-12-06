// A run, re-played and turned into what the API may serve: in the browser, the player's own local run. Throws if the run does not re-play exactly.
import { replayRun } from '../core/view.js';

export function prepare(run, cursor, { contents, config, recaps }) {
  const r = replayRun(run, contents, { cursor, config, recapData: recaps, strict: true });
  return { header: r.header, events: r.events, noticed: r.noticed, chapters: r.chapters, recaps: r.recaps, finished: r.finished };
}

// The picks the stats count: finished chapters only, so the counts cannot be watched live to learn what a choice does.
export function finishedPicks(record) {
  const done = new Set(record.chapters.filter((c) => c.finished).map((c) => c.id));
  return record.events.filter((e) => done.has(e.ch)).map((e) => ({ ch: e.ch, point: e.point, id: e.id }));
}
