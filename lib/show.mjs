// every-road show <screen ID>: one screen, as the author and their agent talk about it. "2·1·4" is chapter 2,
// scene 1, the 4th screen of that scene, exactly as the dev sandbox's bar shows it (engine/core/screens.js). A choice
// sits under the passage above it and shares its ID, so `show 1·2·5` prints the passage and the question under it.
//
//   every-road show 1·2·5        its words, its kind (passage, plain choice, timed choice, hold, tap, drag), its
//                                settings (picture, place line, sound, countdown, hold, the fallback) and what carries
//                                from it: each option's values, and which later chapter reads them
//   every-road show 1·2          every screen of a scene, one line each
//   every-road show 1·2·5 --json the same as JSON
// Found on the story's own road (chapter.json "road") first; a screen only another road reaches is found on a random
// road, and the output says so.
import { createGame } from '../engine/core/engine.js';
import { roadChoice } from '../engine/core/route.js';
import { buildMap, parseId, chapterNo } from '../engine/core/screens.js';

const fmtEffect = (x) => ('set' in x ? `${x.set} = ${JSON.stringify(x.to)}` : `${x.add} ${x.by >= 0 ? '+' : '−'}${Math.abs(x.by)}`);
const paras = (t) => String(t || '').replace(/\^[a-z_]+ /g, '').split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean)
  .map((p) => p.replace(/^@([\p{L}][\p{L}\p{N} .'’-]{0,38}?): (.*)$/u, '$1: “$2”').replace(/^◆\s*/, '◆ '));

// Stand a game on a choice screen: the run cut at the screen, advanced to the choice with that point.
function atChoice({ contents, config }, run, n, ch, point) {
  const g = createGame({ contents, config, run: { ...run, events: run.events.slice(0, n) }, enforcePace: false });
  for (let guard = 0; guard < 4000; guard++) {
    const o = g.observe();
    if (o.type === 'choice' && g.chapter() === ch && o.point === point) return g;
    if (o.type === 'choice' || o.type === 'end' || !g.actions().length) return null;
    g.act({ type: 'advance' });
  }
  return null;
}

export function showScreen({ contents, config }, idText, { tries = 80 } = {}) {
  const want = parseId(idText);
  if (!want) throw new Error(`"${idText}" is not a screen ID: chapter·scene·screen, e.g. 2·1·4 (dots or spaces work too), or chapter·scene for a whole scene`);
  const [cn, sn, k] = want;
  const c = contents.chapters[cn - 1]; if (!c) throw new Error(`there is no Chapter ${cn} (the story has ${contents.chapters.length})`);
  if (sn !== undefined && !c.meta.scenes[sn - 1]) throw new Error(`Chapter ${cn} has no scene ${sn} (it has ${c.meta.scenes.length})`);
  const map = buildMap({ contents, config, createGame, roadChoice, tries });
  const scene = sn ? c.meta.scenes[sn - 1] : null;
  // Where a value is read later: chapter.json "reads" ([{ value, from, scenes, changes }], or plain names).
  const reads = (v, fromCh) => {
    const at = contents.chapters.findIndex((y) => y.id === fromCh);
    return contents.chapters.flatMap((x, i) => (i <= at ? [] : (x.meta.reads || []).map((r) => (typeof r === 'string' ? { value: r } : r)).filter((r) => r.value === v).map((r) => {
      const n = chapterNo(contents, x.id); const sc = (r.scenes || []).map((s2) => `${n}·${x.meta.scenes.findIndex((y) => y.id === s2) + 1}`);
      return `Chapter ${n} (${x.meta.title})${sc.length ? `, scenes ${sc.join(', ')}` : ''}${r.changes ? `: ${r.changes}` : ''}`;
    })));
  };

  // A whole scene, or a whole chapter: one line a screen.
  if (k === undefined) {
    const list = map.road.screens.filter((x) => x.ch === c.id && (!scene || x.scene === scene.id));
    const off = map.off.filter((x) => x.ch === c.id && (!scene || x.scene === scene.id));
    return { kind: 'list', chapter: cn, scene: sn || null, title: scene ? scene.title : c.meta.title, screens: [...list, ...off.map((x) => ({ ...x, road: 'another road' }))].map((x) => ({ id: x.id, type: x.type, kind: x.kind || (x.type === 'line' ? 'passage' : x.type), point: x.point, words: x.type === 'line' ? paras(x.text).join(' ').split(/\s+/).length : 0, first: x.type === 'choice' ? x.ask : paras(x.text).join(' ').slice(0, 72), road: x.road || 'own road' })) };
  }
  const id = `${cn}·${sn}·${k}`;
  let found = map.road.screens.filter((x) => x.id === id && x.ch === c.id), road = "the story's own road", run = map.road.run;
  if (!found.length) { const o = map.off.find((x) => x.id === id && x.ch === c.id); if (o) { found = [o]; road = 'another road (the story\'s own road never reaches it)'; run = o.run; } }
  if (!found.length) {
    const ids = map.road.screens.filter((x) => x.ch === c.id && x.scene === scene.id).map((x) => x.id);
    throw new Error(`no screen ${id} on the story's own road (scene ${cn}·${sn} has ${[...new Set(ids)].join(', ') || 'no screens on it'}); a screen only another road reaches is found when it needs input`);
  }
  const out = { kind: 'screen', id, chapter: { n: cn, id: c.id, title: c.meta.title }, scene: { n: sn, id: scene.id, title: scene.title }, road, passage: null, choice: null };
  const line = found.find((x) => x.type === 'line'), ch = found.find((x) => x.type === 'choice');
  if (line) {
    const t = line.tags || {};
    out.passage = {
      paragraphs: paras(line.text),
      settings: Object.fromEntries(Object.entries({ picture: t.bg, place: t.ctx, portrait: t.portrait, sound: (t.fx || []).join(', '), sfx: (t.sfx || []).join(', '), mood: t.mood, bed: t.bed, cue: t.cue, hit: t.hit, speaker: t.speaker, payoff: t.payoff }).filter(([, v]) => v !== undefined && v !== '' && v !== false)),
      spots: line.spots || [],
    };
  }
  if (ch) {
    const g = atChoice({ contents, config }, run, ch.n, ch.ch, ch.point);
    const pt = (c.meta.points || []).find((p) => p.id === ch.point) || {};
    const all = g ? g.listChoices() : [];
    const options = all.map((o) => {
      const g2 = atChoice({ contents, config }, run, ch.n, ch.ch, ch.point);
      let effects = [];
      try {
        const obs = g2.observe();
        // what the option itself sets, whatever small game runs the point (a game's own number, a die's or a count, is the run's)
        const res = g2.act(o.hidden && obs.timed > 0 ? { type: 'wait' } : { type: 'choose', id: o.id }, { by: o.hidden && obs.timed > 0 ? 'timer' : 'script' });
        effects = res ? res.events.flatMap((e) => e.effects || []) : [];
      } catch (e) { effects = []; }
      return { id: o.id, text: o.text, hidden: !!o.hidden, road: pt.road === o.id, sets: effects.map(fmtEffect), values: effects.map((e) => e.set || e.add) };
    });
    // What carries: every value any option sets (an option that sets nothing leaves it as it was, which is a carry too)
    const vals = [...new Set(options.flatMap((o) => o.values))];
    const carries = vals.flatMap((v) => reads(v, c.id).map((w) => `${v} → ${w}`));
    const o = g ? g.observe() : {};
    out.choice = {
      point: ch.point, title: pt.title || '', ask: ch.ask, kind: ch.kind,
      settings: Object.fromEntries(Object.entries({ countdown: o.timed ? `${o.timed} s after the reading time` : '', hold: o.hold ? `${o.hold} s, the first option` : '', game: o.game ? o.game.id : '', crew: pt.crew || '' }).filter(([, v]) => v)),
      options: options.map(({ values, ...o }) => o), carries,
    };
  }
  return out;
}

export function formatShow(r) {
  const L = [];
  if (r.kind === 'list') {
    L.push(`${r.scene ? `${r.chapter}·${r.scene}` : `Chapter ${r.chapter}`} · ${r.title}`);
    for (const x of r.screens) L.push(`  ${x.id.padEnd(8)} ${(x.kind || '').padEnd(14)} ${x.type === 'line' ? `${String(x.words).padStart(3)} words  ` : ''}${x.first}${x.road !== 'own road' ? `   (${x.road})` : ''}`);
    return L.join('\n');
  }
  L.push(`${r.id} · Chapter ${r.chapter.n}, ${r.chapter.title} · Scene ${r.scene.n}, ${r.scene.title}`);
  L.push(`kind: ${r.choice ? r.choice.kind : 'passage'}${r.choice && r.passage ? ' (under the passage below)' : ''} · found on ${r.road}`);
  if (r.passage) {
    const st = Object.entries(r.passage.settings);
    if (st.length) L.push(`settings: ${st.map(([k, v]) => `${k} ${v}`).join(' · ')}`);
    if (r.passage.spots.length) L.push(`touch (optional): ${r.passage.spots.join(', ')}`);
    L.push('', ...r.passage.paragraphs.map((p) => `  ${p}`));
  }
  if (r.choice) {
    const c = r.choice;
    L.push('', `question (${c.point}${c.title ? `, "${c.title}"` : ''}): ${c.ask}`);
    const st = Object.entries(c.settings); if (st.length) L.push(`  ${st.map(([k, v]) => `${k}: ${v}`).join(' · ')}`);
    for (const o of c.options) {
      L.push(`  ${o.hidden ? '(if time runs out)' : '•'} ${o.text} [${o.id}]${o.road ? '  ← the story\'s own road' : ''}`);
      L.push(`      ${o.sets.length ? `sets ${o.sets.join(', ')}` : 'sets nothing (leaves its value as it was)'}`);
    }
    if (c.carries.length) { L.push('', 'carries:'); for (const w of c.carries) L.push(`  ${w}`); }
    else L.push('', 'carries: nothing (no later chapter reads what this sets)');
  }
  return L.join('\n');
}
