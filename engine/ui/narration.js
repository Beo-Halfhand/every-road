// Narration (0.0.20): a voice that reads the story, one recorded clip for each paragraph, found by the paragraph's own
// words (engine/core/narr-key.js), so a branching story needs no table of screens and no story file changes.
// A story opts in with story.config.json "narration"; a chapter is read only where its voice has a manifest
// (sound/narration/<voice>/<chapter>.json, made by `every-road narrate`). A paragraph with no clip (a ◆ note, a line
// changed since the recording) is shown as usual and not read.
//
// What the reader gets (from a sister game's playtest, 2026-11-17):
//   - The words come in with the voice: they are its captions, and stay on screen.
//   - It plays when a screen comes up and stops cleanly when the reader moves on (a short fade, no tail).
//   - The music and the place's sounds step back while it speaks, and come back after (engine/ui/audio.js, DUCK).
//   - Settings: Narration On / Off, Voice volume, Music volume. Nothing else (no "all at once" mode).
//   - Sound off is all sound, the voice too. Reduced motion: the words are there at once, the voice still reads.
//   - Nothing waits on the voice: a clip that is not in within LOAD_MS is skipped; the agent's seat never waits.
//
//   const narr = createNarration({ audio, store, key, config, chapterNo })
//   narr.ready(ch)          this chapter is read now (on, a voice, its manifest in)
//   narr.clipFor(ch, raw)   { url, ms, key } for one paragraph's raw text, or null
//   narr.speak(clip)        a promise of a handle { at(), dur, ended } (or null: not in time, or switched off)
//   narr.queue(clips)       read these after the one being said (the words were all put up at once)
//   narr.add(clip)          and this one after those (a choice's question, after its passage)
//   narr.stop()             a new screen, a pick, a step back: the voice stops
//   narr.remainingMs()      how much is still to be said of what it is saying and has queued (a countdown waits for it)
//   narr.rate()/setRate(r)/rates()  the voice's speed (Settings > Voice speed, 0.0.33: 1, 1.25, 1.5, 2; up to 1.5 on iOS and
//                           Safari; pitch kept; kept on the device). Everything timed by the voice is in real time at
//                           that speed: the handle's at()/dur, the gap between paragraphs (gapMs()), remainingMs().
//   narr.restart()          say the line playing now again from its start, at the speed set now (a new speed mid-line)
//   narr.state()            what the checks and the agent's seat are told
import { narrationOf, narrKey, manifestPath, clipPath } from '../core/narr-key.js';

const GAP_MS = 320;      // between two paragraphs (at 1x; a faster voice has a shorter gap, in step: gapMs())
const LOAD_MS = 1400;    // a clip not in by then is not waited for
export const RATES = [1, 1.25, 1.5, 2];
// iOS (every browser there is WebKit) and Safari: up to 1.5x (a sister game's iOS Safari play, 2026-11-23: 1.25x and 1.5x
// keep up with the words; 2x dropped the voice). Elsewhere 2x stays.
export function webkitCapped(ua = '', touchPoints = 0) {
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const safari = /Safari\//.test(ua) && !/Chrome\/|Chromium\/|CriOS\/|FxiOS\/|EdgiOS\/|Edg\/|OPR\/|Android/.test(ua);
  return ios || safari;
}
export const ratesFor = (ua, touchPoints) => (webkitCapped(ua, touchPoints) ? RATES.filter((r) => r <= 1.5) : RATES.slice());
const here = () => { try { return ratesFor(navigator.userAgent || '', navigator.maxTouchPoints || 0); } catch (e) { return RATES.slice(); } };
// A stored speed this device does not offer comes down to the fastest it does (a 2x saved on a desktop, read on an iPhone: 1.5x).
export const fitRate = (v, rates) => { const r = Number(v); if (rates.includes(r)) return r; if (RATES.includes(r)) return Math.max(...rates.filter((x) => x <= r)); return 1; };
export function createNarration({ audio, store, key, config, onChange = () => {}, rates = here() }) {
  const cfg = narrationOf(config);
  // The voice: the story's own, or (while the samples are being heard) one asked for by the address, ?voice=<id>,
  // kept for this tab only. ?voice=0 forgets it.
  let voice = cfg ? cfg.voice : '';
  if (cfg) {
    try {
      const q = new URLSearchParams(location.search).get('voice'), k = `${key('voice')}-tab`;
      if (q === '0') sessionStorage.removeItem(k);
      else if (q && cfg.voices[q]) sessionStorage.setItem(k, q);
      const t = sessionStorage.getItem(k); if (t && cfg.voices[t]) voice = t;
    } catch (e) { /* no storage: the story's own voice */ }
  }
  const base = cfg ? cfg.base : '';
  const lists = new Map();   // chapter -> manifest | 'loading' | null
  // On unless the reader turned it off (a story with a voice reads by default).
  let wanted = store.get(key('narration')) !== 'off';
  let now = null, line = [], lineTimer = 0, gen = 0, loading = false, playing = false;
  let rate = fitRate(store.get(key('narration-speed')), rates), midLine = false;
  const gapMs = () => Math.round(GAP_MS / rate);
  // The voice's handle as the screen holds it (main.js reads at(), dur, ended): it points at the clip playing now, so a
  // new speed can say the same line again (restart()) without the screen losing its place.
  const held = (inner, clip, buf) => { const w = { inner, clip, buf, get media() { return !!w.inner.media; }, get dur() { return w.inner.dur; }, get ended() { return w.inner.ended; }, at() { return w.inner.at(); } }; return w; };
  const seen = { spoken: 0, late: 0, missing: [], restarts: 0 };
  function list(ch) {
    if (!voice || !audio.isUnlocked()) return null;   // nothing of the sound's is fetched before the first tap (A11)
    if (!lists.has(ch)) {
      lists.set(ch, 'loading');
      fetch(base + manifestPath(voice, ch)).then((r) => (r.ok ? r.json() : null)).then((j) => { lists.set(ch, j && j.clips ? j : null); onChange(); }).catch(() => lists.set(ch, null));
    }
    const l = lists.get(ch); return l && l !== 'loading' ? l : null;
  }
  const any = () => !!voice;
  const on = () => any() && wanted && !audio.isMuted();
  const ready = (ch) => on() && !!list(ch);
  // The chapter's manifest is still on its way (it is fetched at the first screen read after the first tap): the
  // page holds the first paragraph for it, LOAD_MS at most.
  const pending = (ch) => on() && audio.isUnlocked() && (list(ch), lists.get(ch) === 'loading');
  function clipFor(ch, raw) {
    if (!on()) return null; const l = list(ch); if (!l) return null;
    const k = narrKey(raw); const c = k && l.clips[k];
    return c ? { url: base + clipPath(voice, ch, k), ms: c.ms, key: k } : null;
  }
  const warm = (clips) => { for (const c of clips) if (c) audio.clip(c.url); };
  const tell = (v) => { if (v !== playing) { playing = v; onChange(); } };
  // Start one clip. Resolves when it is playing (a handle) or with null when it could not be had in time.
  function speak(clip) {
    const my = ++gen; running = -1; clearTimeout(lineTimer); line = []; loading = true;
    return Promise.race([audio.clip(clip.url), new Promise((r) => setTimeout(() => r(null), LOAD_MS))]).then((buf) => {
      if (my === gen) loading = false;
      if (my !== gen || !on()) return null;
      if (!buf) { seen.late++; return null; }
      const h = audio.say(buf, { url: clip.url, rate }); now = h ? held(h, clip, buf) : null; if (now) { seen.spoken++; tell(true); watch(now, my); }
      return now;
    });
  }
  // When the last clip of a screen ends, the seat is told the voice is quiet.
  function watch(h, my) { const tick = () => { if (my !== gen) return; if (!h.ended) { setTimeout(tick, 200); return; } if (!line.length && now === h) tell(false); }; setTimeout(tick, 200); }
  // The words were all put up at once (the reader tapped, or motion is reduced): the voice reads the rest of the
  // screen all the same, in order, until the reader moves on.
  let running = -1;   // the gen a queue is running for
  function queue(clips) { line = clips.filter(Boolean); run(); }
  // One more after what is being said and what is queued: a choice's question, after the passage above it.
  function add(clip) { if (!clip) return; line.push(clip); run(); }
  function run() {
    const my = gen; if (running === my) return; running = my;
    const next = () => {
      if (my !== gen) return;
      if (loading || (now && !now.ended)) { lineTimer = setTimeout(next, 120); return; }
      const c = line.shift(); if (!c) { running = -1; tell(false); return; }
      Promise.race([audio.clip(c.url), new Promise((r) => setTimeout(() => r(null), LOAD_MS))]).then((buf) => {
        if (my !== gen || !on()) return;
        const h = buf ? audio.say(buf, { url: c.url, rate }) : null; now = h ? held(h, c, buf) : null;
        if (now) { seen.spoken++; tell(true); } else seen.late++;
        lineTimer = setTimeout(next, now ? now.dur * 1000 + gapMs() : 0);
      });
    };
    lineTimer = setTimeout(next, now && !now.ended ? 120 : 0);
  }
  function stop() { midLine = false; gen++; running = -1; loading = false; clearTimeout(lineTimer); line = []; now = null; audio.hush(); tell(false); }
  // What is still to be said of the clip playing and those queued, in real time at the voice's speed.
  const remainingMs = () => { if (!on()) return 0; let ms = now && !now.ended ? Math.max(0, now.dur * 1000 - now.at() * 1000) : 0; for (const c of line) ms += (c.ms + GAP_MS) / rate; return Math.round(ms); };
  return {
    any, on, ready, pending, clipFor, LOAD_MS, warm, speak, queue, add, stop, GAP_MS, gapMs, remainingMs,
    rate: () => rate, rates: () => rates.slice(),
    setRate(v) { const was = rate; rate = fitRate(v, rates); store.set(key('narration-speed'), rate); if (rate !== was) { midLine = !!(now && !now.ended); if (audio.resetVoice) audio.resetVoice(); } onChange(); },
    // A new speed mid-line: the line playing now is said again from its start at the speed set now (switching speed never
    // leaves the voice silent). Nothing playing: the next line takes the speed.
    // (resetVoice may already have hushed a line playing on the <audio> element: midLine says it was playing when the
    // speed changed, so it is said again all the same; outside review 2026-12-04, M1.)
    restart() { const was = midLine; midLine = false; if (!on() || !now || (now.ended && !was) || !now.buf || !now.clip) return false; const h = audio.say(now.buf, { url: now.clip.url, rate }); if (!h) return false; now.inner = h; seen.restarts++; return true; },
    voice: () => voice, label: () => (voice && cfg.voices[voice] && cfg.voices[voice].label) || '',
    wanted: () => wanted,
    setWanted(v) { wanted = !!v; store.set(key('narration'), wanted ? 'on' : 'off'); if (!wanted) stop(); onChange(); },
    missing: (raw) => { if (seen.missing.length < 50) seen.missing.push(String(raw).slice(0, 80)); },
    playing: () => playing,
    state: () => ({ any: any(), on: on(), wanted, voice, rate, rates: rates.slice(), restarts: seen.restarts, drops: audio.voiceDrops ? audio.voiceDrops() : 0, slow: !!(audio.voiceSlow && audio.voiceSlow()), media: !!(now && now.media && !now.ended), remaining: remainingMs(), speaking: !!(now && !now.ended), playing, queued: line.length, spoken: seen.spoken, late: seen.late, missing: seen.missing.slice(), at: now && !now.ended ? Math.round(now.at() * 1000) : null, ms: now && !now.ended ? Math.round(now.dur * 1000) : null, lists: [...lists.entries()].map(([k, v]) => `${k}:${v && v !== 'loading' ? Object.keys(v.clips).length : v}`) }),
  };
}
