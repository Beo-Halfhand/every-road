// Schema upgrades for a run's log. MIGRATIONS[n - 1] upgrades schema n to n + 1. A run is upgraded when it is
// loaded; the API always serves the newest shape. Today's saves of Chapter 1 from before the log existed are
// handled in legacy.js (migration zero).
import { SCHEMA } from './events.js';

export const MIGRATIONS = [
  // (run) => ({ ...run, schema: 2, ... })   the first real one goes here
];

export function migrate(run) {
  let r = JSON.parse(JSON.stringify(run));
  if (!Number.isInteger(r.schema)) throw new Error('not a run: no schema');
  if (r.schema > SCHEMA) throw new Error(`run schema ${r.schema} is newer than this game (${SCHEMA})`);
  while (r.schema < SCHEMA) {
    const up = MIGRATIONS[r.schema - 1];
    if (!up) throw new Error(`no migration from schema ${r.schema}`);
    r = up(r);
  }
  return r;
}
