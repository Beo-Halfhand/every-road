// Build a story: check the config, compile every chapter (Ink -> JSON), archive each compiled chapter by its hash,
// make the choice graphs, then put the game, the choice map and the What changed page into dist/.
// Everything is written inside the story's own folder (build/, dist/, content/archive/). The engine's files are read,
// never written.
import { carriedPatterns } from '../engine/core/carried.js';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadConfig } from './config.mjs';
import { buildGraph } from './graph.mjs';
import { narrationOf, manifestPath, clipPath } from '../engine/core/narr-key.js';

export const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const readJson = (f) => JSON.parse(readFileSync(f, 'utf8'));

// Licences (0.0.33, outside review M2). game.js and map.js carry the engine's own code (Apache-2.0) and inkjs (MIT),
// minified, so every build writes both licence texts and the NOTICE into licenses.txt, and each bundle's first line
// names it. Both licences ask that their text travel with the code; a build that cannot find inkjs's stops.
export const LICENCES_FILE = 'licenses.txt';
const LICENCE_BANNER = `/*! Every Road (Apache-2.0) and inkjs (MIT), minified. Licences: ${LICENCES_FILE} */`;
export function licencesText() {
  let dir = dirname(require.resolve('inkjs'));
  const nameAt = (d) => { try { return readJson(join(d, 'package.json')).name; } catch { return ''; } };
  while (nameAt(dir) !== 'inkjs') { const up = dirname(dir); if (up === dir) throw new Error('the build could not find the inkjs package to copy its licence'); dir = up; }
  const inkLicence = ['LICENSE.md', 'LICENSE', 'LICENSE.txt'].map((f) => join(dir, f)).find((f) => existsSync(f));
  if (!inkLicence) throw new Error(`the build found no licence file in ${dir}`);
  const rule = '\n' + '='.repeat(78) + '\n\n';
  return [
    `The game's code: Every Road ${readJson(join(ENGINE, 'package.json')).version} (Apache-2.0) and inkjs ${readJson(join(dir, 'package.json')).version} (MIT), bundled and minified in game.js (and map/map.js).\nThe story itself (its words, pictures and sound) belongs to its author and is not covered by these licences.`,
    `Every Road NOTICE\n\n${readFileSync(join(ENGINE, 'NOTICE'), 'utf8').trim()}`,
    `Every Road LICENSE\n\n${readFileSync(join(ENGINE, 'LICENSE'), 'utf8').trim()}`,
    `inkjs LICENSE\n\n${readFileSync(inkLicence, 'utf8').trim()}`,
  ].join(rule) + '\n';
}

export function compileInk(file) {
  const { Compiler } = require('inkjs/full');
  const src = readFileSync(file, 'utf8');
  const errors = [];
  const compiler = new Compiler(src, { errorHandler: (msg, type) => errors.push(`${type}: ${msg}`) });
  let story;
  try { story = compiler.Compile(); } catch (e) { errors.push(String(e.message || e)); }
  const hard = errors.filter((e) => !/^2:|WARNING/i.test(e));
  if (!story || hard.length) { const e = new Error(`Ink did not compile: ${file}\n  ${(hard.length ? hard : errors).join('\n  ')}`); e.inkErrors = errors; throw e; }
  return { json: story.ToJson(), warnings: errors };
}

// Every chapter in the config: compiled story, its hash, its chapter.json, its spots. New content is archived by hash
// so a run can always be re-checked against the story it was played on.
export function compileContent(root, cfg) {
  mkdirSync(join(root, 'build'), { recursive: true });
  mkdirSync(join(root, cfg.content.archive), { recursive: true });
  const warnings = [];
  const chapters = cfg.chapters.map((c) => {
    const meta = readJson(join(root, c.dir, 'chapter.json'));
    if (c.title && !meta.title) meta.title = c.title;
    const { json, warnings: w } = compileInk(join(root, c.dir, meta.story));
    for (const x of w) warnings.push(`${c.id}: ${x}`);
    const hash = sha(json);
    const arch = join(root, cfg.content.archive, `${c.id}-${hash.slice(0, 16)}.json`);
    if (!existsSync(arch)) writeFileSync(arch, json);
    const spots = existsSync(join(root, c.dir, 'spots.json')) ? readJson(join(root, c.dir, 'spots.json')).spots || [] : [];
    // The paragraphs whose words come from an earlier chapter's choice (engine/core/carried.js): marked on screen.
    // chapter.json "carriedMarks": false turns a chapter's marks off (0.0.32: a chapter told by someone with no interface
    // shows none; LESSONS.md 82).
    const carried = meta.carriedMarks === false ? [] : carriedPatterns(readFileSync(join(root, c.dir, meta.story), 'utf8'), (meta.reads || []).map((r) => (typeof r === 'string' ? r : r && r.value)).filter(Boolean));
    return { id: c.id, hash, json, meta, spots, release: c.release, ...(carried.length ? { carried } : {}) };
  });
  const system = {};
  const shared = join(root, cfg.content.shared);
  for (const f of readdirSync(shared).filter((x) => x.endsWith('.json'))) system[f.replace(/\.json$/, '')] = readJson(join(shared, f));
  return { chapters, system, warnings };
}

// The pictures a chapter names (its ink's bg:, cue: and hit: tags, and its spots), read from its own files, so a build
// can tell which pictures only a chapter that is not live yet shows (LESSONS.md: no data from a chapter that is not
// live in a public build).
export function pictureNames(root, ch) {
  const names = new Set(); const dir = join(root, ch.dir || `content/${ch.id}`);
  const walkDir = (d) => { if (!existsSync(d)) return; for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isDirectory()) walkDir(f); else if (/\.ink$/.test(e.name)) for (const m of readFileSync(f, 'utf8').matchAll(/#\s*(?:bg|cue|hit)\s*:\s*([A-Za-z0-9_-]+)/g)) names.add(m[1]); } };
  walkDir(dir);
  const spots = join(dir, 'spots.json'); if (existsSync(spots)) { try { for (const sp of (readJson(spots).spots || [])) if (sp.bg) names.add(sp.bg); } catch (e) { /* the lists check says */ } }
  return names;
}
// Only the chapters that are not live: what a public build must not carry. Pictures every live chapter or no chapter
// names (a title card, the link card's picture) stay.
export function notLive(root, cfg = loadConfig(root)) {
  const live = cfg.chapters.filter((c) => c.release === 'live'), rest = cfg.chapters.filter((c) => c.release !== 'live');
  const liveNames = new Set(live.flatMap((c) => [...pictureNames(root, c)]));
  const only = new Set(rest.flatMap((c) => [...pictureNames(root, c)]).filter((n) => !liveNames.has(n)));
  return { ids: rest.map((c) => c.id), pictures: only };
}

// The sound kinds (# fx:<kind>, # bed:<kind>) and moods (# mood:<name>) a chapter's ink names.
export function soundNames(root, ch) {
  const kinds = new Set(), moods = new Set(); const dir = join(root, ch.dir || `content/${ch.id}`);
  const walkDir = (d) => { if (!existsSync(d)) return; for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name); if (e.isDirectory()) walkDir(f); else if (/\.ink$/.test(e.name)) { const t = readFileSync(f, 'utf8'); for (const m of t.matchAll(/#\s*(?:fx|bed)\s*:\s*([A-Za-z0-9_-]+)/g)) kinds.add(m[1]); for (const m of t.matchAll(/#\s*mood\s*:\s*([A-Za-z0-9_-]+)/g)) moods.add(m[1]); } } };
  walkDir(dir); return { kinds, moods };
}
// The shared data (content/shared) as a public build carries it (0.0.33, from a sister game's leak reviews: its
// sounds.json shipped two unreleased chapters' scene maps and working notes): no working note ("_note…" keys, at any
// depth), nothing keyed to a chapter that is not live ("ch3:…", "_note_ch3"), no entry that says it belongs to one
// ("chapter": "ch3"), and no sound kind or mood only chapters that are not live use. Returns [system, what was left out].
export function publicSystem(system, root, cfg) {
  const live = cfg.chapters.filter((c) => c.release === 'live'), rest = cfg.chapters.filter((c) => c.release !== 'live');
  const restIds = new Set(rest.map((c) => c.id)); const dropped = [];
  const ofRest = (k) => { const m = /^_?(?:note_)?(ch\d+)[:_-]/i.exec(k) || /^_note_(ch\d+)$/i.exec(k); return !!(m && restIds.has(m[1].toLowerCase())); };
  const clean = (o, path) => {
    if (Array.isArray(o)) return o.filter((x) => { if (x && typeof x === 'object' && !Array.isArray(x) && typeof x.chapter === 'string' && restIds.has(x.chapter)) { dropped.push(`${path}[] (chapter ${x.chapter})`); return false; } return true; }).map((x, i) => clean(x, `${path}[${i}]`));
    if (!o || typeof o !== 'object') return o;
    const out = {};
    for (const [k, v] of Object.entries(o)) {
      if (/^_note/i.test(k) || ofRest(k)) { dropped.push(`${path}.${k}`); continue; }
      if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.chapter === 'string' && restIds.has(v.chapter)) { dropped.push(`${path}.${k} (chapter ${v.chapter})`); continue; }
      out[k] = clean(v, `${path}.${k}`);
    }
    return out;
  };
  // A whole file that belongs to a chapter not live goes too (outside review 2026-12-06, H1: recap-ch2.json, the end
  // card of a chapter not out yet, shipped whole): by its name (…-ch2, …_ch2) or by its own "chapter".
  const fileOfRest = (f, v) => { const m = /(?:^|[-_])(ch\d+)$/i.exec(f); return (m && restIds.has(m[1].toLowerCase())) || (v && typeof v === 'object' && !Array.isArray(v) && typeof v.chapter === 'string' && restIds.has(v.chapter)); };
  const sys = {}; for (const [f, v] of Object.entries(system)) { if (fileOfRest(f, v)) { dropped.push(`${f} (a chapter not live)`); continue; } sys[f] = clean(v, f); }
  // sound kinds and moods only chapters that are not live name
  const liveS = live.map((c) => soundNames(root, c)), restS = rest.map((c) => soundNames(root, c));
  const liveKinds = new Set(liveS.flatMap((x) => [...x.kinds])), liveMoods = new Set(liveS.flatMap((x) => [...x.moods]));
  // A kind or mood the live build reaches another way stays (outside review 2026-12-04, M3): the story's default sound,
  // and any name a live chapter's own data or the story's config says (a game's sound, a point's mood).
  if (cfg.sound && typeof cfg.sound.default === 'string') liveKinds.add(cfg.sound.default);
  { const said = JSON.stringify([cfg, live.map((c) => { const d = join(root, c.dir || `content/${c.id}`); return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => readFileSync(join(d, f), 'utf8')) : []; })]);
    const named = (k) => new RegExp(`["':\\s]${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'\\s,]`).test(said);
    for (const x of restS) { for (const k of x.kinds) if (named(k)) liveKinds.add(k); for (const k of x.moods) if (named(k)) liveMoods.add(k); } }
  const onlyKinds = new Set(restS.flatMap((x) => [...x.kinds]).filter((k) => !liveKinds.has(k))), onlyMoods = new Set(restS.flatMap((x) => [...x.moods]).filter((k) => !liveMoods.has(k)));
  const snd = sys.sounds;
  if (snd && typeof snd === 'object') {
    for (const part of ['kinds', 'stirs']) if (snd[part] && typeof snd[part] === 'object') for (const k of Object.keys(snd[part])) if (onlyKinds.has(k)) { delete snd[part][k]; dropped.push(`sounds.${part}.${k}`); }
    if (snd.moods && typeof snd.moods === 'object') for (const k of Object.keys(snd.moods)) if (onlyMoods.has(k)) { delete snd.moods[k]; dropped.push(`sounds.moods.${k}`); }
  }
  return [sys, dropped];
}

// publicBuild: only the chapters released "live" (a story with none live has no public build).
export function buildData(root, { quiet = false, publicBuild = false } = {}) {
  let cfg = loadConfig(root); const fullCfg = cfg;
  if (publicBuild) {
    const live = cfg.chapters.filter((c) => c.release === 'live');
    if (!live.length) throw new Error('no chapter is released "live", so there is no public build yet: every-road promote ch1');
    cfg = { ...cfg, chapters: live };
  }
  let { chapters, system, warnings } = compileContent(root, cfg);
  if (publicBuild) { const [sys, dropped] = publicSystem(system, root, fullCfg); system = sys; if (!quiet && dropped.length) console.log(`public build: left out of the shared data: ${dropped.join(', ')}`); }
  const graphs = {}, graphProblems = [];
  for (const c of chapters) {
    const cache = join(root, 'build', `graph-${c.id}-${c.hash.slice(0, 16)}.json`);
    if (existsSync(cache)) { graphs[c.id] = readJson(cache); continue; }
    const { graph, problems } = buildGraph({ chapters }, c.id, { config: cfg });
    graphProblems.push(...problems);
    if (!problems.length) writeFileSync(cache, JSON.stringify(graph));
    graphs[c.id] = graph;
  }
  const recaps = {};
  for (const c of chapters) if (c.meta.recap) recaps[c.id] = readJson(join(root, c.meta.recap));
  // Every compiled version of every chapter in this build, so an old save can be placed again. A public build carries
  // only its live chapters' versions.
  const ids = new Set(chapters.map((c) => c.id));
  const archive = readdirSync(join(root, cfg.content.archive)).filter((f) => f.endsWith('.json') && ids.has(f.split('-')[0])).sort();
  // What each picture shows, in a line, and each face's name (the art list's "alt" and "name"): what an agent in the
  // seat is told about the screen, since it cannot see it (engine/agents/door.js).
  const pictures = { bg: {}, faces: {} };
  const hidden = publicBuild ? notLive(root) : null;   // a picture only a chapter that is not live shows: not described
  const artFile = join(root, cfg.content.art);
  if (existsSync(artFile)) for (const [k, it] of Object.entries(readJson(artFile).items || {})) {
    if (k.startsWith('bg.') && typeof it.alt === 'string' && it.alt && !(hidden && hidden.pictures.has(k.slice(3)))) pictures.bg[k.slice(3)] = it.alt;
    if (k.startsWith('portrait.') && typeof it.name === 'string' && it.name) pictures.faces[k.slice(9)] = it.name;
  }
  // A face the story names by a key of its own (content/shared/portraits.json: "june_am" is June, tired): the name on its picture.
  if (existsSync(artFile)) { const items = readJson(artFile).items || {}; for (const [who, rules] of Object.entries((system.portraits && system.portraits.people) || {})) { const it = items[((Array.isArray(rules) ? rules[0] : null) || {}).art]; if (it && it.name && !pictures.faces[who]) pictures.faces[who] = it.name; } }
  const data = { config: cfg, chapters, system, recaps, graphs, archive, pictures };
  const sfx = publicBuild ? '-public' : '';
  writeFileSync(join(root, `build/bundle-data${sfx}.json`), JSON.stringify(data));
  const { graphs: gr, ...core } = data;
  // A public game is not told where the preview is (outside review 2026-12-06, M2: the preview serves every chapter).
  // sites and workers are for the build and deploy only; nothing in engine/ reads them.
  if (publicBuild) { const { sites, workers, ...pubCfg } = core.config; core.config = pubCfg; }
  writeFileSync(join(root, `build/data-core${sfx}.json`), JSON.stringify(core));
  writeFileSync(join(root, `build/data-graphs${sfx}.json`), JSON.stringify(gr));
  if (!quiet) for (const w of warnings) console.log(`ink ${w}`);
  return { data, graphProblems, warnings };
}

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function iconFor(color, accent) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='${color}'/><path d='M8 24 L16 8 L24 24' fill='none' stroke='${accent}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const distOf = (root, publicBuild = false) => join(root, publicBuild ? 'dist-public' : 'dist');
const playableLine = (n) => (n === 1 ? 'Chapter 1 playable' : `Chapters 1 to ${n} playable`);

// The theme as CSS custom properties, from story.config.json "theme" alone (the config check has vetted every value).
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
export function themeCss(theme) {
  const c = theme.colors, f = theme.fonts;
  const vars = { '--ink': c.ink, '--panel': c.panel, '--rule': c.rule, '--text': c.text, '--dim': c.dim, '--lamp': c.accent, '--lamp-deep': c.accentDeep, '--signal': c.signal,
    '--ink-rgb': rgb(c.ink), '--panel-rgb': rgb(c.panel), '--text-rgb': rgb(c.text), '--dim-rgb': rgb(c.dim), '--lamp-rgb': rgb(c.accent), '--signal-rgb': rgb(c.signal), '--surface': c.surface, '--surface-hi': c.surfaceHi, '--on-accent': c.onAccent, '--note': c.note, '--warn': c.warn, '--prose': f.prose, '--ui': f.ui };
  return `:root { ${Object.entries(vars).map(([k, v]) => `${k}: ${v};`).join(' ')} }`;
}

// The site: the engine's page templates, the story's own public/ files on top, the bundles, the filled-in words.
// Preview build (dist/): every chapter, the dev sandbox (unless features.dev is false), not indexed.
// Public build (dist-public/): only live chapters, the dev sandbox compiled out, indexable.
export async function buildSite(root, { publicBuild = false } = {}) {
  const { data } = buildData(root, { quiet: true, publicBuild });
  const cfg = data.config;
  const dist = distOf(root, publicBuild);
  rmSync(dist, { recursive: true, force: true });
  cpSync(join(ENGINE, 'site'), dist, { recursive: true });
  if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), dist, { recursive: true });
  // A story's own public/art-picks/ (pictures for the author to choose between) is for the preview only: a public
  // build never carries it.
  if (publicBuild) rmSync(join(dist, 'art-picks'), { recursive: true, force: true });
  mkdirSync(join(dist, 'content'), { recursive: true });
  for (const f of data.archive) cpSync(join(root, cfg.content.archive, f), join(dist, 'content', f));
  const devAllowed = !publicBuild && process.env.EVERY_ROAD_PUBLIC !== '1' && cfg.features.dev;
  const sfx = publicBuild ? '-public' : '';
  const artPath = join(root, cfg.content.art);
  // A public build carries nothing of a chapter that is not live (LESSONS.md, 2026-11-18: a public build had shipped
  // the next chapter's narration manifest, its words in full, and its pictures): the art list loses the pictures only
  // such a chapter names, and their files and narration are taken out of dist-public/.
  let publicArt = null;
  if (publicBuild && existsSync(artPath)) {
    const hide = notLive(root);
    const mf = readJson(artPath); const items = mf.items || {}; const kept = {};
    const pub = join(root, 'public'), artDir = dirname(artPath);
    for (const [k, it] of Object.entries(items)) {
      if (k.startsWith('bg.') && hide.pictures.has(k.slice(3))) { if (it && it.src && artDir.startsWith(pub)) rmSync(join(dist, relative(pub, join(artDir, it.src))), { force: true }); continue; }
      kept[k] = it;
    }
    publicArt = join(root, 'build', 'art-public.json'); writeFileSync(publicArt, JSON.stringify({ ...mf, items: kept }));
    const narrBase = join(dist, (narrationOf(cfg) || { base: 'sound/narration/' }).base);
    if (existsSync(narrBase)) for (const v of readdirSync(narrBase)) for (const id of hide.ids) { rmSync(join(narrBase, v, `${id}.json`), { force: true }); rmSync(join(narrBase, v, id), { recursive: true, force: true }); }
  }
  const virtual = {
    name: 'every-road-story',
    setup(b) {
      const files = { data: join(root, `build/data-core${sfx}.json`), graphs: join(root, `build/data-graphs${sfx}.json`), art: publicArt || artPath };
      b.onResolve({ filter: /^every-road:(data|graphs|art)$/ }, (a) => ({ path: files[a.path.slice('every-road:'.length)] }));
    },
  };
  // The kids edition (docs/KIDS.md): the agent seat's code is not in the bundle at all. Its one file is swapped for a
  // stand-in that seats no one, and an import of anything from engine/agents/ stops the build.
  const KIDS = cfg.edition === 'kids';
  const kidsOnly = {
    name: 'every-road-kids',
    setup(b) {
      b.onResolve({ filter: /seat-ui\.js$/ }, () => ({ path: join(ENGINE, 'engine/ui/seat-off.js') }));
      b.onResolve({ filter: /(^|\/)agents\// }, (a) => ({ errors: [{ text: `a kids build has no agent code: ${a.path} (from ${a.importer.replace(ENGINE + '/', '')})` }] }));
    },
  };
  const { default: esbuild } = await import('esbuild');
  const entries = [{ in: join(ENGINE, 'engine/ui/main.js'), out: join(dist, 'game.js') }];
  if (cfg.features.choiceMap) entries.push({ in: join(ENGINE, 'engine/map/main.js'), out: join(dist, 'map/map.js') });
  else rmSync(join(dist, 'map'), { recursive: true, force: true });
  for (const e of entries) {
    await esbuild.build({ entryPoints: [e.in], bundle: true, minify: true, banner: { js: LICENCE_BANNER }, format: 'iife', target: 'es2020', loader: { '.json': 'json' }, define: { __EVERY_ROAD_DEV__: String(devAllowed) }, plugins: KIDS ? [kidsOnly, virtual] : [virtual], outfile: e.out, logLevel: 'warning', absWorkingDir: ENGINE });
  }
  writeFileSync(join(dist, LICENCES_FILE), licencesText());
  // What changed: plain HTML from content/shared/changes.json. Only entries the author approved are written.
  const changesOn = cfg.features.changes && !!data.system.changes;
  if (changesOn) {
    const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
    const html = (data.system.changes.entries || []).filter((e) => e.approved === true).map((e) =>
      `    <article class="change" id="${esc(e.id)}">\n      <h2>${esc(e.title)}</h2>\n      <p class="when">${esc(day(e.date))}${e.credit ? `<span class="by">${esc(e.credit)}</span>` : ''}</p>\n${(e.body || []).map((p) => `      <p class="body">${esc(p)}</p>`).join('\n')}\n    </article>`).join('\n');
    const f = join(dist, 'changes/index.html'); writeFileSync(f, readFileSync(f, 'utf8').replace('<!--ENTRIES-->', html));
  } else rmSync(join(dist, 'changes'), { recursive: true, force: true });
  // The sound audition page (not linked from the game; preview builds only): every bed, the recording it plays and
  // any other candidates (a row in public/sound/sources.json with "bed": "<name>"), each with its source row.
  const sounds = data.system.sounds;
  const auditionOn = !publicBuild && !!(sounds && sounds.beds && Object.keys(sounds.beds).length);
  if (auditionOn) {
    const srcFile = join(root, 'public/sound/sources.json');
    const rows = existsSync(srcFile) ? (readJson(srcFile).sounds || []) : [];
    const extOf = (f) => (existsSync(join(root, 'public/sound', `${f}.m4a`)) ? '.m4a' : '.mp3');
    const beds = Object.entries(sounds.beds).map(([name, b]) => {
      const files = [b.file, ...rows.filter((r) => r.bed === name && r.file !== b.file).map((r) => r.file)];
      return { name, file: b.file, kinds: Object.entries(sounds.kinds || {}).filter(([, v]) => v.includes(name)).map(([k]) => k), files: files.map((f) => { const r = rows.find((x) => x.file === f) || {}; return { file: f, ext: extOf(f), title: r.title || '', by: r.by || '', licence: r.licence || '', checked: r.checked || '', source: r.source || '' }; }) };
    });
    const f = join(dist, 'audition/index.html');
    writeFileSync(f, readFileSync(f, 'utf8').replace('__BEDS_JSON__', JSON.stringify({ game: cfg.game, beds }).replace(/</g, '\\u003c')));
  } else rmSync(join(dist, 'audition'), { recursive: true, force: true });
  // Narration (0.0.20). A public build carries only the voice the game reads with; the sample voices stay on the
  // preview. The voice samples page (preview builds only, not linked from the game): the screens named in
  // narration.samples, in each sample voice, from the manifests `every-road narrate --samples` wrote.
  const narr = narrationOf(cfg);
  const narrDir = join(dist, narr ? narr.base : 'sound/narration/');
  if (narr && publicBuild && existsSync(narrDir)) for (const v of readdirSync(narrDir)) if (v !== narr.voice) rmSync(join(narrDir, v), { recursive: true, force: true });
  let voicesOn = false;
  if (narr && narr.samples && !publicBuild) {
    const chOf = (id) => (cfg.chapters[Number(String(id).split(/[·. ]/)[0]) - 1] || {}).id;
    const want = narr.samples.screens.map((x) => String(x).replace(/[. ]/g, '·'));
    const voices = [], lines = new Map();
    for (const id of narr.samples.voices) {
      const v = narr.voices[id]; const clips = [];
      for (const ch of [...new Set(want.map(chOf))].filter(Boolean)) {
        const mf = join(root, 'public', narr.base, manifestPath(id, ch)); if (!existsSync(mf)) continue;
        for (const [key, c] of Object.entries(readJson(mf).clips || {})) {
          if (!want.includes(c.screen)) continue;
          clips.push({ key, screen: c.screen, kind: c.kind || 'line', text: c.text, ms: c.ms, url: `../${narr.base}${clipPath(id, ch, key)}` });
          if (!lines.has(key)) lines.set(key, { key, screen: c.screen, kind: c.kind || 'line', text: c.text });
        }
      }
      const at = (c) => want.indexOf(c.screen); clips.sort((a, b) => at(a) - at(b));
      if (clips.length) voices.push({ id, label: v.label, engine: `Kokoro ${v.voice}${v.speed && v.speed !== 1 ? `, at ${Math.round(v.speed * 100)}% speed` : ''}`, ms: clips.reduce((a, c) => a + c.ms, 0), clips });
    }
    voicesOn = voices.length > 0;
    if (voicesOn) {
      const at = (c) => want.indexOf(c.screen);
      const how = 'the voice model Kokoro-82M, run on our own machine (no service, no fee). One clip for each paragraph, all levelled to the same loudness, so the voices can be compared fairly. Nothing was changed by hand.';
      const f = join(dist, 'voices/index.html');
      writeFileSync(f, readFileSync(f, 'utf8').replace('__VOICES_JSON__', JSON.stringify({ game: cfg.game, voices, lines: [...lines.values()].sort((a, b) => at(a) - at(b)), how }).replace(/</g, '\\u003c')));
    }
  }
  if (!voicesOn) rmSync(join(dist, 'voices'), { recursive: true, force: true });
  // Demo mode's own page (rule D1): where the pill goes by default (a story can point it at an address of its own). Served with the game,
  // from the engine's site/make/ (a story's own public/make/ wins), only when the story turns demo mode on and the
  // pill points at it.
  const makeOn = cfg.features.demo && cfg.demo.make === 'make/';
  if (!makeOn) rmSync(join(dist, 'make'), { recursive: true, force: true });
  // The together seat's door (preview builds with outside agents on): /agent/ says how an agent connects, /llms.txt
  // points there, and the title screen has an "Agents start here" line (2026-11-15: an agent that read the game from
  // a plain link never found the door).
  const seatOn = !publicBuild && !!(cfg.agents && cfg.agents.enabled && cfg.agents.outside);
  if (!seatOn) rmSync(join(dist, 'agent'), { recursive: true, force: true });
  else writeFileSync(join(dist, 'llms.txt'), [
    `# ${cfg.title}`, '',
    `> A story game${cfg.author ? ` by ${cfg.author}` : ''}. A person plays; an AI agent can sit in their run with them, live, in a window of its own on their screen.`, '',
    '## Agents start here', '',
    '- [How an agent connects](/agent/): the whole door, with a loop that works. Read it first.',
    '- Pair: `POST /agent/v1/pair {"code": "ABC-234", "agent": "your-name"}` with the code on the person\'s screen. Keep the `key`; send it as `x-agent-key`. Capitals in the name are fine. A pair that is refused (a name or webhook the door cannot take) says why and does not use the code up: send it again.',
    '- Stay in the game: `GET /agent/v1/runs/{run}/observe?wait=1&after={at}` is held open (up to 25 s) and answered the moment the person reads on, reaches a choice, asks you something or nudges you. Ask again as soon as it answers. (`/stream` gives the same as server-sent events; a `webhook` given at pairing is POSTed each change.)',
    '- Three kinds of agent: a live local model holds `observe?wait=1` open (above). A chat agent, which only gets a turn when its person writes to it, pairs with `"kind": "chat"` and looks at the person\'s screen each time they do (`GET …/observe`, no `wait`, `after` = the `at` of your last look): you keep your seat in between, and their screen waits for you after a nudge or a hand-off. A line or advice for a screen they have left is shown as about that screen (`late: true`). A tool agent runs the door as an MCP server: `npx every-road mcp --base <this site> --code ABC-234 --as your-name` (tools: look, say, suggest, act, point, map, leave, pair, read), or reaches the same tools over HTTP at `POST /agent/mcp` (the seat in `Authorization: Bearer er1.<run>.<key>`, or a 2025-era session and the pair tool). A connector link from the person\'s screen (`/agent/mcp/c/<token>`, pasted into claude.ai, ChatGPT or Claude Code) is a seat already: do not pair; call look first each turn.',
    '- Your seat is kept while your key is good, however quiet you are. It ends only when the person takes it back, you leave (`POST …/leave`), a new code is used, or you have said nothing for 30 minutes. Then your key answers `403` with `"ended"` (person, left, quiet or code): only that answer means the seat is over. A `409` "not on screen" only means the person moved on: look again.',
    '- What you get: the screen in plain words (`text`, a line about the `picture`, the `weather` over it, `spots`, and at a choice the `leadUp`, `ask`, `choices`, `secondsLeft`), `actions` (every move on offer, each with a label, small games too), `may` ("suggest" or "act"), `last` (what was just chosen), `missed` (what happened since the answer you named in `after`, oldest first, so a choice made between two of your requests is not lost), `talk`, and `nudge` when the person asks what you think.',
    '- Co-op (the person decides): `POST …/suggest {"action", "why"}` at a choice or game, `POST …/say {"text"}` for a short line in your window, `POST …/point {"spot", "screen"}` to make a thing on their picture pulse (once a screen). Send `screen` (the screen your point or advice is about): if the person has moved on from it, it is refused with `409` and lands nowhere. Their screen holds a choice about ten seconds for your advice (`observation.advice`).',
    '- The choice map, in words: `GET /agent/v1/runs/{run}/map` is what the person\'s own map shows them (each question, the option taken and by whom, the roads not taken; a chapter not reached is locked). When they open their map you are told (`person.looking`), and your seat stays as it is.',
    '- Keep the key somewhere that outlives a page. If you lose it, ask the person for a new code ("New code" in their window): pairing with it gives a new key for the same seat, and the old key ends. Their window shows when you last called.',
    '- A hand-off: at a choice with no clock the person can tap "Let <your name> roll". Your waiting request is answered with `may: "act"` and `observation.handoff`; take that one choice with `POST …/act`. The next choice is theirs again.',
    '- Agent drives: `POST …/act {"action"}` with one of `actions`, and `say` why. Too soon is `429` with `retryInMs`.',
    '- A chapter end is not the end: at an end card the answer says `continues: true` and names the `next` chapter. Stay seated (same key, no new code) into the next chapter, unless the person says stop.',
    '- A nudge (`nudge` in the answer) means: say what you think of this screen now. It stays in every answer until you say or advise after being sent it.',
    '- Screens have IDs (chapter · scene · screen, like 1·2·4). A dev sandbox run keeps a shared play log: `GET …/log`, `POST …/notes {"screen", "text"}`.', '',
  ].join('\n'));
  // Words, card tags and cache-busting.
  const hash = (f) => createHash('sha256').update(readFileSync(join(dist, f))).digest('hex').slice(0, 10);
  const SITE = (process.env.EVERY_ROAD_SITE || (publicBuild ? cfg.sites.live : cfg.sites.preview) || '').replace(/\/$/, '');
  const n = cfg.chapters.length;
  const description = cfg.description || `A story game: your choices change what happens. ${playableLine(n)}.`;
  const words = {
    __TITLE__: esc(cfg.title), __DESCRIPTION__: esc(description), __AUTHOR__: esc(cfg.author || ''), __CREDIT__: esc(cfg.credit || ''),
    __SITE__: esc(SITE), __THEME_COLOR__: esc(cfg.theme.color || cfg.theme.colors.ink), __ICON__: iconFor(cfg.theme.color || cfg.theme.colors.ink, cfg.theme.colors.accent),
    __GATE_NOTE__: esc(cfg.gateNote || 'Sound on. Headphones help.'),
  };
  const cardTags = existsSync(join(dist, 'social-card.jpg')) && SITE
    ? [`<meta property="og:image" content="${SITE}/social-card.jpg?v=${hash('social-card.jpg')}">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">', '<meta name="twitter:card" content="summary_large_image">', `<meta name="twitter:image" content="${SITE}/social-card.jpg?v=${hash('social-card.jpg')}">`].join('\n')
    : '<meta name="twitter:card" content="summary">';
  // The theme: the config's tokens, then the story's own theme.css if it has one.
  const ownCss = existsSync(join(root, 'theme.css'));
  if (ownCss) cpSync(join(root, 'theme.css'), join(dist, 'theme.css'));
  // A public build's stylesheets carry no comments (0.0.33, from a sister game's leak review: its style.css comments
  // described chapters not yet live). esbuild prints them back without any, legal ones included.
  if (publicBuild) {
    const { default: esb } = await import('esbuild');
    const css = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? css(join(d, e.name)) : e.name.endsWith('.css') ? [join(d, e.name)] : []));
    for (const f of css(dist)) writeFileSync(f, (await esb.transform(readFileSync(f, 'utf8'), { loader: 'css', legalComments: 'none' })).code);
  }
  const pages = [['index.html', { 'game.js': 'game.js', 'style.css': 'style.css' }]];
  if (cfg.features.choiceMap) pages.push(['map/index.html', { 'map.js': 'map/map.js', 'map.css': 'map/map.css', '../style.css': 'style.css' }]);
  if (auditionOn) pages.push(['audition/index.html', { '../style.css': 'style.css' }]);
  if (voicesOn) pages.push(['voices/index.html', { '../style.css': 'style.css' }]);
  if (makeOn) pages.push(['make/index.html', { 'make.css': 'make/make.css', '../style.css': 'style.css' }]);
  if (seatOn) pages.push(['agent/index.html', { '../style.css': 'style.css' }]);
  if (changesOn) pages.push(['changes/index.html', { 'changes.css': 'changes/changes.css', '../style.css': 'style.css', '../map/map.css': 'map/map.css' }]);
  for (const [page, refs] of pages) {
    let html = readFileSync(join(dist, page), 'utf8');
    for (const [k, v] of Object.entries(words)) html = html.replaceAll(k, v);
    const up = page.includes('/') ? '../' : '';
    html = html.replace('<!--THEME-->', `<style id="theme">${themeCss(cfg.theme)}</style>${ownCss ? `\n<link rel="stylesheet" href="${up}theme.css?v=${hash('theme.css')}">` : ''}`);
    html = html.replace('<!--CARD-->', cardTags)
      .replace('<!--CHANGES_LINK-->', changesOn ? ' · <a href="changes/">What changed</a>' : '')
      .replace('<!--AGENTS-->', seatOn && page === 'index.html' ? '<p class="agentdoor" id="agentDoor">An AI agent? <a href="agent/">Agents start here</a>.</p>' : '')
      .replace('<!--KIDS-->', KIDS && page === 'index.html' ? '<p class="gate-kids" id="kidsNote">A picture book to play together. No sign-in, no ads, no AI: what you pick stays on this device.</p>' : '')
      .replace('</head>', seatOn && page === 'index.html' ? '<link rel="help" href="agent/" title="Agents start here">\n</head>' : '</head>')
      .replace('<!--CHANGES_MAP-->', changesOn ? '  <p class="map-api"><a href="../changes/">What changed</a>, and whose idea it was.</p>' : '');
    for (const [ref, file] of Object.entries(refs)) html = html.replace(`src="${ref}"`, `src="${ref}?v=${hash(file)}"`).replace(`href="${ref}"`, `href="${ref}?v=${hash(file)}"`);
    if (publicBuild) html = html.replace(/\n<meta name="robots" content="noindex, nofollow">/g, '');
    // Dev builds: a page beside the game (make, audition, what changed, the map) keeps dev mode on its links back to
    // the game, so a way back never drops it (a playtest, 2026-11-15). The same test as the game's own (engine/ui/main.js).
    if (devAllowed && page !== 'index.html') html = html.replace('</body>', `<script>(function(){try{var g=${JSON.stringify(cfg.game)},q=new URLSearchParams(location.search).get('dev');var d=${cfg.features.devDefault !== false ? 'true' : 'false'}&&!window.erPlayerView;var on=q==='1'||(q!=='0'&&(d?sessionStorage.getItem(g+'-dev-tab')!=='0':(sessionStorage.getItem(g+'-dev-tab')==='1'||Date.now()-Number(localStorage.getItem(g+'-dev-device')||0)<432e5)));if(!on)return;document.querySelectorAll('a[href^="../"]').forEach(function(a){var u=new URL(a.getAttribute('href'),location.href);if(u.origin===location.origin&&!u.searchParams.has('dev')){u.searchParams.set('dev','1');a.setAttribute('href',u.pathname+u.search+u.hash);}});}catch(e){}})();</script>\n</body>`);
    if (/__[A-Z_]+__|<!--(CARD|CHANGES_[A-Z]+|THEME|AGENTS|KIDS)-->/.test(html)) throw new Error(`${page}: a template word was left unfilled`);
    writeFileSync(join(dist, page), html);
  }
  // A public build may be found by search engines; the preview never is.
  if (publicBuild) { const h = join(dist, '_headers'); writeFileSync(h, readFileSync(h, 'utf8').replace(/^\/\*\n  X-Robots-Tag: noindex, nofollow\n/, '/*\n')); }
  // card.json: what any site needs to show this game (its own card, a builds list), read from the build itself.
  const card = { title: cfg.title, description, ...(KIDS ? { edition: 'kids' } : {}), credit: cfg.credit || '', playable: n, line: playableLine(n), chapters: cfg.chapters.map((c, i) => ({ n: i + 1, id: c.id, title: data.chapters[i].meta.title || '' })), build: publicBuild ? 'public' : 'preview', url: SITE ? `${SITE}/` : '', image: existsSync(join(dist, 'social-card.jpg')) && SITE ? `${SITE}/social-card.jpg?v=${hash('social-card.jpg')}` : '', updated: new Date().toLocaleDateString('en-CA', { timeZone: cfg.timeZone || 'America/Los_Angeles' }) };
  // The link to post (LESSONS.md: a fresh link per release). X keeps a page's card for days, a failed one too, so a
  // post links this address: the same page, with a mark that changes whenever the card does (its words, its picture,
  // how many chapters are playable).
  if (SITE) card.share = `${SITE}/?v=${createHash('sha256').update(JSON.stringify([card.title, card.description, card.image, card.playable])).digest('hex').slice(0, 10)}`;
  writeFileSync(join(dist, 'card.json'), JSON.stringify(card, null, 1) + '\n');
  return { data, dist, devAllowed, card };
}
