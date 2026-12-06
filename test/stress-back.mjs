#!/usr/bin/env node
// Back and Continue, hammered as fast as a person can (2026-11-17: with an agent seated, pressing Back and Continue made
// the screens flip back and forth: the seat re-played out-of-date news about the run). It plays a story in a real browser
// in the dev sandbox, presses Back and Continue 30 to 600 ms apart (taps, arrow keys, Space, Enter, held keys, a choice's
// first button), and asks, each time the screen settles:
//   - nothing of another screen is left: no options, ring, hold, full-screen game or game sound that the engine does not
//     say belongs to this screen;
//   - the screen's ID is the engine's, and the words on a passage are the engine's words;
//   - no flips: the screen never goes back without a Back press just before it (watched inside the page, in order);
//   - the sound is alive: the context runs, and a sound effect reaches the output's meter; Sound Off silences it and
//     Sound On brings it back; the voice has read, and with the voice stopped nothing is left ducked;
//   - no console errors, and with --seat the agent is still seated.
//
//   node test/stress-back.mjs [--story stories/storm-night] [--browsers chromium,webkit] [--sizes phone,desktop]
//        [--spans 1.1.1-1.1.4,1.2.1-1.2.4 | --chapter 1] [--presses 60] [--seed 7] [--seat] [--lag 200]
//        [--base https://…]      the story's own preview, over the real network (no local server; no --lag)
//
// --seat seats an idle agent first (a chat agent that has not called since it sat down), the case the flips were found
// in. --lag adds a person's network delay to every answer of the local door (a local door answers too fast to race).
// Every browser opens through lib/browser.mjs launch(): its sound goes to a node at zero gain, never to the speakers,
// in every engine; a run that cannot see that lock refuses to start. Exit 1 if any run fails.
import { resolve, join } from 'node:path';
import { buildSite } from '../lib/build.mjs';
import { serveDir, localDoor, launch, newPage, sleep, PHONE, DESKTOP } from '../lib/browser.mjs';
import { prefs } from '../engine/ports/store.js';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
const flag = (k) => argv.includes(k);
const STORY = resolve(opt('--story', 'stories/storm-night'));
const BROWSERS = opt('--browsers', 'chromium,webkit').split(',');
const SIZES = opt('--sizes', 'phone,desktop').split(',').map((n) => (n === 'phone' ? PHONE : DESKTOP));
const PRESSES = Number(opt('--presses', 100)), SEED = Number(opt('--seed', 7)), LAG = Number(opt('--lag', 0)), SEAT = flag('--seat'), BASE0 = opt('--base', '');
const toId = (s) => s.replace(/\./g, '·');
const SPANS = (opt('--spans', '') ? opt('--spans', '').split(',') : ['1.1.1-1.1.4', '1.2.1-1.2.4', '2.1.1-2.1.4', '2.2.2-2.2.5']).map((x) => x.split('-').map(toId));
const CHAPTER = opt('--chapter', '');
// (a chapter's end card, 1·end, comes after all of its screens: 'end' is no number, and read as 0 it put 1·end before 1·1·1)
const cmp = (a, b) => { const num = (v) => (v === 'end' ? 1e9 : Number(v)); const x = a.split('·').map(num), y = b.split('·').map(num); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };

// A small seeded random, so a failing run can be run again with the same presses.
const rng = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

async function main() {
  let site = null, server = null, base = BASE0.replace(/\/$/, ''), game = '';
  if (!base) {
    site = await buildSite(STORY);
    const door = await localDoor(site.data);
    // A person's network is neither fast nor even: each request takes between a quarter and one and three quarters of the
    // lag, split unevenly between the way there and the way back (a fixed, equal delay can never make an answer arrive after
    // a later move has already been sent).
    const jitter = () => LAG * (0.25 + Math.random() * 1.5);
    const api = door && LAG ? Object.assign(async (q) => { const t = jitter(), cut = Math.random(); await sleep(t * cut); const out = await door(q); await sleep(t * (1 - cut)); return out; }, { stop: door.stop }) : door;
    if (SEAT && !api) throw new Error('this story has no outside agents: --seat has nothing to seat');
    server = await serveDir(site.dist, 0, { api }); base = server.base; game = site.data.config.game;
  } else { game = opt('--game', ''); }
  const results = [];
  for (const engine of BROWSERS) {
    let browser; try { browser = await launch({ engine }); } catch (e) { console.log(`NOT: ${engine} could not start (${String(e.message).split('\n')[0]})`); continue; }
    for (const vp of SIZES) {
      const spans = CHAPTER ? [[`${CHAPTER}·1·1`, `${CHAPTER}·9·99`]] : SPANS;
      for (const span of spans) results.push(await one({ browser, engine, vp, span, base, game }));
    }
    await browser.close();
  }
  if (server) server.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\nstress-back: ${results.length - failed.length} of ${results.length} runs passed${SEAT ? ' (an idle agent seated' + (LAG ? `, ${LAG} ms of lag` : '') + ')' : ''}`);
  process.exit(failed.length ? 1 : 0);
}

async function one({ browser, engine, vp, span, base, game }) {
  const tag = `${engine} ${vp.name} ${span[0]}…${span[1]}`;
  const P = [], N = []; const rnd = rng(SEED);
  const { ctx, page, errors } = await newPage(browser, vp);
  const refused = [];   // what the door refused, and why (a move the held run could not take)
  page.on('response', async (r) => { if (r.status() >= 400 && /\/agent\/v1\//.test(r.url())) { try { refused.push(`${r.status()} ${r.request().method()} ${r.url().replace(/^.*\/agent\/v1\/runs\/[^/]+/, '…')} ${String(r.request().postData() || '').slice(0, 160)} -> ${(await r.text()).slice(0, 200)}`); } catch (e) { /* the page has gone */ } } });
  try {
    await page.goto(`${base}/?dev=1`, { waitUntil: 'load' });
    if (!(await page.evaluate(() => window.__EVERY_ROAD_SILENT__))) throw new Error('the browser is not under the silence lock: refusing to run');
    if (!game) throw new Error('--game <id> is needed with --base (the story\'s game id in story.config.json)');
    await page.evaluate((k) => { try { localStorage.setItem(k, JSON.stringify('fast')); } catch (e) {} }, prefs(game)('speed'));   // (the words come quickly: a tap finishes them anyway)
    await page.reload({ waitUntil: 'load' });
    await page.locator('#begin').click(); await sleep(900);
    const tapOrClick = (loc, opts = {}) => (vp.hasTouch ? loc.tap({ force: true, timeout: 800, ...opts }) : loc.click({ force: true, timeout: 800, ...opts })).catch(() => {});
    const here = () => page.evaluate(() => window.everyRoad.screen());
    const mode = () => page.evaluate(() => document.getElementById('app').dataset.mode);
    // ── An idle agent, seated ──
    if (SEAT) {
      await page.locator('#settingsBtn').click(); await sleep(300); await page.locator('#setSeat').click(); await sleep(300);
      await page.locator('#seatGo').click(); await page.waitForSelector('#seatCode', { timeout: 8000 }); const code = (await page.locator('#seatCode').innerText()).trim();
      const r = await fetch(`${base}/agent/v1/pair`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, agent: 'idle' }) });
      if (r.status !== 200) throw new Error(`the idle agent could not pair (${r.status})`);
      const ok = await page.waitForFunction(() => window.everyRoad.seat() && window.everyRoad.seat().seated, null, { timeout: 12000 }).then(() => true, () => false);
      if (!ok) throw new Error('the page never showed the agent as seated');
      await page.evaluate(() => { const c = document.getElementById('seatSheet'); if (c) c.remove(); });
    }
    // ── Play to the start of the span, with the fast play of the checks: a tap on the words, the first option at a choice ──
    for (let i = 0; i < 600; i++) {
      const id = await here(); if (id && cmp(id, span[0]) >= 0) break;
      const m = await mode();
      if (m === 'choice') await page.evaluate(() => { const c = window.everyRoad.listChoices().filter((x) => !x.hidden)[0]; if (c) window.everyRoad.choose(c.id); });
      else if (m === 'end') await tapOrClick(page.locator('#nextChapter'));
      else await tapOrClick(page.locator('#panel'), { position: { x: 40, y: 30 } });
      await sleep(m === 'choice' ? 220 : 70);
    }
    const start = await here(); if (!start || cmp(start, span[0]) < 0) throw new Error(`could not play to ${span[0]} (stopped at ${start})`);
    await sleep(600);
    // ── Watch, from inside the page, which screens come up and which presses were made, in order ──
    await page.evaluate(() => {
      window.__hist = []; window.__presses = [];
      const shot = document.getElementById('devShot'); const note = () => window.__hist.push({ t: performance.now(), id: (shot.textContent || '').trim() });
      new MutationObserver(note).observe(shot, { childList: true, characterData: true, subtree: true }); note();
      const press = (e) => { const b = e.target && e.target.closest ? e.target.closest('#devBack') : null; window.__presses.push({ t: performance.now(), back: !!b || (e.type === 'keydown' && (e.key === 'ArrowLeft' || e.key === 'Backspace')), kind: e.type }); };
      window.addEventListener('keydown', press, true); window.addEventListener('pointerdown', press, true);
      // Space on a focused button is that button's (0.0.33), and a button takes Space on the way up: so Space let go on the
      // dev bar's Back is that Back press (a held Space there goes back when it is let go)
      window.addEventListener('keyup', (e) => { if (e.key === ' ' && e.target && e.target.closest && e.target.closest('#devBack')) window.__presses.push({ t: performance.now(), back: true, kind: 'keyup' }); }, true);
    });
    // ── The hammer ──
    const KEYS = { fwd: ['Space', 'Enter', 'ArrowRight'], back: ['ArrowLeft', 'Backspace'] };
    let backs = 0, fwds = 0;
    for (let i = 0; i < PRESSES; i++) {
      const id = (await here()) || span[0]; let back = rnd() < 0.34;
      if (cmp(id, span[1]) >= 0) back = true; else if (cmp(id, span[0]) <= 0) back = false;
      const r = rnd();
      if (back) { backs++; if (r < 0.5) await tapOrClick(page.locator('#devBack')); else await page.keyboard.press(KEYS.back[Math.floor(rnd() * 2)]).catch(() => {}); }
      else {
        fwds++;
        if ((await mode()) === 'end') await tapOrClick(page.locator('#nextChapter'));   // (an end card: on is its own button; a Back across a chapter's start lands here)
        else if (r < 0.40) await tapOrClick(page.locator('#panel'), { position: { x: 40, y: 30 } });
        else if (r < 0.62) await page.keyboard.press(KEYS.fwd[Math.floor(rnd() * 3)]).catch(() => {});
        else if (r < 0.74) { const k = KEYS.fwd[Math.floor(rnd() * 2)]; await page.keyboard.down(k).catch(() => {}); await sleep(150 + Math.floor(rnd() * 350)); await page.keyboard.up(k).catch(() => {}); }   // a held key
        else if (r < 0.90) { if ((await mode()) === 'choice') await tapOrClick(page.locator('.choice').first()); else await tapOrClick(page.locator('#panel'), { position: { x: 40, y: 30 } }); }
        else await page.keyboard.press('1').catch(() => {});
      }
      await sleep(30 + Math.floor(rnd() * 570));
    }
    // ── Settle: finish the words, then let everything come to rest ──
    for (let i = 0; i < 6 && (await page.evaluate(() => window.everyRoad.typing())); i++) { await page.keyboard.press('Space').catch(() => {}); await sleep(300); }
    await sleep(2600);
    const st = await page.evaluate(() => {
      const E = window.everyRoad, o = E.observe(), m = document.getElementById('app').dataset.mode;
      const norm = (s) => String(s || '').replace(/¶/g, '\n').replace(/[“”"‘’'◆]/g, '').replace(/^\^[a-z_0-9]+\s+/gm, '').replace(/^@[^:]{1,40}:\s*/gm, '').replace(/\s+/g, ' ').trim();
      return {
        id: E.screen(), shot: (document.getElementById('devShot').textContent || '').trim(), mode: m, type: o && o.type, text: norm([...document.querySelectorAll('#text .from')].reduce((t, f) => t.replace(f.innerText, ''), document.getElementById('text').innerText))   /* a carried line's "from Chapter 1" is not the story's words */, want: o && o.type === 'line' ? norm(o.text) : null,
        ask: (document.getElementById('ask').textContent || '').trim(), wantAsk: o && o.type === 'choice' ? (o.ask || 'What do you do?') : null,
        box: !document.getElementById('choicebox').hidden && !document.getElementById('choicebox').classList.contains('reserved'),
        ring: document.getElementById('app').classList.contains('ringing'), full: document.querySelectorAll('.fullgame').length, holding: !!E.holding(), timer: !!E.timing(),
        audio: E.audio ? E.audio() : null, narr: E.narration(), seat: E.seat ? E.seat() : null, typing: E.typing(), game: !!(o && o.game),
        hist: window.__hist, presses: window.__presses, seatLog: window.__seatLog || [], sends: window.__seatSends || [], starts: window.__starts || [],
      };
    });
    // nothing of another screen is left
    if ((st.type === 'line' || st.type === 'end') && st.box) P.push(`${st.id}: the options of a choice are up on a screen that has none`);
    if ((st.type === 'line' || st.type === 'end') && (st.ring || st.holding || st.timer)) P.push(`${st.id}: a ring, a hold or a countdown is left on a screen that has none (ring ${st.ring}, hold ${st.holding}, countdown ${st.timer})`);
    if ((st.type === 'line' || st.type === 'end') && st.full) P.push(`${st.id}: a full-screen game is left over a screen that has none`);
    if (st.audio && st.audio.gameSounds && !st.game) P.push(`${st.id}: ${st.audio.gameSounds} game sound(s) still going on a screen with no game`);
    else if (!st.audio) N.push('the page has no sound seam (an older build): the sound checks are skipped');
    // the ID and the words are the engine's
    if (st.shot !== st.id) P.push(`the dev bar says ${st.shot || '(nothing)'}, the engine says ${st.id}`);
    if (st.want !== null && !st.typing && st.text !== st.want) P.push(`${st.id}: the words on screen are not the engine's (screen "${st.text.slice(0, 70)}…", engine "${st.want.slice(0, 70)}…")`);
    if (st.wantAsk !== null && st.type === 'choice' && st.mode === 'choice' && st.ask !== st.wantAsk && !st.full) P.push(`${st.id}: the question on screen is not the engine's ("${st.ask.slice(0, 60)}" against "${st.wantAsk.slice(0, 60)}")`);
    // no flips: a screen never goes back unless a Back was pressed just before it
    let flips = 0;
    for (let i = 1; i < st.hist.length; i++) {
      const a = st.hist[i - 1], b = st.hist[i]; if (!a.id || !b.id || cmp(b.id, a.id) >= 0) continue;
      const backPress = st.presses.some((p) => p.back && p.t <= b.t + 5 && b.t - p.t <= 250);
      if (!backPress) { flips++; const last = st.presses.filter((p) => p.t <= b.t).pop(); P.push(`the screen flipped ${flips} time(s): ${a.id} -> ${b.id}${last ? ` ${Math.round(b.t - last.t)} ms after a ${last.back ? 'Back' : 'Continue'} press` : ''} (no Back press just before it)`); if (flips >= 3) break; }
    }
    if (flips) {
      const f = st.hist.find((b, i) => i && st.hist[i - 1].id && b.id && cmp(b.id, st.hist[i - 1].id) < 0 && !st.presses.some((p) => p.back && p.t <= b.t + 5 && b.t - p.t <= 250));
      if (f) {
        N.push(`around the flip (t ${Math.round(f.t)}): sends ${JSON.stringify(st.sends.filter((x) => Math.abs(x.t - f.t) < 1500)).slice(0, 1600)}`);
        N.push(`around the flip: screens ${JSON.stringify(st.hist.filter((x) => Math.abs(x.t - f.t) < 1500).map((x) => [Math.round(x.t), x.id])).slice(0, 600)}; presses ${JSON.stringify(st.presses.filter((x) => Math.abs(x.t - f.t) < 900).map((x) => [Math.round(x.t), x.back ? 'back' : 'fwd', x.kind])).slice(0, 500)}; restarts ${JSON.stringify(st.starts.filter((x) => Math.abs(x.t - f.t) < 1500).map((x) => [x.t, x.opts])).slice(0, 400)}`);
      }
    }
    if (flips && st.sends.length) {
      const bad = st.sends.findIndex((x) => x.status !== 200 || x.inStep === false);   // the first move that was refused or out of step, with what led up to it
      if (bad >= 0) N.push(`the moves (LOCAL: made on the screen; the rest sent to the held run) around the first one refused: ${JSON.stringify(st.sends.slice(Math.max(0, bad - 4), bad + 18)).slice(0, 3600)}`);
    }
    if (flips && (st.seatLog.length || st.starts.length)) { N.push(`the seat's own log beside the flip: ${JSON.stringify(st.seatLog.slice(-5)).slice(0, 700)}`); N.push(`the last re-starts of the screen: ${JSON.stringify(st.starts.slice(-4)).slice(0, 700)}`); }
    // the sound is alive
    if (st.audio) {
      if (st.audio.ctx !== 'running' && st.mode === 'end' && st.audio.released) N.push(`ended on ${st.id}, a chapter's end card: the sound has let go there by design (0.0.30), so it is not tried`);
      else if (st.audio.ctx !== 'running') P.push(`the sound context is ${st.audio.ctx}, not running (on ${st.id}${st.audio.released ? ', the sound let go (a chapter\'s end card)' : ''})`);
      else {
        const loud = async () => { let best = -120; for (let i = 0; i < 10; i++) { await sleep(28); const m = await page.evaluate(() => window.everyRoad.meter()); if (m && m.music > best) best = m.music; } return best; };
        await page.evaluate(() => { window.everyRoad.meter(); window.everyRoad.sfx('tick'); window.everyRoad.sfx('pick'); }); const on = await loud();
        if (on < -75) P.push(`a sound effect did not reach the output (${on} dBFS)`);
        // (the tools are hidden at a choice against the clock, by design: step back to a screen that shows them)
        for (let i = 0; i < 8 && !(await page.evaluate(() => { const b = document.getElementById('muteBtn'); return !!(b && b.offsetParent); })); i++) { await tapOrClick(page.locator('#devBack')); await sleep(400); }
        if (!(await page.evaluate(() => { const b = document.getElementById('muteBtn'); return !!(b && b.offsetParent); }))) { N.push('the sound switch is hidden on every screen of this span (a choice against the clock): Sound Off and On are not tried here'); }
        else {
        await tapOrClick(page.locator('#muteBtn')); await sleep(250);
        const off = await page.evaluate(() => window.everyRoad.audio());
        await page.evaluate(() => { window.everyRoad.sfx('tick'); window.everyRoad.sfx('pick'); }); const quiet = await loud();
        if (!off.muted || quiet > -65) P.push(`Sound Off did not silence the effects (muted ${off.muted}, ${quiet} dBFS)`);
        await tapOrClick(page.locator('#muteBtn')); await sleep(300);
        await page.evaluate(() => { window.everyRoad.sfx('tick'); window.everyRoad.sfx('pick'); }); const back = await loud();
        if (back < -75) P.push(`Sound On did not bring the effects back (${back} dBFS)`);
        N.push(`sound: effects ${on} dBFS, off ${quiet} dBFS, on again ${back} dBFS`);
        }
      }
      if (st.narr && st.narr.any && !st.narr.spoken) P.push('the voice never read a line (narration is on, and clips were not played)');
      if (st.narr && st.narr.any && !st.narr.speaking) { await sleep(1800); const d = await page.evaluate(() => window.everyRoad.audio()); if (d.ducked || d.duckTo.bed !== 1) P.push(`the voice has stopped and the music is still ducked (${JSON.stringify(d.duckTo)})`); }
    }
    if (SEAT && !(st.seat && st.seat.seated)) P.push('the agent is no longer seated');
    // A move the held run cannot take is refused (the door doing its job), and the person's screen re-plays the held run:
    // the browser logs each refusal as a console error, which is not a fault of the page. Counted and shown; every other
    // console error fails.
    const refusal = /^4\d\d https?:\/\/[^ ]*\/agent\/v1\/runs\/[^/]+\/(act|rewind|suggest|point|say|nudge)$|Failed to load resource: the server responded with a status of 4\d\d/;
    for (const e of errors) if (!/ERR_ABORTED|aborted/i.test(e) && !(refused.length && refusal.test(e))) P.push(`console: ${e.slice(0, 160)}`);
    if (refused.length) N.push(`${refused.length} move(s) the held run refused, each recovered by a re-play: ${refused.slice(0, 2).join(' | ')}`);
    const replays = st.starts.filter((x) => /resume/.test(x.opts)).length; if (SEAT) N.push(`the seat re-played the screen ${replays} time(s) (of the last ${st.starts.length} restarts)`);
    if (false) { N.push(`the seat's own log: ${JSON.stringify(st.seatLog.slice(-8)).slice(0, 900)}`); N.push(`the last re-starts of the screen: ${JSON.stringify(st.starts.slice(-5)).slice(0, 900)}`); }
    N.unshift(`${backs} Back and ${fwds} forward presses, ${st.hist.length} screens shown, ended on ${st.id}`);
  } catch (e) { P.push(`the run itself failed: ${String(e.message || e).split('\n')[0]}`); }
  finally { await ctx.close().catch(() => {}); }
  const ok = P.length === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${tag}`); for (const p of P) console.log(`      ✗ ${p}`); for (const n of N) console.log(`      · ${n}`);
  return { ok, tag };
}
main().catch((e) => { console.error(e); process.exit(2); });
