// A storage interface held in memory, for tests: the shape every repo follows.
//   list({ limit, after }) -> { runs, next }      get(id) -> { record, name } | null      stats() -> { runs, points }
export function memoryRepo() {
  const rows = new Map();
  const summary = (r) => ({ run: r.id, created: r.record.header.created, name: r.name || '', chapters: r.record.chapters.map((c) => ({ id: c.id, finished: c.finished })) });
  return {
    async list({ limit = 20, after = '' } = {}) {
      const all = [...rows.values()].sort((a, b) => b.record.header.created - a.record.header.created || (a.id < b.id ? 1 : -1));
      const start = after ? all.findIndex((r) => r.id === after) + 1 : 0;
      const page = all.slice(start, start + limit);
      return { runs: page.map(summary), next: start + limit < all.length ? page[page.length - 1].id : '' };
    },
    async get(id) { const r = rows.get(id); return r ? { record: r.record, name: r.name } : null; },
    async stats() { return countPicks([...rows.values()]); },
    async put(row) { if (rows.has(row.id)) return false; rows.set(row.id, row); return true; },
  };
}

export function countPicks(rows) {
  const by = new Map();
  for (const r of rows) for (const pk of r.picks) {
    const k = `${pk.ch}|${pk.point}`; if (!by.has(k)) by.set(k, { ch: pk.ch, point: pk.point, options: {} });
    const o = by.get(k).options; o[pk.id] = (o[pk.id] || 0) + 1;
  }
  return { runs: rows.length, note: 'Finished chapters only.', points: [...by.values()] };
}
