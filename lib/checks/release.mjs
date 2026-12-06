// Release ready (LESSONS.md, 2026-11-18): the things that went wrong at a release, as checks.
//   Stand-ins. Every picture or recorded sound still a stand-in (a placeholder card, an art-list item marked
//     "draft": true or "standIn": true, a sources.json row marked "standIn": true) is listed, chapter by chapter, so
//     none ships unseen. A live chapter that names one fails; promote refuses a chapter that names one.
//   A public build carries nothing of a chapter that is not live: no file named for it (its narration manifest and
//     clips), no picture only it names, no sentence of its words. Widened in 0.0.33 (from a sister game's seven leak
//     reviews): every text file is read DECODED (a bundle stores “ as \u201C, a page &rsquo;) and evened out (quotes,
//     dashes, spaces) before any search; what is searched for is every piece of the chapter's text of 10 characters or
//     more (choices, the words between {conditions}), each clause of three words or more, its tags' words, every string
//     in its chapter.json and its title; its screens by ID (3·n·n); its keys ("ch3:", "_note_ch3"); its narration clips
//     by name; and no stylesheet keeps a comment. A piece a live chapter also has may ship.
//   The link card tells the truth: card.json's count of playable chapters is the build's own, and its share link
//     (the address to post: X keeps a page's card for days) carries the mark of the card as it is now.
//   No screen ID (1·2·3) in what a link card or a search engine reads: the page's title, description, picture
//     descriptions and card.json.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pictureNames, notLive } from '../build.mjs';
import { result } from './result.mjs';
import { narrationOf } from '../../engine/core/narr-key.js';

const TEXT = new Set(['.html', '.js', '.css', '.json', '.txt', '.xml', '.md', '.webmanifest']);
function files(dir) { const out = []; if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { const p = join(dir, e); if (statSync(p).isDirectory()) out.push(...files(p)); else out.push(p); } return out; }
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e) { return d; } };
const SCREEN_ID = /\b\d+·\d+·\d+\b/;
// Decoded and evened out, so escaped text is found (exported for the tests).
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', middot: '·', para: '¶' };
export const decode = (t) => String(t)
  .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[nrt]/g, ' ').replace(/\\(["'`\\/])/g, '$1')
  .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&([a-z]+);/g, (m, n) => ENT[n] || m);
export const norm = (t) => String(t).normalize('NFC').replace(/[‘’ʼ′]/g, "'").replace(/[“”″]/g, '"').replace(/[—–‑−]/g, '-').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
// A chapter's words, every kind, as pieces to search for: its ink split at markup, each piece and each clause of three
// words or more of it (10 characters at least, with a space), its tags' words, every string in its chapter.json, its title.
export function wordsOf(root, ch, title = '') {
  const out = new Set(); const one = (n) => { if (n.length >= 10 && /[a-z]/i.test(n) && /\s/.test(n)) out.add(n); };
  const add = (t) => { const n = norm(t); one(n); for (const x of n.split(/(?<=[.!?;:])\s+|,\s+|\s+-\s+|\s*"\s*/)) if (x.trim().split(' ').length >= 3) one(x.trim()); };
  const dir = join(root, ch.dir || `content/${ch.id}`); if (!existsSync(dir)) return [];
  const inks = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? inks(join(d, e.name)) : e.name.endsWith('.ink') ? [join(d, e.name)] : []));
  for (const f of inks(dir)) for (const raw of readFileSync(f, 'utf8').split('\n')) {
    let l = raw.trim(); if (!l || l.startsWith('//') || l.startsWith('=') || l.startsWith('->') || l.startsWith('~') || /^(VAR|CONST|INCLUDE|LIST|EXTERNAL)\b/.test(l)) continue;
    for (const m of l.matchAll(/#\s*[a-z]+:\s*([^#]+)/g)) add(m[1]);
    l = l.replace(/#.*$/, '').replace(/->\s*[\w.]+/g, ' ').replace(/^[-+*\s]+/, '').replace(/^\([\w]+\)\s*/, '');
    for (const piece of l.split(/\{[^}]*\}|<>|\[|\]|¶|\|/)) add(piece.replace(/\^[a-z_]+\s*/g, ' ').replace(/@[\w ]+:/g, ' '));
  }
  const strs = (o) => { if (typeof o === 'string') add(o); else if (Array.isArray(o)) o.forEach(strs); else if (o && typeof o === 'object') Object.values(o).forEach(strs); };
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) strs(readJson(join(dir, f), {}));
  if (title) out.add(norm(title));
  return [...out];
}

// The stand-ins a chapter uses: [{ key, why }]. Exported for promote.
export function standIns(root, config, ch) {
  const mfPath = join(root, config.content.art); const mf = readJson(mfPath, { items: {} }); const items = mf.items || {};
  const out = [];
  for (const name of pictureNames(root, ch)) {
    const it = items[`bg.${name}`]; if (!it) continue;
    const why = /\.svg$/i.test(it.src || '') ? 'a placeholder card' : it.draft ? 'marked draft' : it.standIn ? 'marked a stand-in' : '';
    if (why) out.push({ key: `bg.${name}`, why });
  }
  return out;
}
export function standInSounds(root) {
  const src = readJson(join(root, 'public/sound/sources.json'), {});
  return (src.sounds || []).filter((r) => r && r.standIn).map((r) => ({ key: `sound ${r.file}`, why: 'marked a stand-in' }));
}

export function checkRelease({ root, config, walked }) {
  const problems = [], warnings = [], notes = [];
  // 1. stand-ins, listed
  let listed = 0;
  for (const ch of config.chapters) {
    const s = standIns(root, config, ch); listed += s.length;
    if (!s.length) continue;
    const line = `${ch.id}: DRAFT ART: ${s.map((x) => `${x.key} (${x.why})`).join(', ')}`;
    if (ch.release === 'live') problems.push(`${line}: a live chapter shows a stand-in`); else warnings.push(`${line}: promote refuses this chapter until each is replaced`);
  }
  const snd = standInSounds(root); listed += snd.length;
  if (snd.length) warnings.push(`stand-in sounds: ${snd.map((x) => x.key).join(', ')}: promote refuses any chapter while one is listed`);
  notes.push(listed ? `${listed} stand-in${listed === 1 ? '' : 's'} listed` : 'no stand-in pictures or sounds');

  // 2. the public build carries nothing of a chapter that is not live
  const pub = join(root, 'dist-public');
  const live = config.chapters.filter((c) => c.release === 'live');
  if (!live.length) notes.push('no chapter is live yet: no public build to look at');
  else if (!existsSync(pub)) problems.push('a chapter is live but dist-public/ is not built');
  else {
    const hide = notLive(root, config);
    const served = files(pub);
    // its words: sentences of eight words or more from a chapter that is not live, as the walk saw them
    const sentences = new Set();
    for (const r of walked.runs) for (const [ch, C] of Object.entries(r.chapters)) if (hide.ids.includes(ch)) for (const t of C.text) for (const s of String(t).split(/(?<=[.!?…])\s+/)) if (s.split(/\s+/).length >= 8) sentences.add(s.trim());
    const idRe = hide.ids.length ? new RegExp(`(^|[/._-])(${hide.ids.join('|')})([/._-]|$)`) : null;
    const mf = readJson(join(root, config.content.art), { items: {} }); const artDir = dirname(join(root, config.content.art));
    const hiddenFiles = new Set([...hide.pictures].map((n) => (mf.items || {})[`bg.${n}`]).filter((it) => it && it.src).map((it) => relative(join(root, 'public'), join(artDir, it.src))));
    let leaks = 0;
    // 0.0.33: decoded text, every piece of the hidden chapters' words, their keys, screen IDs and clips, CSS comments
    const decoded = served.filter((f) => TEXT.has(extname(f)) || /(^|\/)_(headers|redirects)$/.test(f)).map((f) => [relative(pub, f), norm(decode(readFileSync(f, 'utf8')))]);
    const liveCorpus = norm(live.flatMap((c) => { const d = join(root, c.dir || `content/${c.id}`); const all = (x) => (existsSync(x) ? readdirSync(x, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(join(x, e.name)) : /\.(ink|json)$/.test(e.name) ? [decode(readFileSync(join(x, e.name), 'utf8'))] : [])) : []); return [...all(d), decode(c.title || '')]; }).join('\n'));
    // The engine's own words ship in every build: a short piece (four words or fewer) a hidden chapter shares with the
    // engine's page or code is not a leak; anything longer found in the engine still fails.
    const ENGINE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..');   // (a path with a space or non-ASCII: outside review M2)
    const engineCorpus = norm([join(ENGINE_DIR, 'site/index.html'), ...['engine/ui', 'engine/core', 'engine/minigames'].flatMap((d) => readdirSync(join(ENGINE_DIR, d)).filter((f) => f.endsWith('.js')).map((f) => join(ENGINE_DIR, d, f)))].map((f) => decode(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1'))).join('\n'));
    const findIn = (needle) => { const n = norm(needle); return n ? decoded.filter(([, t]) => t.includes(n)).map(([f]) => f) : []; };
    let pieces = 0;
    for (const c of config.chapters.filter((x) => hide.ids.includes(x.id))) {
      for (const w of wordsOf(root, c, c.title)) {
        if (liveCorpus.includes(w) || (w.split(' ').length <= 4 && engineCorpus.includes(w))) continue;
        pieces++; const hit = findIn(w); if (hit.length) { problems.push(`${c.id}: "${w.slice(0, 50)}${w.length > 50 ? '…' : ''}" is in dist-public/${hit.slice(0, 3).join(', dist-public/')}`); leaks++; }
      }
      for (const k of [`${c.id}:`, `_note_${c.id}`]) { const hit = findIn(k); if (hit.length) { problems.push(`${c.id}: "${k}" is in dist-public/${hit.slice(0, 3).join(', dist-public/')}`); leaks++; } }
      const n = config.chapters.findIndex((x) => x.id === c.id) + 1;
      if (n) { const re = new RegExp(`(^|[^0-9·.])${n}·[0-9]+·[0-9]+(?![0-9])`); const hit = decoded.filter(([, t]) => re.test(t)).map(([f]) => f); if (hit.length) { problems.push(`${c.id}: one of its screens (${n}·n·n) is named in dist-public/${hit.slice(0, 3).join(', dist-public/')}`); leaks++; } }
      // its narration clips by name, wherever they are (a clip a live chapter shares may ship)
      const narrBase = join(root, 'public', (narrationOf(config) || { base: 'sound/narration/' }).base);
      const liveClips = new Set(); const hidClips = new Set();
      if (existsSync(narrBase)) for (const v of readdirSync(narrBase)) { const vd = join(narrBase, v); if (!statSync(vd).isDirectory()) continue; for (const x of live) { const mf = readJson(join(vd, `${x.id}.json`), null); for (const k of Object.keys((mf && mf.clips) || {})) liveClips.add(k); } const mf = readJson(join(vd, `${c.id}.json`), null); for (const k of Object.keys((mf && mf.clips) || {})) hidClips.add(k); }
      for (const k of hidClips) { if (liveClips.has(k) || k.length < 6) continue; const hit = served.map((f) => relative(pub, f)).filter((f) => f.includes(k)).concat(findIn(k)); if (hit.length) { problems.push(`${c.id}: its narration clip ${k} is in dist-public/${hit[0]}`); leaks++; } }
    }
    // The preview's address (outside review 2026-12-06, M2): it serves every chapter, so the public build never names it.
    { const host = String((config.sites && config.sites.preview) || '').replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, '');
      const worker = `${(config.workers && config.workers.preview) || `${config.game}-preview`}.`;
      for (const needle of [host, worker.length > 9 ? worker : ''].filter(Boolean)) { const hit = findIn(needle); if (hit.length) { problems.push(`dist-public/${hit[0]} names the preview (${needle.replace(/\.$/, '')}): the preview serves every chapter`); leaks++; } } }
    for (const [f, t] of decoded) if (f.endsWith('.css') && t.replace(/url\([^)]*\)/g, '').includes('/*')) { problems.push(`dist-public/${f} still has comments (a public build strips them)`); leaks++; }
    notes.push(`public build: ${pieces} pieces of the hidden chapters' text and names searched, decoded`);
    for (const f of served) {
      const rel = relative(pub, f);
      if (idRe && idRe.test(rel)) { problems.push(`dist-public/${rel}: named for a chapter that is not live`); leaks++; continue; }
      if (hiddenFiles.has(rel)) { problems.push(`dist-public/${rel}: a picture only a chapter that is not live shows`); leaks++; continue; }
      if (!TEXT.has(extname(f)) || !sentences.size) continue;
      const text = readFileSync(f, 'utf8');
      const hit = [...sentences].find((s) => text.includes(s));
      if (hit) { problems.push(`dist-public/${rel}: holds words of a chapter that is not live ("${hit.slice(0, 50)}…")`); leaks++; }
    }
    notes.push(`public build: ${served.length} files, ${hide.ids.length} chapter${hide.ids.length === 1 ? '' : 's'} not live, ${sentences.size} of their sentences and ${hide.pictures.size} of their pictures looked for; ${leaks} found`);
  }

  // 3. the card, in each build there is
  for (const d of ['dist', 'dist-public']) {
    const cardFile = join(root, d, 'card.json'); if (!existsSync(cardFile)) continue;
    const card = readJson(cardFile, {});
    const want = d === 'dist-public' ? live.length : config.chapters.length;
    if (card.playable !== want) problems.push(`${d}/card.json says ${card.playable} chapter${card.playable === 1 ? '' : 's'} playable; the build has ${want}`);
    if (card.url) {
      const mark = createHash('sha256').update(JSON.stringify([card.title, card.description, card.image, card.playable])).digest('hex').slice(0, 10);
      if (!card.share) problems.push(`${d}/card.json has no share link (the address to post; X keeps a card for days)`);
      else if (!card.share.endsWith(`?v=${mark}`)) problems.push(`${d}/card.json: the share link's mark is not the card's (${card.share}): rebuild`);
      else if (d === 'dist-public') notes.push(`the link to post for this release: ${card.share}`);
    }
    // 4. no screen IDs where a card or a search engine reads
    const strings = JSON.stringify([card.title, card.description, card.line, (card.chapters || []).map((c) => c.title)]);
    if (SCREEN_ID.test(strings)) problems.push(`${d}/card.json carries a screen ID`);
    const html = existsSync(join(root, d, 'index.html')) ? readFileSync(join(root, d, 'index.html'), 'utf8') : '';
    for (const m of html.matchAll(/<(?:title|meta[^>]*(?:description|og:|twitter:)[^>]*)>([^<]*)/gi)) if (SCREEN_ID.test(m[0])) problems.push(`${d}/index.html: a screen ID in "${m[0].slice(0, 60)}…"`);
  }
  if (config.content.art) { const mf = readJson(join(root, config.content.art), { items: {} }); for (const [k, it] of Object.entries(mf.items || {})) if (it && typeof it.alt === 'string' && SCREEN_ID.test(it.alt)) warnings.push(`art list: ${k}'s description carries a screen ID (an agent is told it)`); }
  return result('release ready', { problems, warnings, notes });
}
