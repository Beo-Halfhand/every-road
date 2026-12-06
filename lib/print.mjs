// every-road print: one whole run as plain text, for the author to read. Screens as paragraphs, each question with
// its options and the one taken. The road: the picks given (--picks a,b,c, used in order), else the author's own
// road from chapter.json, or random with --seed. --values adds each chapter's hidden values at its end (a tool's
// view: players and agents never see them).
import { createGame } from '../engine/core/engine.js';
import { roadChoice } from '../engine/core/route.js';
import { sceneLabel, mainOf } from '../engine/core/pov.js';
import { recap } from '../engine/core/system.js';

export function printRun({ contents, config, recaps = null }, { picks = [], seed = null, only = null, values = false, touch = false } = {}) {
  const g = createGame({ contents, config, enforcePace: false });
  let s = seed === null ? 0 : Number(seed) >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const out = []; let k = 0, lastCrumb = '', chNow = '', words = 0;
  const show = (ch) => !only || only === ch;
  const para = (t) => t.replace(/\^[a-z_]+ /g, '').split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean).map((p) => p.replace(/^@([\p{L}][\p{L}\p{N} .'’-]{0,38}?): (.*)$/u, '$1: “$2”').replace(/^◆\s*/, '  ◆ '));
  const main = mainOf(config);
  const header = () => { const ch = g.chapter(); if (ch === chNow) return; chNow = ch; lastCrumb = ''; const n = contents.chapters.findIndex((c) => c.id === ch) + 1; if (show(ch)) out.push('', `══ Chapter ${n}: ${g.meta().title || ''} ══`); };
  const line = (b) => {
    header(); const ch = g.chapter(); if (b.type !== 'line' || !show(ch)) return;
    const n = contents.chapters.findIndex((c) => c.id === ch) + 1;
    const crumb = sceneLabel(n, g.meta(), b.scene, main);
    if (crumb !== lastCrumb) { out.push('', `── ${crumb}${b.tags && b.tags.ctx ? ` · ${b.tags.ctx}` : ''} ──`); lastCrumb = crumb; }
    const ps = para(b.text); words += ps.join(' ').split(/\s+/).length;
    out.push('', ...ps.map((p, i) => (i ? `  ${p}` : p)));
  };
  for (let guard = 0; guard < 20000; guard++) {
    header();
    const o = g.observe(); const ch = g.chapter(); const n = contents.chapters.findIndex((c) => c.id === ch) + 1;
    if (o.type === 'end') {
      if (show(ch)) {
        const rc = recaps && recaps[ch] ? recap(g.state().vars, recaps[ch]) : [];
        if (rc.length) { out.push('', `── The end card: ${(g.meta().end && g.meta().end.title) || ''} ──`); for (const [label, text] of rc) out.push(`  ${label}: ${text}`); }
        out.push('', `[end of Chapter ${n} · about ${words} words on this road]`); if (values) out.push(`[values: ${JSON.stringify(Object.fromEntries(Object.entries(g.getState()).filter(([key]) => !['choices', 'atChoice', 'ended'].includes(key))))}]`); }
      words = 0;
      if (!g.actions().length) break;
      line(g.act({ type: 'advance' }).beat); continue;   // advancing past an end card shows the next chapter's first screen
    }
    if (o.type === 'choice') {
      const all = g.listChoices(); const want = picks[k];
      const c = (want && all.find((x) => x.id === want)) || (seed !== null ? all[Math.floor(rnd() * all.length)] : roadChoice(g.meta(), o, all));
      if (want && all.some((x) => x.id === want)) k++;
      if (show(ch)) { out.push('', `  ? ${o.ask}${o.hold ? `  (hold ${o.hold} s)` : ''}${o.timed ? `  (countdown ${o.timed} s)` : ''}`); for (const x of all) out.push(`      ${x.id === c.id ? '▶' : ' '} ${x.text}${x.hidden ? '  (if the countdown runs out)' : ''}`); }
      g.act({ type: 'choose', id: c.id }, { by: 'script' }); continue;
    }
    if (touch) for (const a of g.actions().filter((x) => x.type === 'touch')) { const sp = g.spot(a.id); g.act(a, { by: 'script' }); if (show(ch) && sp) out.push('', `  (touched: ${sp.label || sp.id}) ${sp.line || ''}`); }
    line(g.act({ type: 'advance' }).beat);
  }
  return out.join('\n').trim();
}
