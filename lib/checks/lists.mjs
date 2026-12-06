// Art and sound lists: every picture a screen names is in the art list and on disk; every scene opens on a screen that
// names its own picture; every sound kind and short sound a story names exists; every recorded bed is on disk with a
// row in public/sound/sources.json saying where it came from, its licence and when that was checked. The same for a
// cue (a short recording played once). A stir (a sound heard now and then under a scene) names a cue or one of the
// engine's own sounds, comes round no more often than every 4 seconds, and is quiet (a gain of 0.6 at most).
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { SFX, BUILT_IN_KINDS } from '../../engine/ui/audio.js';
import { SKY_NAMES } from '../../engine/core/sky.js';
import { result } from './result.mjs';

const EFFECTS = ['shake', 'tremor', 'flicker'];
const OK_LICENCES = /^(CC0|public domain|own|original)/i;

export function checkLists({ root, contents, config, system, walked }) {
  const problems = [], warnings = [], notes = [];
  const manifestPath = join(root, config.content.art);
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { items: {} };
  const items = manifest.items || {};
  const artDir = dirname(manifestPath);
  for (const [k, it] of Object.entries(items)) if (!it || !it.src || !existsSync(join(artDir, it.src))) problems.push(`art list: "${k}" points at ${it && it.src ? it.src : 'nothing'}, which is not in ${config.content.art.replace(/\/[^/]+$/, '/')}`);
  const portraits = (system.portraits && system.portraits.people) || {};
  const bgs = new Set(), people = new Set(), kinds = new Set(), sounds = new Set(), moods = new Set(), bedKinds = new Set(), skies = new Set();
  for (const r of walked.runs) for (const [ch, C] of Object.entries(r.chapters)) {
    for (const t of C.tags) {
      for (const k of ['bg', 'cue', 'hit']) if (typeof t[k] === 'string') bgs.add(`${ch}|${t[k]}`);
      if (typeof t.portrait === 'string' && t.portrait !== 'none') people.add(t.portrait);
      for (const fx of t.fx || []) kinds.add(fx);
      for (const s of t.sfx || []) sounds.add(s);
      if (typeof t.mood === 'string' && t.mood !== 'off') moods.add(t.mood);
      if (typeof t.bed === 'string' && t.bed !== 'back') bedKinds.add(t.bed);
      if (typeof t.sky === 'string') skies.add(t.sky);
    }
    for (const marks of C.who || []) for (const w of marks) people.add(w);   // a paragraph that opens with ^key
    for (const sc of C.scenes) if (!sc.hasBg) problems.push(`${ch}: scene "${sc.scene}" opens on a screen that names no picture ("${sc.text}…"): give its first screen a bg: tag`);
  }
  for (const c of contents.chapters) for (const sp of c.spots || []) bgs.add(`${c.id}|${sp.bg}`);
  for (const x of bgs) { const [ch, k] = x.split('|'); if (!items[`bg.${k}`]) problems.push(`${ch}: picture "${k}" is named but is not in the art list (bg.${k})`); }
  for (const who of people) {
    const rules = portraits[who];
    const keys = rules ? rules.map((r) => r.art).filter(Boolean) : [`portrait.${who}`];
    for (const k of keys) if (!items[k]) problems.push(`portrait "${who}": "${k}" is not in the art list`);
  }
  const sounds2 = system.sounds || { beds: {}, kinds: {} };
  for (const fx of kinds) {
    if (BUILT_IN_KINDS.includes(fx) || EFFECTS.includes(fx) || /^particles-(off|low|mid|high|gold)$/.test(fx)) continue;
    if (sounds2.kinds && fx in sounds2.kinds) continue;
    problems.push(`fx:${fx} is not a sound kind (${[...BUILT_IN_KINDS, ...Object.keys(sounds2.kinds || {})].join(', ')}), an effect (${EFFECTS.join(', ')}) or particles-<off|low|mid|high|gold>`);
  }
  const cues = Object.entries(sounds2.cues || {});
  const cueNames = cues.map(([n]) => n);
  for (const s of sounds) if (!SFX.includes(s) && !cueNames.includes(s)) problems.push(`sfx:${s} is not one of the engine's sounds (${SFX.join(', ')})${cueNames.length ? ` or the story's cues (${cueNames.join(', ')})` : ''}`);
  const beds = Object.entries(sounds2.beds || {});
  if (beds.length || cues.length) {
    const srcFile = join(root, 'public/sound/sources.json');
    const sources = existsSync(srcFile) ? (JSON.parse(readFileSync(srcFile, 'utf8')).sounds || []) : [];
    for (const [name, b, what] of [...beds.map((x) => [...x, 'sound bed']), ...cues.map((x) => [...x, 'sound cue'])]) {
      const file = b && b.file;
      if (!file || !(existsSync(join(root, 'public/sound', `${file}.m4a`)) || existsSync(join(root, 'public/sound', `${file}.mp3`)))) problems.push(`${what} "${name}": public/sound/${file}.m4a (or .mp3) is missing`);
      const row = sources.find((x) => x.file === file);
      if (!row) problems.push(`${what} "${name}": no row for "${file}" in public/sound/sources.json (where it came from, its licence, the date checked)`);
      else {
        if (!row.licence || !row.checked) problems.push(`${what} "${name}": its row needs "licence" and "checked"`);
        else if (!OK_LICENCES.test(row.licence)) warnings.push(`${what} "${name}": licence "${row.licence}" is not public domain or your own: check what it asks for`);
      }
      if (what === 'sound cue' && b && b.gain !== undefined && !(b.gain > 0 && b.gain <= 1)) problems.push(`sound cue "${name}": "gain" is from 0 to 1`);
    }
    // Stirs: under a sound kind, a cue (or one of the engine's own sounds) now and then. Rare and quiet.
    let stirCount = 0;
    for (const [kind, list] of Object.entries(sounds2.stirs || {})) {
      if (!BUILT_IN_KINDS.includes(kind) && !(sounds2.kinds && kind in sounds2.kinds)) problems.push(`sounds.json: stirs for "${kind}", which is not a sound kind (${Object.keys(sounds2.kinds || {}).join(', ')})`);
      if (!Array.isArray(list)) { problems.push(`sounds.json: stirs for "${kind}" is a list: [{ "cue", "every": [from, to], "gain" }]`); continue; }
      for (const st of list) {
        stirCount++;
        if (!st || (!cueNames.includes(st.cue) && !SFX.includes(st.cue))) { problems.push(`sounds.json: a stir under "${kind}" plays "${st && st.cue}", which is not a cue (${cueNames.join(', ') || 'none listed'}) or one of the engine's sounds`); continue; }
        const ev = st.every;
        if (!Array.isArray(ev) || ev.length !== 2 || !(ev[0] >= 4) || !(ev[1] >= ev[0])) problems.push(`sounds.json: the stir "${st.cue}" under "${kind}": "every" is [from, to] in seconds, 4 or more apart (it is heard now and then, not all the time)`);
        if (st.gain !== undefined && !(st.gain > 0 && st.gain <= 0.6)) problems.push(`sounds.json: the stir "${st.cue}" under "${kind}": "gain" is above 0 and 0.6 at most (a stir is quiet)`);
        if (st.first !== undefined && !(st.first >= 1)) problems.push(`sounds.json: the stir "${st.cue}" under "${kind}": "first" is how many seconds in the first one comes (1 or more)`);
      }
    }
    if (cues.length || stirCount) notes.push(`${cues.length} recorded cue${cues.length === 1 ? '' : 's'} and ${stirCount} stir${stirCount === 1 ? '' : 's'}, all listed with their sources`);
    for (const kind of Object.values(sounds2.kinds || {})) for (const n of kind) if (!(sounds2.beds || {})[n]) problems.push(`sounds.json: a kind plays bed "${n}", which is not in "beds"`);
  }
  // Mood layers (rule A7) and bed changes (rule A8): every mood a screen names is in sounds.json "moods", every layer
  // it names is a bed, every level is from 0 to 1, a fade is 2 to 4 seconds; every bed: names a sound kind.
  const moodCfg = sounds2.moods || {};
  for (const m of moods) if (!moodCfg[m]) problems.push(`mood:${m} is not in sounds.json "moods" (${Object.keys(moodCfg).join(', ') || 'none listed'}); mood:off ends a mood`);
  for (const [m, v] of Object.entries(moodCfg)) {
    const lv = (v && v.levels) || v || {};
    for (const [name, x] of Object.entries(lv)) {
      if (name === 'fade') continue;
      if (!(sounds2.beds || {})[name]) problems.push(`sounds.json: mood "${m}" sets "${name}", which is not a bed`);
      if (typeof x !== 'number' || x < 0 || x > 1) problems.push(`sounds.json: mood "${m}" sets "${name}" to ${JSON.stringify(x)}: a level is a number from 0 to 1`);
    }
    if (v && v.fade !== undefined && !(v.fade >= 2 && v.fade <= 4)) problems.push(`sounds.json: mood "${m}" fades over ${v.fade} s: a mood fades over 2 to 4 seconds, so nothing jumps`);
  }
  if (sounds2.moodFade !== undefined && !(sounds2.moodFade >= 2 && sounds2.moodFade <= 4)) problems.push(`sounds.json: moodFade ${sounds2.moodFade}: 2 to 4 seconds`);
  for (const k of bedKinds) if (!BUILT_IN_KINDS.includes(k) && !(sounds2.kinds && k in sounds2.kinds)) problems.push(`bed:${k} is not a sound kind (${[...BUILT_IN_KINDS, ...Object.keys(sounds2.kinds || {})].join(', ')}); bed:back returns to the scene's own`);
  // Weather and light (rule A9): every sky: a screen names is one of the engine's states.
  for (const k of skies) if (!SKY_NAMES.includes(k)) problems.push(`sky:${k} is not one of the engine's skies (${SKY_NAMES.join(', ')})`);
  if (skies.size) notes.push(`${skies.size} sk${skies.size === 1 ? 'y' : 'ies'} used (${[...skies].join(', ')}), all known`);
  if (moods.size || bedKinds.size) notes.push(`${moods.size} mood(s) and ${bedKinds.size} bed change(s) used, all listed`);
  notes.push(`${bgs.size} picture uses, ${Object.keys(items).length} pictures listed, ${beds.length} recorded beds`);
  return result('lists', { problems: [...new Set(problems)], warnings: [...new Set(warnings)], notes });
}
