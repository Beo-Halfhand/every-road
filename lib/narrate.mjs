// every-road narrate: record the narration (engine/ui/narration.js reads it). One clip for each paragraph a chapter
// can show, found by a key made from the paragraph's own words (engine/core/narr-key.js), so nothing in the story
// changes and a paragraph whose words change is simply recorded again.
//
//   every-road narrate --list [--chapter ch1]          the paragraphs to be read, by screen (no sound)
//   every-road narrate --samples [--dry]               the sample page's screens (narration.samples), in every
//                                                      sample voice: what a person hears before choosing a voice
//   every-road narrate --voice <id> --chapter ch1      a whole chapter in one voice: every paragraph on the story's
//                                                      own road and on --roads random roads (400), what is missing
//   every-road narrate ... --force                     record again what is already there
//   every-road narrate --phonemes [--grep breath]      what the voice will say, as phonemes (no sound): to check a
//                                                      word it may get wrong (fixes: SAY_AS in narrate-tts.py)
//
// The voice: Kokoro-82M through mlx-audio, on this machine (no service, no key, no fee). It needs a Python with
// mlx-audio and the model already downloaded: EVERY_ROAD_TTS_PYTHON=<path to that python> (or --python <path>).
// Nothing goes out to the network while recording (HF_HUB_OFFLINE).
//
// Output, in the story's public/sound/narration/:
//   <voice>/<chapter>/<key>.m4a   AAC, one channel, 24 kHz, 48 kbps; 60 ms of silence before the words and 150 ms
//                                 after; levelled to -19 LUFS, true peak under -1 dB
//   <voice>/<chapter>.json        { v, voice, chapter, engine, made, clips: { <key>: { ms, words, screen, text } }, total }
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, readFileSync, statSync, renameSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createGame } from '../engine/core/engine.js';
import { roadChoice } from '../engine/core/route.js';
import { idFor } from '../engine/core/screens.js';
import { narrKey, spoken, paragraphsOf, narrationOf, manifestPath, clipPath } from '../engine/core/narr-key.js';

const here = dirname(fileURLToPath(import.meta.url));
const BIN = ['/opt/homebrew/bin', '/usr/local/bin'];
const FFMPEG = BIN.map((d) => join(d, 'ffmpeg')).find(existsSync) || 'ffmpeg';
const FFPROBE = BIN.map((d) => join(d, 'ffprobe')).find(existsSync) || 'ffprobe';
export const SOUND = { lufs: -19, peak: -3, truePeak: -1, rate: 24000, kbps: 48 };
const wordsOf = (t) => String(t).split(/\s+/).filter(Boolean).length;

// A pick of cards (engine/minigames/cast.js) on a random road: any of the cards, in any order, not only the windows
// the walk offers, so a story that says the picked names is heard with every name in every place.
function anyCast(plays, rnd) {
  if (!plays.every((p) => p.input && p.input.kind === 'cast' && Array.isArray(p.input.ids))) return null;
  const cards = [...new Set(plays.flatMap((p) => p.input.ids))], k = plays[0].input.ids.length, ids = [];
  while (ids.length < k && cards.length) ids.push(cards.splice(Math.floor(rnd() * cards.length), 1)[0]);
  return { ...plays[0], input: { kind: 'cast', ids }, label: `choose ${ids.join(', ')}` };
}

// ── The paragraphs ──
// Every line screen met on the story's own road and on `roads` random roads (seeded, so the same every time), in
// the order first met. Each paragraph once, with the first screen it was met on.
export function collect({ contents, config }, { chapter = null, screens = null, roads = 400 } = {}) {
  const out = new Map();
  const want = screens ? new Set(screens.map((s) => String(s).replace(/[. ]/g, '·'))) : null;
  // Each road its own run id (0.0.30): a die, a draw or any roll is seeded by the run, so roads that all shared one id
  // all rolled the same, and a carried line that only another roll gives (Storm Night 2·1·5, the feed run made) was
  // never recorded. The story's own road keeps the old id.
  const walkOne = (choose, id = 'r_narrate') => {
    const g = createGame({ contents, config, clock: () => 0, newId: () => id, enforcePace: false });
    let line = null;
    for (let guard = 0; guard < 20000; guard++) {
      const acts = g.actions(); if (!acts.length) break;
      const o = g.observe();
      const keep = (id, raw, kind) => {
        if ((chapter && g.chapter() !== chapter) || (want && !want.has(id))) return;
        const key = narrKey(raw); if (!key || out.has(key)) return;
        const text = spoken(raw); out.set(key, { key, chapter: g.chapter(), screen: id, kind, text, words: wordsOf(text) });
      };
      if (o.type === 'line') {
        const id = idFor(contents, g, o); line = { id, next: !!o.choiceNext };
        for (const p of paragraphsOf(o.text)) keep(id, p, 'line');
      } else if (o.type === 'choice' && o.ask) {
        // The question is read too, after the passage above it (a choice under a passage shares its screen ID).
        keep(line && line.next ? line.id : idFor(contents, g, o), o.ask, 'ask');
        line = null;
      } else line = null;
      if (o.type === 'choice') {
        const plays = acts.filter((a) => a.type === 'play' && a.input);
        if (plays.length) { g.act(choose.play(plays), { by: 'script' }); continue; }
        const all = g.listChoices(); const c = choose.pick(g, o, all);
        g.act(c.hidden ? { type: 'wait' } : { type: 'choose', id: c.id }, { by: c.hidden ? 'timer' : 'script' }); continue;
      }
      g.act({ type: 'advance' });
    }
    return line;
  };
  walkOne({ play: (p) => p[0], pick: (g, o, all) => roadChoice(g.meta(), o, all) });
  for (let i = 0; i < (want ? 0 : roads); i++) {
    let s = (i + 1) * 2654435761 >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    walkOne({ play: (p) => anyCast(p, rnd) || p[Math.floor(rnd() * p.length)], pick: (gg, o, all) => all[Math.floor(rnd() * all.length)] }, `r_narrate${i + 1}`);
  }
  const list = [...out.values()];
  if (want) { const order = [...want]; list.sort((a, b) => order.indexOf(a.screen) - order.indexOf(b.screen)); }
  return list;
}

// ── The voice ──
export function voiceReady(python) {
  if (!python) return 'no Python for the voice: set EVERY_ROAD_TTS_PYTHON to a Python that has mlx-audio and the Kokoro model (or pass --python <path>)';
  if (!existsSync(python)) return `the Python for the voice is not there: ${python}`;
  const r = spawnSync(FFMPEG, ['-version'], { encoding: 'utf8' }); if (r.status !== 0) return 'ffmpeg is not installed (brew install ffmpeg)';
  return '';
}
function tts(python, cmd, job, onLine) {
  const dir = join(process.env.NARRATION_TMP || tmpdir(), 'every-road-narration'); mkdirSync(dir, { recursive: true });
  const file = join(dir, `job-${cmd}-${process.pid}.json`); writeFileSync(file, JSON.stringify(job));
  const env = { ...process.env, PATH: `${BIN.join(':')}:${process.env.PATH || ''}`, PYTHONDONTWRITEBYTECODE: '1', HF_HUB_OFFLINE: '1', TOKENIZERS_PARALLELISM: 'false' };
  return new Promise((resolve) => {
    const p = spawn(python, [join(here, 'narrate-tts.py'), cmd, file], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '', err = '';
    p.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); let o = null; try { o = JSON.parse(line); } catch (e) { /* a library's own chatter */ } if (o) onLine(o); } });
    p.stderr.on('data', (d) => { err += d; let i; while ((i = err.indexOf('\n')) >= 0) { const line = err.slice(0, i); err = err.slice(i + 1); if (line.trim() && !/Warning|warn|Fetching|it\/s\]|^\s*$/.test(line)) process.stderr.write(`  [voice] ${line}\n`); } });
    p.on('close', (code) => { rmSync(file, { force: true }); resolve(code == null ? 1 : code); });
    p.on('error', (e) => { process.stderr.write(`  [voice] ${e.message}\n`); resolve(1); });
  });
}
const ff = (args) => spawnSync(FFMPEG, ['-hide_banner', '-nostdin', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
// Loudness (EBU R128) and true peak of a file. A short clip is played round a few times so the meter has enough.
export function loudness(file, sec) {
  const loops = Math.max(0, Math.ceil(5 / Math.max(sec, 0.2)) - 1);
  const r = ff(['-stream_loop', String(loops), '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const tail = (r.stderr || '').split('Summary:').pop() || '';
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(tail), P = /Peak:\s+(-?[\d.]+) dBFS/.exec(tail);
  return { lufs: I ? Number(I[1]) : NaN, peak: P ? Number(P[1]) : NaN };
}
// wav -> m4a at the target loudness: one plain gain for the whole clip, then a limiter for the peaks that gain would
// push past the ceiling. The finished file is measured and made again with a lower ceiling if its true peak is over.
export function encode(wav, out, sec) {
  const m = loudness(wav, sec);
  let gain = Number.isFinite(m.lufs) && m.lufs > -60 ? SOUND.lufs - m.lufs : 0;
  gain = Math.max(-24, Math.min(24, gain));
  mkdirSync(dirname(out), { recursive: true });
  const part = `${out}.part.m4a`; let ceiling = SOUND.peak, peakOut = NaN;
  for (let round = 0; round < 6; round++) {
    const limit = Math.max(0.0625, 10 ** (ceiling / 20)).toFixed(4);
    const r = ff(['-loglevel', 'error', '-y', '-i', wav, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${limit}:attack=5:release=50:level=disabled`, '-ar', String(SOUND.rate), '-ac', '1', '-c:a', 'aac', '-b:a', `${SOUND.kbps}k`, '-map_metadata', '-1', '-fflags', '+bitexact', '-movflags', '+faststart', part]);
    if (r.status !== 0) throw new Error(`ffmpeg could not write ${out}: ${(r.stderr || '').trim().split('\n').pop()}`);
    peakOut = loudness(part, 99).peak;
    if (!Number.isFinite(peakOut) || peakOut <= SOUND.truePeak) break;
    ceiling -= peakOut - SOUND.truePeak + 0.5;
  }
  renameSync(part, out);
  return { lufsIn: m.lufs, gain: Number(gain.toFixed(2)), peakOut };
}
export function clipMs(file) {
  const r = spawnSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const s = Number((r.stdout || '').trim()); return Number.isFinite(s) && s > 0 ? Math.round(s * 1000) : 0;
}
const bytesOf = (f) => { try { return statSync(f).size; } catch (e) { return 0; } };

// ── Record ──
// items: from collect(). Records what is missing (or everything, with force) in one voice, writes the manifests.
// prune: a whole chapter was collected, so a clip whose paragraph has gone is removed.
export async function record(root, config, voiceId, items, { python, force = false, prune = false, log = console.log } = {}) {
  const n = narrationOf(config); const v = n && n.voices[voiceId];
  if (!v) throw new Error(`narration.voices has no "${voiceId}"`);
  const dir = join(root, 'public', n.base);
  const byCh = new Map(); for (const it of items) { if (!byCh.has(it.chapter)) byCh.set(it.chapter, []); byCh.get(it.chapter).push(it); }
  const tmp = join(process.env.NARRATION_TMP || tmpdir(), 'every-road-narration', voiceId); mkdirSync(tmp, { recursive: true });
  const summary = [];
  for (const [ch, list] of byCh) {
    const mf = join(dir, manifestPath(voiceId, ch));
    const old = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : { clips: {} };
    const todo = list.filter((it) => force || !old.clips[it.key] || !existsSync(join(dir, clipPath(voiceId, ch, it.key))));
    const made = new Map(); let failed = 0;
    if (todo.length) {
      const t0 = Date.now();
      const code = await tts(python, 'say', { voice: v, items: todo.map((it) => ({ key: it.key, text: it.text, wav: join(tmp, `${it.key}.wav`) })) }, (o) => {
        if (o.error) { failed++; log(`  ✗ ${o.key}: ${o.error}`); return; }
        const it = todo.find((x) => x.key === o.key); const out = join(dir, clipPath(voiceId, ch, o.key));
        const e = encode(o.wav, out, o.sec); rmSync(o.wav, { force: true });
        made.set(o.key, { ms: clipMs(out), words: it.words, screen: it.screen, kind: it.kind, text: it.text });
        log(`  ${it.screen}  ${o.key}  ${(made.get(o.key).ms / 1000).toFixed(1)} s  ${e.gain >= 0 ? '+' : ''}${e.gain} dB  "${it.text.slice(0, 60)}${it.text.length > 60 ? '…' : ''}"`);
      });
      if (code !== 0) log(`  the voice stopped (exit ${code}); run the same command again to finish`);
      log(`  ${voiceId}/${ch}: ${made.size} recorded in ${((Date.now() - t0) / 1000).toFixed(0)} s${failed ? `, ${failed} failed` : ''}`);
    }
    const keep = new Set(list.map((it) => it.key));
    const clips = {};
    for (const [k, c] of Object.entries(old.clips || {})) if (!prune || keep.has(k)) clips[k] = c;
    for (const it of list) if (clips[it.key]) clips[it.key] = { ...clips[it.key], screen: it.screen, kind: it.kind, text: it.text, words: it.words };
    for (const [k, c] of made) clips[k] = c;
    if (prune) { const cdir = join(dir, voiceId, ch); if (existsSync(cdir)) for (const f of readdirSync(cdir)) { const k = f.replace(/\.m4a$/, ''); if (f.endsWith('.m4a') && !clips[k]) rmSync(join(cdir, f)); } }
    const ordered = Object.fromEntries(Object.entries(clips).sort((a, b) => order(a[1].screen) - order(b[1].screen)));
    const total = { clips: Object.keys(ordered).length, words: 0, ms: 0, bytes: 0 };
    for (const [k, c] of Object.entries(ordered)) { total.words += c.words; total.ms += c.ms; total.bytes += bytesOf(join(dir, clipPath(voiceId, ch, k))); }
    mkdirSync(dirname(mf), { recursive: true });
    writeFileSync(mf, JSON.stringify({ v: 1, voice: voiceId, chapter: ch, engine: `Kokoro-82M ${v.voice} x${v.speed || 1}`, made: new Date().toISOString().slice(0, 10), clips: ordered, total }, null, 1) + '\n');
    summary.push({ voice: voiceId, chapter: ch, ...total, recorded: made.size, failed });
  }
  return summary;
}
const order = (id) => String(id || '').split('·').reduce((a, x) => a * 1000 + (Number(x) || 0), 0);

export async function narrateCommand(root, data, argv) {
  const flag = (k) => argv.includes(k);
  const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d; };
  const contents = { chapters: data.chapters }, config = data.config;
  const n = narrationOf(config);
  if (!n) { console.log('This story has no narration: add "narration" to story.config.json (see docs/NARRATION.md).'); return 2; }
  const python = opt('--python', process.env.EVERY_ROAD_TTS_PYTHON || '');
  if (flag('--list')) {
    const items = collect({ contents, config }, { chapter: opt('--chapter', null), screens: flag('--samples') && n.samples ? n.samples.screens : null, roads: Number(opt('--roads', n.roads)) });
    let at = ''; for (const it of items) { if (it.screen !== at) { at = it.screen; console.log(`\n${it.screen}`); } console.log(`  ${it.key}  ${it.text}`); }
    console.log(`\n${items.length} paragraph(s), ${items.reduce((a, it) => a + it.words, 0)} words`);
    return 0;
  }
  // What the voice will say, as phonemes (no sound): to check a word the voice may get wrong. --grep narrows it.
  if (flag('--phonemes')) {
    const why = voiceReady(python); if (why) { console.log(why); return 1; }
    const id = opt('--voice', n.voice) || Object.keys(n.voices)[0];
    const re = opt('--grep', null) ? new RegExp(opt('--grep', null), 'i') : null;
    const items = collect({ contents, config }, { chapter: opt('--chapter', null), roads: Number(opt('--roads', n.roads)) }).filter((it) => !re || re.test(it.text));
    let shown = 0;
    await tts(python, 'phonemes', { voice: n.voices[id], items: items.map((it) => ({ key: it.key, text: it.text })) }, (o) => {
      const it = items.find((x) => x.key === o.key); shown++;
      console.log(`${it.screen}  ${o.key}\n  says:     ${o.say}\n  phonemes: ${o.phonemes}`);
    });
    console.log(`\n${shown} paragraph(s)${re ? ` matching /${re.source}/i` : ''}`);
    return 0;
  }
  let jobs = [];
  if (flag('--samples')) {
    if (!n.samples) { console.log('narration.samples is not set: which screens the sample page plays'); return 2; }
    const items = collect({ contents, config }, { screens: n.samples.screens });
    const found = new Set(items.map((it) => it.screen)); const lost = n.samples.screens.filter((s) => !found.has(s.replace(/[. ]/g, '·')));
    if (lost.length) { console.log(`not on the story's own road, or not a passage: ${lost.join(', ')}`); return 1; }
    jobs = n.samples.voices.map((id) => ({ id, items, prune: false }));
  } else {
    const id = opt('--voice', n.voice); const ch = opt('--chapter', null);
    if (!id || !n.voices[id]) { console.log(`--voice <id>: one of ${Object.keys(n.voices).join(', ')}`); return 2; }
    if (!ch) { console.log('--chapter <id>: the chapter to record (each is recorded on its own)'); return 2; }
    // --grep <words>: only the paragraphs that have them (with --force, to record them again after a fix to the
    // voice's words); nothing else is touched, and nothing is removed.
    const re = opt('--grep', null) ? new RegExp(opt('--grep', null), 'i') : null;
    const items = collect({ contents, config }, { chapter: ch, roads: Number(opt('--roads', n.roads)) });
    jobs = [{ id, items: re ? items.filter((it) => re.test(it.text)) : items, prune: !re }];
  }
  if (flag('--dry')) {
    for (const j of jobs) console.log(`${j.id} (${n.voices[j.id].voice} x${n.voices[j.id].speed || 1}): ${j.items.length} paragraph(s), ${j.items.reduce((a, it) => a + it.words, 0)} words`);
    return 0;
  }
  const why = voiceReady(python); if (why) { console.log(why); return 1; }
  const all = [];
  for (const j of jobs) { console.log(`voice ${j.id}: ${n.voices[j.id].label} (Kokoro ${n.voices[j.id].voice} x${n.voices[j.id].speed || 1})`); all.push(...(await record(root, config, j.id, j.items, { python, force: flag('--force'), prune: j.prune }))); }
  for (const s of all) console.log(`${s.voice}/${s.chapter}: ${s.clips} clips, ${s.words} words, ${(s.ms / 1000).toFixed(1)} s, ${(s.bytes / 1024).toFixed(0)} KB${s.failed ? `, ${s.failed} FAILED` : ''}`);
  return all.some((s) => s.failed) ? 1 : 0;
}
