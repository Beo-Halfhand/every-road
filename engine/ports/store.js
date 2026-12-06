// Where the log is kept: the player's browser, one key for the run in progress and one for the last finished run.
// Every read and write is wrapped: storage can be blocked, full or cleared, and the game must still play.
// Keys start with the game's id (story.config.json "game"), so two games on one address never share a save.
export const browserStore = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};

// Three save slots: one player can keep a real run and an experiment. "dev" is the sandbox the dev unlock plays in
// (preview builds only): it never shares a key with a slot.
export const SLOTS = [1, 2, 3];
export const prefs = (game) => (name) => `${game}-${name}`;           // per-device settings: prefs(game)('muted')
export const slotsKey = (game) => `${game}-slots-v1`;                 // { active: 1, names: { 1: 'Run 1', … } }
export function keysFor(game, slot) {
  const base = `${game}-run-v1`, last = `${game}-last-run-v1`;
  if (slot === 1 || slot === '1' || slot === undefined || slot === null) return { run: base, last };
  if (slot === 'dev') return { run: `${game}-dev-sandbox-run-v1`, last: `${game}-dev-sandbox-last-v1` };
  if (SLOTS.includes(Number(slot))) return { run: `${base}-s${Number(slot)}`, last: `${last}-s${Number(slot)}` };
  throw new Error(`no such save slot: ${slot}`);
}
export const defaultName = (slot) => `Run ${slot}`;
export function slotInfo(store, game) {
  const s = store.get(slotsKey(game)) || {};
  const active = SLOTS.includes(Number(s.active)) ? Number(s.active) : 1;
  const names = {}; for (const n of SLOTS) { const v = s.names && typeof s.names[n] === 'string' ? s.names[n].trim().slice(0, 32) : ''; names[n] = v || defaultName(n); }
  return { active, names };
}
export function setSlotInfo(store, game, info) { return store.set(slotsKey(game), { active: info.active, names: info.names }); }
