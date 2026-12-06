// The read API, version 1. Read-only. In this version it answers in the browser, from the player's own run on
// the device (the choice map reads it); nothing leaves the device.
//
// The player's view only: for a run, the API returns choices and sentences. Hidden values (flags, counters,
// effects) are never served for an unfinished chapter. Once a chapter is finished, its hidden values open in that
// chapter's recap route, and nowhere else.
import { SCHEMA } from '../core/events.js';
import { openapi } from './openapi.js';

export const API = 'v1';
// What the API says about itself while the game is on the preview: which chapters can be played today (worked out
// from the chapters this build holds, so it never falls behind) and that the API may still change.
export const previewNote = (chapters) => `${chapters.length === 1 ? 'Chapter 1 is' : `Chapters 1 to ${chapters.length} are`} in this build. Within v1, changes only add.`;

// Every answer for a run is built here, from the prepared record. This function never reads record.recaps.
function viewEvent(e) {
  return { seq: e.seq, t: e.t, ch: e.ch, scene: e.scene, type: e.type, point: e.point, id: e.id, label: e.label, hidden: e.hidden, ask: e.ask, by: e.by, game: e.game, consequence: e.consequence.slice() };
}
function runHeader(rec, name) {
  return { run: rec.header.run, created: rec.header.created, name: name || '', seat: rec.header.seat, content: rec.header.content, chapters: rec.chapters.map((c) => ({ id: c.id, title: c.title, finished: c.finished })), picks: rec.events.length, finished: rec.finished };
}

export function createApi({ repo, data, graphs, origin = '' }) {
  const wrap = (body) => ({ api: API, schema: SCHEMA, ...body });
  const ok = (body) => ({ status: 200, body: wrap(body) });
  const err = (status, error) => ({ status, body: wrap({ error }) });
  const chapterMeta = (id) => data.chapters.find((c) => c.id === id);

  return async function handle({ method = 'GET', path, query = {} }) {
    if (method !== 'GET' && method !== 'HEAD') return err(405, 'read-only: GET only');
    const p = String(path).replace(/\/+$/, '');
    const m = (re) => p.match(re);
    let x;
    if (p === '/api/v1') {
      return ok({
        what: `${data.config.title || data.config.game}: read API, answered from this device.`,
        game: data.config.game, note: previewNote(data.chapters),
        rule: 'Player view only. Hidden values open per chapter, after it is finished, at /runs/{run}/chapters/{ch}/recap.',
        routes: ['/api/v1/content', '/api/v1/content/{ch}/graph', '/api/v1/runs', '/api/v1/runs/{run}', '/api/v1/runs/{run}/events?since={seq}', '/api/v1/runs/{run}/view', '/api/v1/runs/{run}/chapters/{ch}/recap', '/api/v1/stats/choices', '/api/v1/openapi.json'],
      });
    }
    if (p === '/api/v1/openapi.json') return { status: 200, body: openapi(origin, previewNote(data.chapters)) };
    if (p === '/api/v1/content') {
      return ok({ chapters: data.chapters.map((c) => ({ id: c.id, title: c.meta.title, content: c.hash, scenes: c.meta.scenes, points: c.meta.points.map((q) => ({ id: q.id, scene: q.scene, kind: q.kind, title: q.title })) })) });
    }
    if ((x = m(/^\/api\/v1\/content\/(ch\d+)\/graph$/))) {
      return graphs[x[1]] ? ok({ graph: graphs[x[1]] }) : err(404, 'no such chapter');
    }
    if (p === '/api/v1/runs') {
      const limit = Math.max(1, Math.min(50, Number(query.limit) || 20));
      const list = await repo.list({ limit, after: query.after || '' });
      return ok({ runs: list.runs, next: list.next || '' });
    }
    if (p === '/api/v1/stats/choices') {
      return ok(await repo.stats());
    }
    if ((x = m(/^\/api\/v1\/runs\/([A-Za-z0-9_]{1,48})(\/.*)?$/))) {
      const found = await repo.get(x[1]);
      if (!found) return err(404, 'no such run on this device');
      const { record: rec, name } = found;
      const rest = x[2] || '';
      if (rest === '') return ok({ run: runHeader(rec, name) });
      if (rest === '/events') {
        const since = Number.isInteger(Number(query.since)) ? Number(query.since) : 0;
        return ok({ run: rec.header.run, since, events: rec.events.filter((e) => e.seq > since).map(viewEvent) });
      }
      if (rest === '/view') {
        return ok({ run: rec.header.run, noticed: (rec.noticed || []).map((n) => ({ seq: n.seq, ch: n.ch, scene: n.scene, id: n.id, line: n.line })), chapters: runHeader(rec, name).chapters });
      }
      let y;
      if ((y = rest.match(/^\/chapters\/(ch\d+)\/recap$/))) {
        const ch = rec.chapters.find((c) => c.id === y[1]);
        if (!ch || !chapterMeta(y[1])) return err(404, 'this run has not played that chapter');
        if (!ch.finished || !rec.recaps[y[1]]) return err(409, 'chapter not finished: its hidden values stay hidden until it is');
        return ok({ run: rec.header.run, recap: rec.recaps[y[1]] });
      }
      return err(404, 'no such route');
    }
    return err(404, 'no such route');
  };
}
