// events -> state. Needs only the log, not the story, so the Worker and outside builders can compute it too.
import { EFFECTS, opOf } from './events.js';

export function emptyState() {
  return { vars: {}, items: [], chapters: {}, picks: [], seq: 0 };
}

export function applyEvent(st, ev) {
  if (ev.type === 'chapter.start') st.chapters[ev.ch] = { started: ev.seq, finished: 0 };
  if (ev.type === 'chapter.end' && st.chapters[ev.ch]) st.chapters[ev.ch].finished = ev.seq;
  if (ev.type === 'choice' || ev.type === 'interaction' || ev.type === 'minigame') st.picks.push({ ch: ev.ch, point: ev.point, id: ev.id, seq: ev.seq });
  for (const e of ev.effects || []) EFFECTS[opOf(e)].apply(st, e);
  st.seq = ev.seq;
  return st;
}

// fold(events) or fold(events, { until: seq }) for the state as it stood after a given event.
export function fold(events, { until = Infinity } = {}) {
  const st = emptyState();
  for (const ev of events) { if (ev.seq > until) break; applyEvent(st, ev); }
  return st;
}

export const finished = (st, ch) => !!(st.chapters[ch] && st.chapters[ch].finished);
