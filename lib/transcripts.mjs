// Transcripts: proof that a change to a chapter changed only what it was meant to. For each chapter, a set of seeded
// paths is recorded screen by screen (text, tags, questions, options, the hidden values at each choice) and kept as a
// fingerprint per path in fixtures/<chapter>-transcripts.json. The check plays every recorded path again and fails
// on any path that comes out different. After a deliberate change: every-road record --because "why".
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createGame } from '../engine/core/engine.js';
import { MINIGAMES } from '../engine/minigames/index.js';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const upTo = (contents, id) => ({ chapters: contents.chapters.slice(0, contents.chapters.findIndex((c) => c.id === id) + 1) });

// A chapter's transcript along one path of picks. Later chapters are played after the chapters before them, so a
// fixture also pins what is carried in. Returns { text, first } where first is the first screen (for a diff note).
// touch: also touch every spot the moment it is offered, and record what it says, so a line that only shows after
// a touch is pinned too.
export function transcript(contents, config, chapterId, ids, { touch = false } = {}) {
  const g = createGame({ contents: upTo(contents, chapterId), config, enforcePace: false });
  const out = []; let k = 0;
  for (let guard = 0; guard < 20000; guard++) {
    const acts = g.actions(); const here = g.chapter() === chapterId;
    if (!acts.length) { if (here) out.push(['E', g.getState()]); break; }
    const o = g.observe();
    if (o.type === 'choice') {
      const all = g.listChoices(); const id = ids[k++];
      if (here) out.push(['C', o.point, o.ask, o.timed, o.hold, o.game ? o.game.id : '', all.map((c) => [c.id, c.text, c.hidden]), g.getState()]);
      if (!all.some((c) => c.id === id)) throw new Error(`${chapterId}: no "${id}" at "${o.point}"`);
      if (o.game && MINIGAMES[o.game.id] && MINIGAMES[o.game.id].fullscreen) g.act(g.actions()[0], { by: 'script' }); else g.act({ type: 'choose', id }, { by: 'script' });
      continue;
    }
    if (touch) for (const t of acts.filter((x) => x.type === 'touch')) { const sp = g.spot(t.id); g.act(t, { by: 'script' }); if (here) out.push(['T', t.id, sp ? sp.line : '']); }
    const b = g.act({ type: 'advance' }).beat;
    if (b.type === 'line' && g.chapter() === chapterId) out.push(['L', b.scene, b.text, b.tags, b.choiceNext]);
  }
  return out;
}
// Seeded random paths, generated against today's story (so every recorded path is legal).
export function paths(contents, config, chapterId, n, seed = 20261113) {
  const list = new Set();
  for (let i = 0; i < n * 4 && list.size < n; i++) {
    let s = (seed + i * 7919) >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const g = createGame({ contents: upTo(contents, chapterId), config, enforcePace: false }); const ids = [];
    for (let guard = 0; guard < 20000; guard++) {
      const acts = g.actions(); if (!acts.length) break;
      if (g.observe().type === 'choice') { const all = g.listChoices(); const id = all[Math.floor(rnd() * all.length)].id; ids.push(id); g.act({ type: 'choose', id }, { by: 'script' }); } else g.act({ type: 'advance' });
    }
    list.add(ids.join('.'));
  }
  return [...list];
}
const fixtureOf = (root, id) => join(root, 'fixtures', `${id}-transcripts.json`);
// A road's fingerprint: what it shows with nothing touched and, when any chapter so far has spots, what it shows
// with every spot touched as well.
const fp = (contents, config, ch, p) => {
  try {
    const ids = p ? p.split('.') : []; const plainRun = transcript(contents, config, ch, ids);
    const spots = upTo(contents, ch).chapters.some((c) => (c.spots || []).length);
    return sha(JSON.stringify(spots ? [plainRun, transcript(contents, config, ch, ids, { touch: true })] : plainRun)).slice(0, 16);
  } catch (e) { return `error: ${e.message}`; }
};

export function checkTranscripts(root, contents, config) {
  const out = [];
  for (const c of contents.chapters) {
    const f = fixtureOf(root, c.id);
    if (!existsSync(f)) { out.push({ ch: c.id, ok: false, missing: true, note: `no recorded transcripts yet: run every-road record --because "first record"` }); continue; }
    const fx = JSON.parse(readFileSync(f, 'utf8'));
    const bad = fx.perPath.filter(([p, h]) => fp(contents, config, c.id, p) !== h).map(([p]) => p);
    out.push({ ch: c.id, ok: bad.length === 0, total: fx.perPath.length, same: fx.perPath.length - bad.length, bad: bad.slice(0, 4) });
  }
  return out;
}

// Record (or re-record) every chapter. Writes why, how many recorded paths changed, and when, to fixtures/RECORDS.md.
export function recordTranscripts(root, contents, config, { because, n = 400 } = {}) {
  if (!because || !String(because).trim()) throw new Error('say why: every-road record --because "what changed and why"');
  mkdirSync(join(root, 'fixtures'), { recursive: true });
  const lines = [];
  for (const c of contents.chapters) {
    const f = fixtureOf(root, c.id);
    let changed = '-';
    if (existsSync(f)) { const old = JSON.parse(readFileSync(f, 'utf8')); const diff = old.perPath.filter(([p, h]) => fp(contents, config, c.id, p) !== h).length; changed = `${diff} of ${old.perPath.length}`; }
    const list = paths(contents, config, c.id, n);
    const per = list.map((p) => [p, fp(contents, config, c.id, p)]);
    writeFileSync(f, JSON.stringify({ what: `Transcripts of ${c.id}, screen by screen through the engine's door`, content: c.hash.slice(0, 16), paths: per.length, perPath: per }));
    lines.push(`| ${new Date().toLocaleDateString('en-CA')} | ${c.id} | ${per.length} | ${changed} | ${String(because).replace(/\|/g, '/').replace(/\n/g, ' ')} |`);
  }
  const log = join(root, 'fixtures', 'RECORDS.md');
  if (!existsSync(log)) writeFileSync(log, '# Transcript records\n\nEvery time the transcripts were re-recorded, and why. "Changed" counts the old recorded paths that came out different.\n\n| Date | Chapter | Paths | Changed | Why |\n|---|---|---|---|---|\n');
  appendFileSync(log, lines.join('\n') + '\n');
  return lines;
}
