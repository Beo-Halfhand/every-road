// The gate in front of what anyone can store without a key (0.0.33, outside review M3). On a preview with the agent
// seat open, a new held run (POST /agent/v1/runs) and a legacy MCP session (initialize) each store a record for up to
// seven days. The gate counts both per UTC day: per address (an IPv4 address, or an IPv6 /64, kept only as a hash) and
// in all, and says no past either cap, so a script cannot fill the author's Durable Object storage or quota. The
// person's own seat needs one new run per run they hand over, far under the per-address cap.
// The counts live in one object per day (worker/agents.js, "gate:<day>"), which lets itself go a day after.

export const GATE_LIMITS = { run: { perWho: 30, all: 600 }, mcp: { perWho: 30, all: 600 } };
const DAY_MS = 24 * 3600 * 1000;

export const gateDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

// Who is asking, as a short hash: IPv4 whole, IPv6 by its /64 (one home or phone gets a whole /64).
export async function gateWho(ip) {
  let key = String(ip || '').trim().toLowerCase();
  if (!key) return 'unknown';
  if (key.includes(':')) {
    const [head, tail = ''] = key.split('::');
    const h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
    const full = key.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
    key = full.slice(0, 4).map((x) => (x || '0').replace(/^0+(?=.)/, '')).join(':') + '::/64';
  }
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`every-road-gate:${key}`));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// store: get / put / setAlarm (a Durable Object's storage, or memoryGateStore below).
export function createGate(store, { limits = GATE_LIMITS, now = () => Date.now() } = {}) {
  return {
    async take(kind, who) {
      const lim = limits[kind];
      if (!lim) return { ok: false, why: `no gate for "${kind}"` };
      const allKey = `all:${kind}`, whoKey = `who:${kind}:${who}`;
      const all = (await store.get(allKey)) || 0, mine = (await store.get(whoKey)) || 0;
      if (all >= lim.all) return { ok: false, why: 'this preview has had too many new agent sessions today; try again tomorrow' };
      if (mine >= lim.perWho) return { ok: false, why: 'too many new agent sessions from this address today; try again tomorrow' };
      if (!all) await store.setAlarm(now() + DAY_MS + 3600 * 1000);
      await store.put(allKey, all + 1); await store.put(whoKey, mine + 1);
      return { ok: true };
    },
  };
}

export function memoryGateStore() {
  const m = new Map(); let alarm = null;
  return { async get(k) { return m.get(k); }, async put(k, v) { m.set(k, v); }, async setAlarm(t) { alarm = t; }, alarmAt: () => alarm, size: () => m.size };
}
