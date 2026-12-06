// Sound. Made in the browser with the Web Audio API: a low hum, a slow chord, and a few short sounds (tick, pick,
// the countdown's beat, a chime at a chapter's end, an impact, a snap, a rumble). Recorded beds, when a story lists
// them in content/shared/sounds.json, play under a scene's sound kind; the hum plays until one has loaded, and if it
// never does. Nothing is fetched before the first tap, or with sound off, or with data saver on. A screen may turn
// layers up and down (mood:<name>) or change the bed mid-scene (bed:<kind>), always with long crossfades.
//
// The light pass (2026-11-16: "light on sound"). Three small things on top of the beds, all quiet:
//   cues    short recordings played once (sounds.json "cues": { "<name>": { "file", "gain" } }). play('<name>') plays
//           the recording when the story lists one, and the built-in sound of that name otherwise.
//   stirs   now and then, under a scene's sound kind, one cue at a random moment (sounds.json "stirs": { "<kind>":
//           [{ "cue", "every": [from, to] seconds, "gain", "first" }] }): far thunder in the storm, a horse out in the
//           field, the dog. Never before the first tap, never with sound off, never in a hidden tab.
//   volume  the reader's own level (setVolume 0..1), beside sound on and off. Both are kept by the page.
//
// Narration (0.0.20; from a sister game's playtest: "the sound is louder than the voice when narration is on").
// Three paths into one output:
//   beds    the recorded beds, the hum, the chord and the stirs: the sound of the place. While the voice speaks they
//           step well back (DUCK.bed, on top of DUCK.sounds).
//   sounds  the cues and the small games' sounds (the latch, a tick, the whistle): they step back less (DUCK.sounds),
//           so a moment still lands under the voice.
//   voice   the narration (engine/ui/narration.js), never ducked, with a volume of its own (setVoiceVolume).
// "Music volume" (setVolume) is the beds and the sounds; "Voice volume" is the voice. Sound off is all of it.
// The ducking eases in over about a quarter of a second and back out over about two, and holds through the short gap
// between two paragraphs, so the bed does not pump.
// Nothing here makes a sound, opens an audio context or fetches a file until the reader's first tap (unlock()).
export const DUCK = { bed: 0.4, sounds: 0.55, attack: 0.08, release: 0.6, holdMs: 900 };
export function createAudio() {
  let ctx = null, master = null, muted = false, volume = 1, dest = null;
  let bedBus = null, duckSounds = null, voiceOut = null, voiceVolume = 1;
  const voiceLevel = () => (muted ? 0 : voiceVolume);
  let unlocked = false, wantHum = false, wantChord = false;   // unlocked: the reader has tapped (or pressed a key); until then there is no audio context at all
  const level = () => (muted ? 0 : 0.9 * volume);
  let hum = null, chord = null;
  let noiseBuf = null;
  // Let go of the sound (0.0.30, from a Storm Night play: at the end screen the music kept the earbuds and there was no
  // mute in reach). release() fades everything out, then suspends the context and clears the media session, so the
  // phone's lock screen and the earbuds are let go. The next sound the story asks for (the next chapter, a side trip,
  // a tap that plays a sound) takes them back.
  let released = false, releaseTimer = 0;
  // The media session: the lock screen and an earbud's tap pause and play the story's sound with one press (the same
  // switch as the sound button: onRemote(off) is told, so the page keeps its button and the reader's choice in step).
  let onRemote = () => {}, sessionTitle = '';
  function mediaSession(on) {
    const ms = typeof navigator !== 'undefined' && navigator.mediaSession; if (!ms) return;
    try {
      if (!on) { ms.playbackState = 'none'; ms.metadata = null; for (const a of ['play', 'pause', 'stop']) ms.setActionHandler(a, null); return; }
      if (typeof MediaMetadata !== 'undefined') ms.metadata = new MediaMetadata({ title: sessionTitle || 'The story', artist: 'Every Road' });
      ms.setActionHandler('pause', () => onRemote(true)); ms.setActionHandler('stop', () => onRemote(true)); ms.setActionHandler('play', () => onRemote(false));
      ms.playbackState = muted ? 'paused' : 'playing';
    } catch (e) { /* a browser without part of it: the sound button still works */ }
  }

  function ensure() {
    if (!unlocked) return false;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = level(); dest = master;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 5;
      duckSounds = ctx.createGain(); bedBus = ctx.createGain();
      bedBus.connect(master); master.connect(duckSounds); duckSounds.connect(comp); comp.connect(ctx.destination);
      voiceOut = ctx.createGain(); voiceOut.gain.value = voiceLevel(); voiceOut.connect(comp);
      // 4 s of brown noise, reused everywhere
      const len = ctx.sampleRate * 4;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    if (released) {
      // Let go: nothing sounds (a tick from the seat's window, a stir) until the story asks again (wake). A tap still
      // answers (the kids edition's K7: every tap answers, an end card too): a sound asked for by a press plays, and the
      // sound is let go again a moment later; the earbuds and the lock screen are not taken back (no media session).
      if (!tapping()) return false;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      clearTimeout(releaseTimer); releaseTimer = setTimeout(() => { if (released && ctx) { ctx.suspend().catch(() => {}); mediaSession(false); } }, 1500);   // (the release's own end too: this timer replaced it)
      return true;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  // A press is happening now (the browser's own word for it: transient user activation). Where a browser cannot say,
  // a sound while let go stays silent, as before.
  const tapping = () => { try { return !!(navigator.userActivation && navigator.userActivation.isActive); } catch (e) { return false; } };
  // The story asks for sound again (a scene's bed, its hum or chord, the voice, the reader's tap that turns sound on):
  // the sound takes the earbuds and the lock screen back.
  function wake() { if (!released) return; released = false; clearTimeout(releaseTimer); mediaSession(true); if (ctx && ctx.state === 'suspended' && !muted) ctx.resume().catch(() => {}); }
  function release(fadeS = 2) {
    if (!ctx || released) return;
    setHum(false); setChord(false);   // (first: they ask ensure(), which would take the sound back)
    released = true;
    stopStirs(); hush(Math.min(fadeS, 0.6)); bedKind = ''; moodName = ''; moodLv = null;
    for (const name of [...live.keys()]) stopBed(name, fadeS / 3);
    clearTimeout(releaseTimer); releaseTimer = setTimeout(() => { if (released && ctx) { ctx.suspend().catch(() => {}); mediaSession(false); } }, fadeS * 1000 + 200);
  }

  const now = () => ctx.currentTime;
  function noise(loop = true) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s; }
  function env(g, t0, peak, attack, decay) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  // The hum: low filtered noise and two soft tones a phone speaker can still carry.
  function setHum(on) {
    wantHum = !!on; if (on) { wantChord = false; wake(); }
    if (!ensure()) return;
    const t = now();
    if (on) {
      setChord(false);
      if (hum) { hum.out.gain.cancelScheduledValues(t); hum.out.gain.setTargetAtTime(live.size ? 0.0001 : 1, t, 0.8); return; }
      const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(bedBus);
      const n = noise(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
      const ng = ctx.createGain(); ng.gain.value = 0.5; n.connect(lp); lp.connect(ng); ng.connect(out); n.start();
      const oscs = [[55, 'sine', 0.10], [110, 'triangle', 0.028]].map(([f, type, g]) => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = f;
        const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(out); o.start(); return o;
      });
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.12;
      lfo.connect(lg); lg.connect(ng.gain); lfo.start();
      hum = { out, nodes: [n, lfo, ...oscs] };
      out.gain.setTargetAtTime(1, t, 1.2);
    } else {
      if (hum) { hum.out.gain.cancelScheduledValues(t); hum.out.gain.setTargetAtTime(0.0001, t, 0.05); }
      setChord(false);
    }
  }

  // The chord: slow and warm, for dreams, memories and wonder. Detuned pairs beat against each other, which tires
  // the ear after a while, so it stays low.
  function setChord(on) {
    wantChord = !!on; if (on) wake();
    if (!ctx) { if (!on) return; if (!ensure()) return; }
    const t = now();
    if (on) {
      if (hum) hum.out.gain.setTargetAtTime(0.0001, t, 0.6);
      if (chord) { chord.out.gain.cancelScheduledValues(t); chord.out.gain.setTargetAtTime(1, t, 1.6); return; }
      const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(bedBus);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(out);
      const nodes = [];
      for (const f of [110, 220, 329.63, 554.37]) for (const det of [-5, 6]) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det;
        const g = ctx.createGain(); g.gain.value = f < 200 ? 0.07 : 0.03; o.connect(g); g.connect(lp); o.start(); nodes.push(o);
      }
      chord = { out, nodes };
      out.gain.setTargetAtTime(1, t, 1.6);
    } else if (chord) {
      const d = chord; chord = null;
      d.out.gain.setTargetAtTime(0.0001, t, 0.5);
      setTimeout(() => { d.nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); d.out.disconnect(); }, 2500);
    }
  }

  const sfx = {
    tick() {
      const t = now(); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 1250;
      const g = ctx.createGain(); env(g, t, 0.045, 0.002, 0.035); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.08);
    },
    pick() {
      const t = now(); const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.09);
      const g = ctx.createGain(); env(g, t, 0.12, 0.003, 0.12); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.2);
    },
    beat() { // the countdown's pulse
      const t = now(); const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
      const g = ctx.createGain(); env(g, t, 0.5, 0.004, 0.16); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.25);
    },
    chime() { // a chapter's end: four rising notes that ring
      const t = now();
      [329.63, 493.88, 659.25, 987.77].forEach((f, i) => {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = ctx.createGain(); env(g, t + i * 0.12, 0.085, 0.008, 1.5); o.connect(g); g.connect(dest); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 1.7);
      });
    },
    snap() { // something giving way: a dry crack, then nothing
      const t = now();
      const n = noise(false); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
      const g = ctx.createGain(); env(g, t, 0.9, 0.001, 0.07); n.connect(hp); hp.connect(g); g.connect(dest); n.start(t, Math.random() * 2); n.stop(t + 0.15);
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.16);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
      const og = ctx.createGain(); env(og, t, 0.35, 0.002, 0.18); o.connect(lp); lp.connect(og); og.connect(dest); o.start(t); o.stop(t + 0.3);
    },
    impact() { // a heavy hit, then a long settling rumble
      const t = now();
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(34, t + 0.7);
      const og = ctx.createGain(); env(og, t, 1.0, 0.004, 0.9); o.connect(og); og.connect(dest); o.start(t); o.stop(t + 1.1);
      const n = noise(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(140, t + 2.6);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.6, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2);
      n.connect(lp); lp.connect(g); g.connect(dest); n.start(t, Math.random() * 2); n.stop(t + 4.4);
    },
    thud() { // something heavy dropping into place: a short low knock in wet ground
      const t = now(); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
      const g = ctx.createGain(); env(g, t, 0.9, 0.003, 0.3); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.4);
      const n = noise(false); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      const ng = ctx.createGain(); env(ng, t, 0.5, 0.002, 0.12); n.connect(lp); lp.connect(ng); ng.connect(dest); n.start(t, Math.random() * 2); n.stop(t + 0.2);
    },
    hoof() { // a soft hoof on wet grass: two dull knocks
      const t = now();
      [0, 0.11].forEach((d, i) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(i ? 150 : 180, t + d); o.frequency.exponentialRampToValueAtTime(70, t + d + 0.08); const g = ctx.createGain(); env(g, t + d, 0.32, 0.002, 0.09); o.connect(g); g.connect(dest); o.start(t + d); o.stop(t + d + 0.14); });
    },
    miss() { // something did not take: a soft dull bump, never a buzzer
      const t = now(); const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.18);
      const g = ctx.createGain(); env(g, t, 0.22, 0.004, 0.2); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.3);
    },
    twang() { // a wire pulled tight
      const t = now(); const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.06); o.frequency.exponentialRampToValueAtTime(470, t + 0.5);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
      const g = ctx.createGain(); env(g, t, 0.25, 0.004, 0.55); o.connect(bp); bp.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.7);
    },
    gust() { // a shove of wind: a swell of noise that falls away
      const t = now(); const n = noise(false); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.5); bp.frequency.exponentialRampToValueAtTime(250, t + 1.3);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      n.connect(bp); bp.connect(g); g.connect(dest); n.start(t, Math.random() * 2); n.stop(t + 1.5);
    },
    rumble() { // something very large shifting, far off: a slow swell, no impact
      const t = now();
      [[31, 0.55], [47, 0.4], [62, 0.28]].forEach(([f, peak]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 5);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + 5.2);
      });
    },
      thunder() { // far thunder: a long low roll that swells a few times and dies away; no crack
      const t = now(); const n = noise(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4;
      lp.frequency.setValueAtTime(240 + Math.random() * 80, t); lp.frequency.exponentialRampToValueAtTime(80, t + 5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
      let at = t; for (const [dt, v] of [[0.3, 1.5], [0.6, 0.55], [0.5, 1.1 + Math.random() * 0.4], [0.9, 0.45], [0.7, 0.8], [1.1, 0.25], [1.9, 0.0001]]) { at += dt; g.gain.exponentialRampToValueAtTime(v, at); }
      n.connect(lp); lp.connect(g); g.connect(dest); n.start(t, Math.random() * 2); n.stop(at + 0.2);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(52, t); o.frequency.exponentialRampToValueAtTime(34, t + 4);
      const og = ctx.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.5, t + 0.4); og.gain.exponentialRampToValueAtTime(0.0001, t + 4.5); o.connect(og); og.connect(dest); o.start(t); o.stop(t + 4.7);
    },
    latch() { // a gate latch dropping home: two small iron knocks and the wood behind them
      const t = now();
      [0, 0.085].forEach((d, i) => { const n = noise(false); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = i ? 2100 : 2900; bp.Q.value = 9; const g = ctx.createGain(); env(g, t + d, i ? 0.9 : 0.6, 0.001, 0.07); n.connect(bp); bp.connect(g); g.connect(dest); n.start(t + d, Math.random() * 2); n.stop(t + d + 0.12); });
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t + 0.085); o.frequency.exponentialRampToValueAtTime(78, t + 0.2); const og = ctx.createGain(); env(og, t + 0.085, 0.6, 0.002, 0.16); o.connect(og); og.connect(dest); o.start(t + 0.08); o.stop(t + 0.32);
    },
    chain() { // a chain looped round a post: a handful of small iron ticks
      const t = now();
      for (let i = 0; i < 7; i++) { const d = i * 0.07 + Math.random() * 0.04; const n = noise(false); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600 + Math.random() * 2600; bp.Q.value = 12; const g = ctx.createGain(); env(g, t + d, 0.35 + Math.random() * 0.3, 0.001, 0.04); n.connect(bp); bp.connect(g); g.connect(dest); n.start(t + d, Math.random() * 3); n.stop(t + d + 0.08); }
    },
    squelch() { // a boot, or a post, coming out of wet mud
      const t = now(); const n = noise(false); const lp = ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.Q.value = 1.6;
      lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(900, t + 0.12); lp.frequency.exponentialRampToValueAtTime(220, t + 0.3);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34); n.connect(lp); lp.connect(g); g.connect(dest); n.start(t, Math.random() * 2); n.stop(t + 0.4);
    },
    ting() { // a wire touched tight: a small clear note
      const t = now();
      [[1320, 0.1], [1985, 0.045]].forEach(([f, v]) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = ctx.createGain(); env(g, t, v, 0.003, 0.5); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.6); });
    },
    flurry() { // a few animals moving off together: hooves on wet grass
      const t = now();
      for (let i = 0; i < 7; i++) { const d = i * 0.13 + Math.random() * 0.06; const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140 + Math.random() * 60, t + d); o.frequency.exponentialRampToValueAtTime(64, t + d + 0.08); const g = ctx.createGain(); env(g, t + d, 0.2 + Math.random() * 0.14, 0.002, 0.09); o.connect(g); g.connect(dest); o.start(t + d); o.stop(t + d + 0.14); }
    },
    dawn() { // first light: two soft notes that open and ring
      const t = now();
      [[392, 0], [587.33, 0.5], [783.99, 1.1]].forEach(([f, d]) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.06, t + d + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 2.8); o.connect(g); g.connect(dest); o.start(t + d); o.stop(t + d + 3); });
    },
    drip() { // one drop off a roof into a puddle
      const t = now(); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(700 + Math.random() * 500, t); o.frequency.exponentialRampToValueAtTime(1900, t + 0.05);
      const g = ctx.createGain(); env(g, t, 0.07, 0.002, 0.07); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.12);
    },
    // ── The kids edition's sounds (docs/KIDS.md, K7): soft, round and short, never a buzzer ──
    pop() { // any button: a small round bubble
      const t = now(); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(790, t + 0.07);
      const g = ctx.createGain(); env(g, t, 0.17, 0.004, 0.11); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.18);
    },
    boop() { // Back: the same bubble going down
      const t = now(); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(310, t + 0.11);
      const g = ctx.createGain(); env(g, t, 0.17, 0.004, 0.14); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.22);
    },
    twinkle(note = 0) { // a tap on the picture: a bell note, one of eight on a happy scale, by where the finger landed
      const t = now(), f = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51][((Math.round(note) % 8) + 8) % 8];
      [[f, 0.13], [f * 2, 0.04], [f * 3.01, 0.015]].forEach(([hz, v]) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz; const g = ctx.createGain(); env(g, t, v, 0.004, 0.75); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.85); });
    },
    sparkle() { // a little celebration: four small bells running up
      const t = now();
      [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = ctx.createGain(); env(g, t + i * 0.07, 0.1, 0.004, 0.55); o.connect(g); g.connect(dest); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.65); });
    },
    tada() { // the end of the book: a few notes up, then a warm chord that rings
      const t = now();
      [[392, 0], [523.25, 0.11], [659.25, 0.22]].forEach(([f, d]) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = ctx.createGain(); env(g, t + d, 0.1, 0.006, 0.3); o.connect(g); g.connect(dest); o.start(t + d); o.stop(t + d + 0.4); });
      [523.25, 659.25, 783.99, 1046.5].forEach((f) => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; const g = ctx.createGain(); env(g, t + 0.36, 0.07, 0.012, 1.8); o.connect(g); g.connect(dest); o.start(t + 0.36); o.stop(t + 2.3); });
    },
    plink() { // a water drop: two small round notes, the second lower
      const t = now();
      [[880, 1320, 0], [660, 990, 0.2]].forEach(([a, b, d]) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(a, t + d); o.frequency.exponentialRampToValueAtTime(b, t + d + 0.05); const g = ctx.createGain(); env(g, t + d, 0.1, 0.003, 0.22); o.connect(g); g.connect(dest); o.start(t + d); o.stop(t + d + 0.3); });
    },
    crunch() { // soft snow underfoot: three quick dry crunches
      const t = now();
      [0, 0.09, 0.19].forEach((d) => { const n = noise(false); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400 + Math.random() * 1400; bp.Q.value = 1.2; const g = ctx.createGain(); env(g, t + d, 0.5, 0.002, 0.06); n.connect(bp); bp.connect(g); g.connect(dest); n.start(t + d, Math.random() * 3); n.stop(t + d + 0.1); });
    },
    swish() { // a small wave on sand: a soft swell that slides back out
      const t = now(); const n = noise(false); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.6;
      bp.frequency.setValueAtTime(420, t); bp.frequency.exponentialRampToValueAtTime(1100, t + 0.55); bp.frequency.exponentialRampToValueAtTime(380, t + 1.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      n.connect(bp); bp.connect(g); g.connect(dest); n.start(t, Math.random() * 2); n.stop(t + 1.7);
    },
    rustle() { // leaves in the dark: a run of tiny dry rustles
      const t = now();
      for (let i = 0; i < 9; i++) { const d = i * 0.06 + Math.random() * 0.04; const n = noise(false); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3800 + Math.random() * 2600; bp.Q.value = 2; const g = ctx.createGain(); env(g, t + d, 0.18 + Math.random() * 0.2, 0.004, 0.05); n.connect(bp); bp.connect(g); g.connect(dest); n.start(t + d, Math.random() * 3); n.stop(t + d + 0.09); }
    },
    snore() { // a big sleeper: a low rattle in, a softer one out
      const t = now();
      [[0, 0.5, 70], [0.75, 0.9, 58]].forEach(([d, len, hz]) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz, t + d); o.frequency.exponentialRampToValueAtTime(hz * 0.8, t + d + len);
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
        const lfo = ctx.createOscillator(); lfo.frequency.value = 26; const lg = ctx.createGain(); lg.gain.value = 0.35; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.5, t + d + len * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
        lfo.connect(lg); lg.connect(g.gain); o.connect(lp); lp.connect(g); g.connect(dest); o.start(t + d); lfo.start(t + d); o.stop(t + d + len + 0.05); lfo.stop(t + d + len + 0.05);
      });
    },
  };

  // ── Recorded beds ──
  // Each bed is one short loop. It is played as overlapping passes that fade into each other (equal power), so the
  // join never depends on how exactly a browser decodes the file's first and last few milliseconds.
  let bedCfg = null, bedBase = '', bedPicks = {}, bedKind = '', warmTimer = 0;
  // Mood layers (UX rule A6): a screen's mood:<name> sets each named bed to a level (sounds.json "moods"), with long
  // crossfades (moodFade seconds, 3 by default). A layer is never restarted: one at level 0 keeps running silently,
  // so a piece runs unbroken while its layers rise and fall. mood:off hands the sound back to the scene's kind.
  // A bed change mid-scene (bed:<kind>, rule A8) swaps the scene's kind with the same long crossfade, for a story
  // told inside a scene or a flashback; bed:back returns to the kind the scene set. A new fx sound kind ends both.
  let moodName = '', moodLv = null, bedOver = '';
  const bufs = new Map();   // bed name -> Promise<AudioBuffer|null>
  const live = new Map();   // bed name -> { out, timer, on }
  const PAD = 0.12, XF = 1.6;
  const curve = (up) => { const n = 33, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1); c[i] = up ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2); } return c; };
  function beds(cfg, base, picks) { bedCfg = cfg; bedBase = base || ''; bedPicks = picks || {}; }
  const lean = () => { const c = navigator.connection; return !!(c && c.saveData); };   // data saver: keep to the generated sound
  function load(name) {
    if (bufs.has(name)) return bufs.get(name);
    const file = bedPicks[name] || bedCfg.beds[name].file;
    const one = (ext) => fetch(`${bedBase}${file}.${ext}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)));
    const p = one('m4a').catch(() => one('mp3')).catch(() => null);
    bufs.set(name, p); return p;
  }
  // The level a bed should play at now: its own gain, the kind's level, and the mood's level for it.
  const kindNow = () => bedOver || bedKind;
  const moodFade = () => Math.max(0.5, Math.min(8, Number(bedCfg && bedCfg.moodFade) || 3));
  function levelOf(name) {
    const b = bedCfg.beds[name]; if (!b) return 0;
    const inKind = (bedCfg.kinds[kindNow()] || []).includes(name);
    const k = (bedCfg.kindGain && bedCfg.kindGain[kindNow()]) || 1;
    if (moodLv && name in moodLv) return b.gain * k * Math.max(0, Math.min(1, Number(moodLv[name]) || 0));
    return inKind ? b.gain * k : 0;
  }
  const wanted = () => { const w = new Set(bedCfg.kinds[kindNow()] || []); if (moodLv) for (const n of Object.keys(moodLv)) if (bedCfg.beds[n]) w.add(n); return w; };
  // setTargetAtTime reaches about 95% in three time constants: a fade of F seconds is a constant of F / 3.
  function retarget(fadeS) {
    const want = wanted();
    for (const name of [...live.keys()]) if (!want.has(name)) stopBed(name, fadeS / 3);
    for (const name of want) { const L = live.get(name); if (L) { L.out.gain.cancelScheduledValues(now()); L.out.gain.setTargetAtTime(Math.max(0.0001, levelOf(name)), now(), fadeS / 3); } }
    if (muted || lean() || !ensure()) return;
    for (const name of want) {
      if (live.has(name)) continue;
      const k0 = kindNow(), m0 = moodName;
      load(name).then((buf) => { if (!buf || kindNow() !== k0 || moodName !== m0 || live.has(name) || muted) return; startBed(name, buf, fadeS / 3); yieldSynth(); });
    }
    yieldSynth();
  }
  function mood(name) {
    if (!bedCfg) return;
    const m = name && name !== 'off' && bedCfg.moods ? bedCfg.moods[name] : null;
    moodName = m ? name : ''; moodLv = m ? (m.levels || m) : null;
    retarget(Number(m && m.fade) || moodFade());
  }
  function bedChange(kind) {
    if (!bedCfg) return;
    bedOver = kind && kind !== 'back' ? kind : '';
    retarget(moodFade()); setStirs();
  }
  function startBed(name, buf, tc = null) {
    const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(bedBus);
    const L = { out, timer: 0, on: true }; const len = buf.duration - 2 * PAD;
    const pass = (t0) => {
      if (!L.on) return;
      if (ctx.state !== 'running') { L.timer = setTimeout(() => pass(Math.max(t0, ctx.currentTime + 0.05)), 1000); return; }   // tab hidden: wait
      const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); g.gain.value = 0;
      g.gain.setValueCurveAtTime(curve(true), t0, XF); g.gain.setValueCurveAtTime(curve(false), t0 + len - XF, XF);
      s.connect(g); g.connect(out); s.start(t0, PAD, len); s.onended = () => g.disconnect();
      const next = t0 + len - XF; L.timer = setTimeout(() => pass(next), Math.max(0, (next - ctx.currentTime - 0.6) * 1000));
    };
    pass(ctx.currentTime + 0.05);
    // A kind of place may play a bed lower than usual and bring it in slowly (sounds.json: kindGain, kindFade).
    const fade = tc !== null ? tc : (bedCfg.kindFade && bedCfg.kindFade[kindNow()]) || 0.9;
    out.gain.setTargetAtTime(Math.max(0.0001, levelOf(name)), ctx.currentTime, fade);
    live.set(name, L);
  }
  function stopBed(name, tc = 0.4) {
    const L = live.get(name); if (!L) return; live.delete(name); L.on = false; clearTimeout(L.timer);
    L.out.gain.cancelScheduledValues(now()); L.out.gain.setTargetAtTime(0.0001, now(), tc);
    setTimeout(() => { try { L.out.disconnect(); } catch (e) {} }, Math.max(2600, tc * 6000));
  }
  // The generated hum gives way once a recording is playing.
  function yieldSynth() { if (hum && live.size) { hum.out.gain.cancelScheduledValues(now()); hum.out.gain.setTargetAtTime(0.0001, now(), 0.8); } }
  function bed(kind) {
    if (!bedCfg || !bedCfg.kinds) return;
    if (kind) wake();
    const changed = kind !== bedKind; bedKind = kind;
    if (changed) { moodName = ''; moodLv = null; bedOver = ''; }   // a new scene sound ends a mood and a bed change
    // A bed that stays on into a kind with its own level moves to that level.
    retarget(changed ? ((bedCfg.kindFade && bedCfg.kindFade[kind]) || 0.9) * 3 : 1.2);
    // After the first scene has its sound, fetch the others one at a time, so a scene change does not wait.
    setStirs();
    if (!warmTimer && !muted && !lean() && ctx) warmTimer = setTimeout(async () => { for (const name of Object.keys(bedCfg.beds || {})) { if (muted) break; await load(name); await new Promise((r) => setTimeout(r, 1500)); } }, 6000);
  }
  const bedState = () => ({ ctx: ctx ? ctx.state : 'none', unlocked, muted, volume, stirs: { kind: stirKind, waiting: stirTimers.length, done: counts.stirred }, played: counts.played, asked: counts.asked, kind: bedKind, bed: bedOver, mood: moodName, playing: [...live.keys()], loaded: [...bufs.keys()], levels: Object.fromEntries([...live.keys()].map((n) => [n, Math.round(levelOf(n) * 1000) / 1000])) });

  // ── Cues and stirs ──
  // A cue is a short recording played once. A sound's own level for one play goes through a bus of its own.
  const cueOf = (name) => (bedCfg && bedCfg.cues && bedCfg.cues[name]) || null;
  const counts = { played: 0, stirred: 0, asked: 0 };
  function bus(gain, to = master) { const g = ctx.createGain(); g.gain.value = gain; g.connect(to); setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 9000); return g; }
  function loadCue(name) {
    const key = `cue:${name}`; if (bufs.has(key)) return bufs.get(key);
    const file = cueOf(name).file;
    const one = (ext) => fetch(`${bedBase}${file}.${ext}`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej)));
    const p = one('m4a').catch(() => one('mp3')).catch(() => null);
    bufs.set(key, p); return p;
  }
  // gain: this play's own level (a stir is quieter than the same sound on a big moment).
  // bed: a stir, part of the place's sound (it steps back with the beds under the voice).
  function play(name, { gain = 1, bed = false, note = 0 } = {}) {
    counts.asked++;   // every ask, heard or not (a recording is counted as played only once it is in): the kids edition's "every tap answers" looks here
    if (muted || !ensure()) return;
    const c = cueOf(name);
    if (c && !lean()) {   // a recording: played when it is in (the first time it is fetched, a moment late); with none, the built-in sound of that name
      const t0 = Date.now();
      loadCue(name).then((buf) => {
        if (muted || !ctx) return;
        if (!buf || Date.now() - t0 > 1500) { if (!buf) synth(name, gain, bed); return; }
        try { const src = ctx.createBufferSource(); src.buffer = buf; src.connect(bus((Number(c.gain) || 1) * gain, bed ? bedBus : master)); src.start(); counts.played++; } catch (e) { console.error('sound failed:', name, e && e.message); }
      });
      return;
    }
    synth(name, gain, bed, note);
  }
  function synth(name, gain, bed = false, note = 0) {
    if (!sfx[name]) return;
    try { dest = gain === 1 && !bed ? master : bus(gain, bed ? bedBus : master); sfx[name](note); counts.played++; } catch (e) { console.error('sound failed:', name, e && e.message); } finally { dest = master; }
  }
  // Stirs: under the scene's sound kind (or the bed it changed to), each listed cue comes round at a random moment in
  // its own range of seconds. One timer for each; all of them end when the kind changes, and none runs with sound off.
  let stirTimers = [], stirKind = '';
  const stirsOf = (kind) => (bedCfg && bedCfg.stirs && Array.isArray(bedCfg.stirs[kind]) ? bedCfg.stirs[kind] : []);
  function stopStirs() { for (const t of stirTimers) clearTimeout(t); stirTimers = []; stirKind = ''; }
  function setStirs() {
    const kind = bedCfg ? kindNow() : '';
    if (muted || !ctx) { stopStirs(); return; }
    if (kind === stirKind) return;
    stopStirs(); stirKind = kind;
    for (const st of stirsOf(kind)) {
      const [a, b] = Array.isArray(st.every) ? st.every : [20, 40];
      if (cueOf(st.cue) && !lean()) loadCue(st.cue);   // fetched once the scene has its sound, so the first one is on time
      const arm = (first) => {
        const wait = first && Number.isFinite(st.first) ? st.first : a + Math.random() * Math.max(0, b - a);
        const id = setTimeout(() => {
          stirTimers = stirTimers.filter((x) => x !== id);
          if (stirKind !== kind || muted) return;
          if (!document.hidden && ctx.state === 'running') { play(st.cue, { gain: Number(st.gain) > 0 ? Number(st.gain) : 0.5, bed: true }); counts.stirred++; }
          arm(false);
        }, Math.max(1, wait) * 1000);
        stirTimers.push(id);
      };
      arm(true);
    }
  }
  // Sounds a small game shapes as it goes: voice(name) gives { set(level 0..1), end(how) }. With sound off, or no
  // Web Audio, a handle that does nothing, so a game never has to ask.
  //   whistle   a real whistle: pitch and loudness rise with the level; end('good') snaps it up into the call,
  //             end('lost') lets the wind swallow it (it drops and is gone)
  //   strain    a heavy thing being lifted: a low creak and breath of effort that swell with the level
  const quiet = { set() {}, end() {} };
  // Every handle still sounding, so a screen change can end them all (stopGameSounds): a game torn down mid-press (Back,
  // a jump, a re-play from the agent seat) must not leave its whistle or strain running (2026-11-17).
  const handles = new Set();
  function stopGameSounds() { for (const h of [...handles]) { try { h.end(); } catch (e) { /* already gone */ } } handles.clear(); }
  function voice(name) {
    const h = voice0(name); if (h === quiet) return h;
    const w = { set: (v) => h.set(v), end: (how) => { if (!handles.delete(w)) return; h.end(how); } }; handles.add(w); return w;
  }
  function voice0(name) {
    if (muted || !ensure()) return quiet;
    try {
      const t = now(), out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
      if (name === 'whistle') {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 900;
        const vib = ctx.createOscillator(); vib.frequency.value = 6; const vg = ctx.createGain(); vg.gain.value = 9; vib.connect(vg); vg.connect(o.frequency);
        const n = noise(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9; bp.frequency.value = 1800; const ng = ctx.createGain(); ng.gain.value = 0.05;   // breath
        o.connect(out); n.connect(bp); bp.connect(ng); ng.connect(out); o.start(t); vib.start(t); n.start(t, Math.random() * 2);
        const stop = (at) => { [o, vib, n].forEach((x) => { try { x.stop(at); } catch (e) {} }); };
        return {
          set(v) { const k = now(), x = Math.max(0, Math.min(1, v)); o.frequency.setTargetAtTime(900 + x * 1500, k, 0.03); bp.frequency.setTargetAtTime(1800 + x * 1500, k, 0.03); out.gain.setTargetAtTime(0.02 + x * 0.26, k, 0.04); },
          end(how) {
            const k = now();
            if (how === 'good') { o.frequency.cancelScheduledValues(k); o.frequency.setValueAtTime(o.frequency.value, k); o.frequency.exponentialRampToValueAtTime(2900, k + 0.09); o.frequency.exponentialRampToValueAtTime(2100, k + 0.32); out.gain.cancelScheduledValues(k); out.gain.setValueAtTime(Math.max(0.0002, out.gain.value), k); out.gain.linearRampToValueAtTime(0.32, k + 0.05); out.gain.exponentialRampToValueAtTime(0.0001, k + 0.45); stop(k + 0.5); }
            else { o.frequency.setTargetAtTime(520, k, 0.12); out.gain.cancelScheduledValues(k); out.gain.setValueAtTime(Math.max(0.0002, out.gain.value), k); out.gain.exponentialRampToValueAtTime(0.0001, k + (how === 'lost' ? 0.35 : 0.2)); stop(k + 0.5); }
          },
        };
      }
      if (name === 'strain') {
        const n = noise(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55; const og = ctx.createGain(); og.gain.value = 0.18; const olp = ctx.createBiquadFilter(); olp.type = 'lowpass'; olp.frequency.value = 180;
        n.connect(lp); lp.connect(out); o.connect(olp); olp.connect(og); og.connect(out); n.start(t, Math.random() * 2); o.start(t);
        return {
          set(v) { const k = now(), x = Math.max(0, Math.min(1, v)); out.gain.setTargetAtTime(x * 0.55, k, 0.08); lp.frequency.setTargetAtTime(220 + x * 380, k, 0.08); o.frequency.setTargetAtTime(48 + x * 26, k, 0.1); },
          end() { const k = now(); out.gain.cancelScheduledValues(k); out.gain.setTargetAtTime(0.0001, k, 0.08); [n, o].forEach((x) => { try { x.stop(k + 0.6); } catch (e) {} }); },
        };
      }
    } catch (e) { console.error('sound failed:', name, e && e.message); }
    return quiet;
  }
  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.setTargetAtTime(level(), now(), 0.03);
    if (voiceOut) voiceOut.gain.setTargetAtTime(voiceLevel(), now(), 0.03);
    if (muted) { stopStirs(); hush(0.05); }
    try { if (navigator.mediaSession && !released) navigator.mediaSession.playbackState = muted ? 'paused' : 'playing'; } catch (e) { /* none */ }
    if (!muted && bedKind) bed(bedKind);   // sound turned on mid-scene: fetch its recording now
  }
  // The reader's own level, 0 to 1 (Settings: Quiet, Medium, Full).
  function setVolume(v) { volume = Math.max(0, Math.min(1, Number(v))); if (!Number.isFinite(volume)) volume = 1; if (master) master.gain.setTargetAtTime(level(), now(), 0.05); }
  // The voice's own level, 0 to 1 (Settings: Voice volume).
  function setVoiceVolume(v) { voiceVolume = Math.max(0, Math.min(1, Number(v))); if (!Number.isFinite(voiceVolume)) voiceVolume = 1; if (voiceOut) voiceOut.gain.setTargetAtTime(voiceLevel(), now(), 0.05); }

  // ── Narration clips (engine/ui/narration.js): one spoken paragraph at a time ──
  // clip(url) fetches and decodes once (a promise of an AudioBuffer, or null); say(buffer) plays it on the voice path
  // and ducks the rest; hush() stops it with a short fade (a new screen). Nothing is fetched before the first tap.
  const clips = new Map();
  let saying = null, duckTimer = 0, ducked = false; const duckTo = { bed: 1, sounds: 1 };   // where each bus is headed (a bus's .value may lag its target)
  function clip(url) {
    if (!unlocked || !ensure()) return Promise.resolve(null);
    if (clips.has(url)) return clips.get(url);
    const p = fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
      .then((ab) => new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej))).catch(() => { clips.delete(url); return null; });
    clips.set(url, p); if (clips.size > 60) clips.delete(clips.keys().next().value);
    return p;
  }
  const speaking = () => !!(saying && !saying.ended);
  function duck(on) {
    if (!ctx) return; clearTimeout(duckTimer);
    const go = (v) => { const t = now(); for (const [g, lvl] of [[bedBus, v ? DUCK.bed : 1], [duckSounds, v ? DUCK.sounds : 1]]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(lvl, t, v ? DUCK.attack : DUCK.release); } duckTo.bed = v ? DUCK.bed : 1; duckTo.sounds = v ? DUCK.sounds : 1; ducked = v; };
    if (on) go(true); else if (ducked) duckTimer = setTimeout(() => { if (!speaking()) go(false); }, DUCK.holdMs);
  }
  // The voice faster (Settings > Voice speed, 0.0.33; from a sister game, 2026-11-21 and 11-23): 1x to 2x, pitch kept. A
  // buffer played faster goes up in pitch, so at a speed other than 1 the clip plays through one <audio> element (the
  // browser's own pitch-keeping time stretch, preservesPitch), routed into the same voice path as a buffer (so the
  // ducking, the voice's own level and the sound switch all hold). Its handle counts in real seconds (at(), dur), so the
  // words that come in with the voice keep pace. The element is watched: a moment into a clip, if its time has not moved
  // or nothing comes out of it (iOS Safari dropped the voice at 2x, and it stayed silent at a slower speed after), it is
  // thrown away (a fresh one next time) and the line is said again from its start, from the buffer at 1x.
  let mEl = null, mSrc = null, mAn = null, mGain = null, mTok = 0, mDrops = 0, mSlow = false;
  function mediaVoice() {
    if (mEl) return mEl;
    try {
      mEl = new Audio(); mEl.preload = 'auto'; mEl.preservesPitch = true; mEl.mozPreservesPitch = true; mEl.webkitPreservesPitch = true;
      mSrc = ctx.createMediaElementSource(mEl); mAn = ctx.createAnalyser(); mAn.fftSize = 512; mGain = ctx.createGain(); mSrc.connect(mAn); mAn.connect(mGain); mGain.connect(voiceOut);
    } catch (e) { mEl = null; mSrc = null; mAn = null; mGain = null; }
    return mEl;
  }
  function resetMedia() {
    mTok++; const el = mEl, nodes = [mSrc, mAn, mGain]; mEl = null; mSrc = null; mAn = null; mGain = null;
    if (el) { try { el.pause(); el.removeAttribute('src'); el.load(); } catch (e) { /* gone */ } }
    for (const n of nodes) { try { if (n) n.disconnect(); } catch (e) { /* gone */ } }
  }
  const mediaLevel = () => { if (!mAn) return 0; const d = new Float32Array(mAn.fftSize); mAn.getFloatTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m; };
  function hush(fade = 0.12) {
    if (!saying) return; const h = saying; saying = null; h.ended = true; duck(false);
    if (h.media) {   // (a newer clip on the element is never paused by an older hush)
      const tok = mTok; try { mGain.gain.cancelScheduledValues(now()); mGain.gain.setTargetAtTime(0.0001, now(), fade / 3); } catch (e) { /* gone */ }
      setTimeout(() => { if (tok === mTok && mEl) mEl.pause(); }, (fade + 0.05) * 1000); return;
    }
    try { h.g.gain.cancelScheduledValues(now()); h.g.gain.setTargetAtTime(0.0001, now(), fade / 3); h.s.stop(now() + fade + 0.05); } catch (e) { /* already ended */ }
  }
  function sayBuffer(buf) {
    const s = ctx.createBufferSource(); s.buffer = buf; const g = ctx.createGain(); s.connect(g); g.connect(voiceOut);
    const t0 = now(); const h = { s, g, dur: buf.duration, ended: false, at: () => (ctx ? Math.max(0, now() - t0) : 0) };
    s.onended = () => { h.ended = true; if (saying === h) { saying = null; duck(false); } };
    s.start(); saying = h; duck(true); return h;
  }
  // say(buffer, { url, rate }): rate 1 (or no url) plays the buffer as always; another rate plays the same clip, pitch
  // kept, on the <audio> element. If the browser will not play it there, the buffer plays at the usual speed.
  function say(buf, { url = '', rate = 1 } = {}) {
    wake();
    if (!buf || !ctx || muted) return null;
    hush(0.05);
    if (!(rate > 1 && url && !mSlow && mediaVoice())) return sayBuffer(buf);
    const el = mEl, tok = ++mTok;
    const h = { media: true, dur: buf.duration / rate, ended: false, at() { return Math.max(0, Math.min(this.dur, el.currentTime / rate)); } };
    let tPlay = 0; el.onplaying = () => { if (tok === mTok && !tPlay) tPlay = performance.now(); };
    el.onended = () => { if (tok !== mTok || h.ended) return; h.ended = true; if (saying === h) { saying = null; duck(false); } };
    try { mGain.gain.cancelScheduledValues(now()); mGain.gain.setValueAtTime(1, now()); } catch (e) { /* gone */ }
    el.defaultPlaybackRate = rate; el.src = url; el.playbackRate = rate; el.preservesPitch = true; el.mozPreservesPitch = true; el.webkitPreservesPitch = true;
    saying = h; duck(true);
    // the line again from its start, from the buffer at 1x, in this same handle (the words that follow it keep their place)
    const toBuffer = () => {
      if (h.ended || h.media === false) return; if (saying === h) saying = null;
      const b = sayBuffer(buf); h.media = false; h.dur = b.dur; h.at = () => b.at(); Object.defineProperty(h, 'ended', { get: () => b.ended, set: (v) => { b.ended = v; }, configurable: true }); h.restarted = true; saying = b;
    };
    const p = el.play(); if (p && p.catch) p.catch(() => { if (tok !== mTok || saying !== h) return; resetMedia(); toBuffer(); });
    // the watchdog: sampled from 0.25 s to 1.2 s in (a clip has its voice in that span: the takes start within 0.2 s)
    let heard = 0; const t0 = performance.now();
    const watch = () => {
      if (tok !== mTok || saying !== h || h.ended || h.media === false) return;
      if (!ctx || ctx.state !== 'running') { setTimeout(watch, 150); return; }   // the whole context is asleep: not the element's fault
      const ms = performance.now() - t0; if (mediaLevel() > 0.002) heard++;
      if (ms < 1200) { setTimeout(watch, 100); return; }
      // it is playing and it is heard, at its speed. (Playwright's WebKit plays an element routed into Web Audio at about
      // 0.8x whatever its playbackRate says, 2026-12-04: a voice slower than 1x, out of step with its words. An element
      // that falls that far behind is not tried again this visit; the buffer at 1x is the voice.)
      if (heard > 0 && el.currentTime > 0.15) { const pace = tPlay ? el.currentTime / ((performance.now() - tPlay) / 1000) : rate; if (pace >= rate * 0.8) return; mSlow = true; }
      mDrops++; resetMedia(); toBuffer();
    };
    setTimeout(watch, 250);
    return h;
  }
  // A new speed: the next clip (and the line playing now, said again: narration.js restart()) goes on a fresh element.
  function resetVoice() { if (saying && saying.media) hush(0.03); resetMedia(); }
  // A level meter for the checks (the narration check in lib/browser-checks.mjs): the RMS over the last ~85 ms, in
  // dBFS, of what goes into the output: the music (the beds and the sounds, after the reader's volume and the ducking)
  // and the voice. Its analysers are made only when it is first asked for, so a reader's page never has them.
  let meters = null;
  function meter() {
    if (!ctx) return null;
    if (!meters) { meters = {}; for (const [k, node] of [['music', duckSounds], ['voice', voiceOut]]) { const a = ctx.createAnalyser(); a.fftSize = 4096; node.connect(a); meters[k] = { a, d: new Float32Array(a.fftSize) }; } }
    const o = { t: Math.round(now() * 1000), speaking: speaking(), ducked, bedGain: Math.round(bedBus.gain.value * 1000) / 1000, soundsGain: Math.round(duckSounds.gain.value * 1000) / 1000 };
    for (const [k, m] of Object.entries(meters)) { m.a.getFloatTimeDomainData(m.d); let sum = 0; for (const v of m.d) sum += v * v; const rms = Math.sqrt(sum / m.d.length); o[k] = rms > 1e-6 ? Math.round(200 * Math.log10(rms)) / 10 : -120; }
    return o;
  }
  // What the sound is doing now, for the checks (test/stress-back.mjs): the context, each bus's level, the switch, the
  // ducking, what is playing. Read only.
  const g4 = (n) => (n ? +n.gain.value.toFixed(3) : null);
  const debug = () => ({ ctx: ctx ? ctx.state : 'none', released, voiceSlow: mSlow, session: (() => { try { return navigator.mediaSession ? navigator.mediaSession.playbackState : 'none'; } catch (e) { return 'none'; } })(), muted, ducked, duckTo: { ...duckTo }, speaking: speaking(), voiceMedia: !!(saying && saying.media), voiceDrops: mDrops, gameSounds: handles.size, master: g4(master), bed: g4(bedBus), sounds: g4(duckSounds), voice: g4(voiceOut), beds: [...live.keys()] });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else if (!muted && !released) ctx.resume().catch(() => {});
  });

  // unlock: the reader's first tap. Only from here on is there an audio context, and a scene's stirs start with it.
  // What the scene asked for before that (its hum or chord, its beds, its mood) starts then.
  const unlock = () => {
    wake();
    const first = !unlocked; unlocked = true; const ok = ensure();
    if (ok && first) { if (wantChord) setChord(true); else if (wantHum) setHum(true); if (bedCfg && bedKind) retarget(1.2); mediaSession(true); }
    if (ok) setStirs();
    return ok;
  };
  return { voiceSlow: () => mSlow, release, released: () => released, pressRemote: (a) => onRemote(a !== 'play'), remote: (fn, title) => { onRemote = typeof fn === 'function' ? fn : () => {}; sessionTitle = title || ''; }, unlock, play, voice, stopGameSounds, debug, hum: setHum, chord: setChord, setMuted, isMuted: () => muted, setVolume, volume: () => volume, setVoiceVolume, voiceVolume: () => voiceVolume, beds, bed, mood, bedChange, bedState, clip, say, hush, resetVoice, voiceDrops: () => mDrops, speaking, meter, isUnlocked: () => unlocked, asked: () => counts.asked, played: () => counts.played, SOUNDS: Object.keys(sfx) };
}

// The short sounds a story may name with sfx:<name>, and the sound kinds made in the browser (fx:<kind>). The
// lists check reads these.
export const SFX = ['tick', 'pick', 'beat', 'chime', 'snap', 'thud', 'hoof', 'miss', 'twang', 'gust', 'impact', 'rumble', 'thunder', 'latch', 'chain', 'squelch', 'ting', 'flurry', 'dawn', 'drip', 'pop', 'boop', 'twinkle', 'sparkle', 'tada', 'plink', 'crunch', 'swish', 'rustle', 'snore'];
export const BUILT_IN_KINDS = ['hum', 'chord', 'silence'];
