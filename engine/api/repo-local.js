// The read API's storage interface over the player's own browser: the run in progress and the last finished run.
// "local" means the newest of the two. Nothing here leaves the device.
import { prepare } from './prepare.js';
import { countPicks } from './repo-memory.js';
import { finishedPicks } from './prepare.js';
import { runFromPicks } from '../core/legacy.js';
import { keysFor, slotInfo } from '../ports/store.js';

// slot: which save slot to read (1, 2, 3 or 'dev'); the one this device is playing if not given.
export function localRepo({ data, storage, idsHash = '', slot = null }) {
  const game = data.config.game;
  const KEYS = keysFor(game, slot === null || slot === undefined || slot === '' ? slotInfo(storage, game).active : slot);
  const deps = { contents: { chapters: data.chapters }, config: data.config, recaps: data.recaps };
  const cache = new Map();
  let fromLink = null;
  // ?run=ids#ch1:open.stay…  (the end card's link when storage is blocked)
  const mm = /^#?(ch\d+):([a-z_.]+)$/.exec(idsHash || '');
  if (mm) { try { fromLink = { run: runFromPicks(mm[2].split('.'), { contents: deps.contents, config: deps.config, newId: () => 'r_fromlink' }), cursor: null }; } catch (e) { fromLink = null; } }
  function all() {
    const out = [];
    if (fromLink) out.push(fromLink);
    const cur = storage.get(KEYS.run); if (cur && cur.run && Array.isArray(cur.run.events)) out.push({ run: cur.run, cursor: cur.cursor || null });
    const last = storage.get(KEYS.last); if (last && last.run && Array.isArray(last.run.events)) out.push({ run: last.run, cursor: null });
    return out;
  }
  function record(x) {
    const k = `${x.run.run}:${x.run.events.length}:${x.cursor ? x.cursor.beats : ''}`;
    if (!cache.has(k)) { try { cache.set(k, prepare(x.run, x.cursor, deps)); } catch (e) { cache.set(k, null); } }
    return cache.get(k);
  }
  return {
    async get(id) {
      const list = all(); const x = id === 'local' ? list[0] : list.find((r) => r.run.run === id);
      const rec = x ? record(x) : null;
      return rec ? { record: rec, name: 'This device' } : null;
    },
    async list() {
      return { runs: all().map(record).filter(Boolean).map((r) => ({ run: r.header.run, created: r.header.created, name: 'This device', chapters: r.chapters.map((c) => ({ id: c.id, finished: c.finished })) })), next: '' };
    },
    async stats() { return countPicks(all().map(record).filter(Boolean).map((r) => ({ picks: finishedPicks(r) }))); },
  };
}
