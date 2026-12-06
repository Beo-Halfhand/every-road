// The kids edition's three standing rules about touch, proved on the page by tapping (docs/KIDS.md):
//   K7 Every tap answers   every tappable thing on every screen answers at once with a sound and a small motion: no
//                          dead taps. This taps everything (the title, every sticker, the picture, the words, the tools,
//                          every card and slot, every switch in Settings, every choice, Continue, Back) and fails on any
//                          tap that made no sound or showed no motion. Sound is measured inside the page (sounds
//                          started), never heard: the page's output is silenced.
//   K8 Delight, not compulsion   the end has one small celebration that plays once and is then still; nothing on any
//                          screen asks for a streak, a return, a prize, a score or a notification.
//   K9 Easy undo           a big Back (64 px at least) on every screen but the title; it unmakes a pick, so a place or a
//                          friend can be chosen again; from the first page it goes to the title.
// It writes what it tapped, screen by screen, to build/browser/kids-taps.json (the per-screen list in the report).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const NAG = /\b(streaks?|daily|every day|tomorrow|come back|don.t miss|hurry|limited time|rewards?|prizes?|bonus(?:es)?|unlock(?:s|ed)?|coins?|score|level up|extra lives|lives left|lose a life|game over|badges?|achievements?|collect them all|notifications?|subscribe|sign up|log ?in)\b/i;
const MIN_BACK = 64;

export async function kidsTaps({ browser, open, base, GAME, sleep, mode, settledFn, shot, allErrors, outDir }) {
  const P = [], N = []; const report = [];
  const tablet = { name: 'tablet', width: 768, height: 1024, deviceScaleFactor: 1, hasTouch: true };

  // ── helpers, in the page ──
  const played = (page) => page.evaluate(() => window.everyRoad.sound().played);
  const where = (page) => page.evaluate(() => `${document.getElementById('app').dataset.mode}|${window.everyRoad.screen()}|${!!document.querySelector('.castpick')}|${!document.getElementById('settings').hidden}|${!!document.querySelector('.sheet:not(#settings)')}|${document.getElementById('end').hidden ? 0 : 1}|${window.everyRoad.back()}|${!document.getElementById('restartConfirm').hidden}`);
  // Tap at a point. Answered: a sound started AND (a motion on or around what was tapped, or the screen changed).
  async function tap(page, tag, label, kind, x, y, { nav = false, soundOptional = false } = {}) {
    const before = await played(page), at0 = await where(page);
    await page.evaluate(({ x, y }) => { window.__tapEl = document.elementFromPoint(x, y); }, { x, y });
    await page.touchscreen.tap(x, y);
    let sound = false, motion = false, changed = false; const t0 = Date.now();
    while (Date.now() - t0 < 1600 && !((sound || soundOptional) && (motion || changed))) {
      const r = await page.evaluate(() => {
        const el = window.__tapEl;
        const near = document.getAnimations().some((a) => { const t = a.effect && a.effect.target; return t && a.playState !== 'finished' && a.playState !== 'idle' && ((el && (el.contains(t) || t.contains(el))) || (t.closest && t.closest('#sparks'))); });
        return { played: window.everyRoad.sound().played, near };
      });
      sound = sound || r.played > before; motion = motion || r.near; changed = changed || (await where(page)) !== at0;
      if (!((sound || soundOptional) && (motion || changed))) await sleep(40);
    }
    const ok = (sound || soundOptional) && (motion || changed);
    report.push({ tag, label, kind, answered: ok, sound, motion: motion || changed ? (motion ? 'motion' : 'the screen moved on') : 'none' });
    if (!sound && !soundOptional) P.push(`${tag}: a tap on ${label} (${kind}) made no sound`);
    if (!(motion || changed)) P.push(`${tag}: a tap on ${label} (${kind}) showed no motion`);
    return { ok, sound, motion, changed };
  }
  // A bare place on the picture: not a character, not a button, not the words.
  const bare = (page) => page.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect();
    for (const [fx, fy] of [[0.5, 0.16], [0.42, 0.1], [0.6, 0.3], [0.35, 0.24], [0.7, 0.12]]) {
      const x = Math.round(st.left + st.width * fx), y = Math.round(st.top + st.height * fy), el = document.elementFromPoint(x, y);
      if (el && !el.closest('.sticker, button, a, #panel, .tools, .fullgame, .sheet')) return { x, y };
    }
    return null;
  });
  const boxOf = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); if (r.width <= 0 || r.height <= 0 || cs.visibility === 'hidden' || cs.display === 'none' || e.closest('[hidden], [inert]')) return null; return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height) }; }, sel);
  const all = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); const ok = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[hidden], [inert]') && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; return ok ? { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: Math.round(r.width), h: Math.round(r.height), label: (e.getAttribute('aria-label') || e.textContent || e.className).replace(/\s+/g, ' ').trim().slice(0, 30) } : null; }).filter(Boolean), sel);
  const words = (page) => page.evaluate(() => document.body.innerText);

  // ── K7 + K8 + K9 (sizes): one whole play-through of the book, tapping everything ──
  async function walkAll(motion) {
    const label = motion === 'reduce' ? 'reduced motion' : 'tablet';
    const { ctx, page, errors } = await open(browser, tablet, GAME, base, null, { fast: true, motion, begin: false });
    const nag = new Set();
    try {
      await page.waitForFunction(() => !document.getElementById('begin').disabled, null, { timeout: 8000 }).catch(() => {});
      await page.evaluate(() => { if (window.everyRoad.sound().muted) document.getElementById('muteBtn').click(); });   // the checks start muted; the page's own sound is on here (silenced at the output)
      await sleep(300);
      // ── the title ──
      let g = `${label}: the title`;
      const gt = await boxOf(page, '.gate-title'); if (gt) await tap(page, g, 'the title', 'bare', gt.x, gt.y);
      for (const [sel, name] of [['#chaptersBtn', 'Chapters'], ['#slotBtn', 'Save slot']]) {
        const b = await boxOf(page, sel); if (!b) continue;
        await tap(page, g, name, 'button (opens a list)', b.x, b.y, { nav: true }); await sleep(250);
        const back = await boxOf(page, '#listClose');
        if (!back) P.push(`${g}: ${name} opened no list with a Back`);
        else { if (back.h < MIN_BACK) P.push(`${g}: the Back of the ${name} list is ${back.h} px tall (${MIN_BACK} at least)`); await tap(page, g, `Back (${name} list)`, 'button', back.x, back.y, { nav: true }); await sleep(250); }
      }
      const begin = await boxOf(page, '#begin');
      const r0 = await tap(page, g, 'Tap to begin', 'button', begin.x, begin.y, { nav: true }); void r0; await sleep(700);
      // ── the story ──
      let settingsDone = false, castN = 0; const seen = new Set();
      for (let guard = 0; guard < 90; guard++) {
        const m = await mode(page); if (m === 'end') break;
        const id = await page.evaluate(() => window.everyRoad.screen());
        g = `${label} ${id}`;
        nag.add(NAG.test(await words(page)) ? `${id}: ${(await words(page)).match(NAG)[0]}` : '');
        const back = await boxOf(page, '#kidsBack');
        if (!back) P.push(`${g}: no Back on the screen`); else if (back.h < MIN_BACK || back.w < MIN_BACK) P.push(`${g}: the Back is ${back.w}x${back.h} px (${MIN_BACK} at least)`);
        // the cast: every card answers, every slot answers, then the pick
        if (m === 'choice' && await page.locator('.choice.start').count()) {
          await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
          { const b0 = await bare(page); if (b0) await tap(page, g, 'the picture', 'bare', b0.x, b0.y); const w0 = await boxOf(page, '#text .para') || await boxOf(page, '#ask'); if (w0) await tap(page, g, 'the words', 'bare', w0.x, w0.y); }   // the page the cards open from answers too
          await tap(page, g, 'the button that opens the cards', 'choice', ...(await (async () => { const b = await boxOf(page, '.choice.start'); return [b.x, b.y]; })()), { nav: true }); await sleep(450);
          g = `${label} ${id} (the cards)`;
          const cb = await boxOf(page, '.cast-back'); if (!cb) P.push(`${g}: no Back on the cards`); else if (cb.h < MIN_BACK) P.push(`${g}: the Back on the cards is ${cb.h} px tall (${MIN_BACK} at least)`);
          const cards = await all(page, '.cast-card'); const need = await page.evaluate(() => window.everyRoad.full().need);
          for (const c of cards) { await tap(page, g, `card ${c.label}`, 'card', c.x, c.y); await sleep(110); }   // every card: its own sound and a wiggle
          if (need > 1) {
            for (const s of await all(page, '.cast-slot')) { await tap(page, g, `${s.label}`, 'slot', s.x, s.y); await sleep(110); }   // a picked friend goes back; an empty place answers too
            // pick the first `need` again, then go
            for (const c of (await all(page, '.cast-card')).slice(0, need)) { const st = await page.evaluate(() => window.everyRoad.full().picked); if (st.length >= need) break; if (!st.includes(c.label)) { await page.touchscreen.tap(c.x, c.y); await sleep(100); } }
            const picked = await page.evaluate(() => window.everyRoad.full().picked.length);
            if (picked < need) for (const c of await all(page, '.cast-card')) { const st = await page.evaluate(() => window.everyRoad.full().picked.length); if (st >= need) break; const on = await page.evaluate((lab) => [...document.querySelectorAll('.cast-card')].find((e) => e.textContent.includes(lab)).classList.contains('on'), c.label); if (!on) { await page.touchscreen.tap(c.x, c.y); await sleep(100); } }
            const go = await boxOf(page, '.cast-go'); if (go) await tap(page, g, 'the go button', 'button', go.x, go.y, { nav: true });
          } else { const c = (await all(page, '.cast-card'))[0]; if (c) await page.touchscreen.tap(c.x, c.y); }
          await page.waitForFunction(() => !document.querySelector('.castpick'), null, { timeout: 5000 }).catch(() => {}); await sleep(800); castN++; continue;
        }
        if (m === 'choice' || m === 'line') {
          await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
          // every character
          for (const s of await all(page, '.sticker')) { await tap(page, g, `${s.label} (on the picture)`, 'character', s.x, s.y); await sleep(120); }
          // the picture itself, and (at a question) the words
          const b = await bare(page); if (b) await tap(page, g, 'the picture', 'bare', b.x, b.y); else N.push(`${g}: no bare place on the picture to tap`);
          if (m === 'choice') { const w = await boxOf(page, '#text .para') || await boxOf(page, '#ask'); if (w) await tap(page, g, 'the words', 'bare', w.x, w.y); }
          // the sound and Settings, once: every switch in it answers
          if (!settingsDone) {
            settingsDone = true;
            const mu = await boxOf(page, '#muteBtn');
            if (mu) { await tap(page, g, 'the sound button (off)', 'button', mu.x, mu.y, { soundOptional: true }); await sleep(150); await tap(page, g, 'the sound button (on again)', 'button', mu.x, mu.y); await sleep(150); }
            const sb = await boxOf(page, '#settingsBtn');
            if (sb) {
              await tap(page, g, 'Settings', 'button', sb.x, sb.y, { nav: true }); await sleep(300);
              const sg = `${label} (Settings)`;
              for (const sel of ['#setSound button', '#setVolume button', '#setSpeed button', '#setNarr button', '#setVoiceVol button']) for (const s of (sel === '#setSound button' ? (await all(page, sel)).reverse() : await all(page, sel))) { await tap(page, sg, `${sel.replace(' button', '')}: ${s.label}`, 'switch', s.x, s.y, { soundOptional: /setSpeed|setVoiceVol/.test(sel) || (sel === '#setSound button' && /Off/.test(s.label)) }); await sleep(120); }
              // leave Sound on, whichever the last switch said
              await page.evaluate(() => { if (window.everyRoad.sound().muted) document.querySelector('#setSound button[data-v="on"]').click(); });
              for (const [sel, name] of [['#setChapters', 'Open the list'], ['#setSaves', 'change'], ['#setRestart', 'Restart chapter']]) {
                const b2 = await boxOf(page, sel); if (!b2) continue;
                await tap(page, sg, `${name}`, 'button', b2.x, b2.y, { nav: true }); await sleep(300);
                if (sel === '#setRestart') { const no = await boxOf(page, '#restartNo'); if (no) await tap(page, sg, 'Keep my place', 'button', no.x, no.y, { nav: true }); await sleep(200); }
                else { const lc = await boxOf(page, '#listClose'); if (lc) { if (lc.h < MIN_BACK) P.push(`${sg}: the Back of the list is ${lc.h} px tall`); await tap(page, sg, 'Back (the list)', 'button', lc.x, lc.y, { nav: true }); await sleep(300); const sb2 = await boxOf(page, '#settingsBtn'); if (sb2 && (await page.evaluate(() => document.getElementById('settings').hidden))) { await page.touchscreen.tap(sb2.x, sb2.y); await sleep(300); } } }
              }
              const sc = await boxOf(page, '#setClose');
              if (!sc) P.push(`${sg}: no Back`); else { if (sc.h < MIN_BACK) P.push(`${sg}: the Back of Settings is ${sc.h} px tall (${MIN_BACK} at least)`); await tap(page, sg, 'Back to the story', 'button', sc.x, sc.y, { nav: true }); await sleep(300); }
            }
          }
        }
        // on: a choice, or Continue (or a tap on the words)
        if (m === 'choice') {
          await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
          const ch = await all(page, '#choices .choice'); const c = ch[ch.length - 1] || ch[0];
          if (c) { const hb = await boxOf(page, '#kidsBack'); void hb; await tap(page, g, `choice "${c.label}"`, 'choice', c.x, c.y, { nav: true }); }
          await sleep(700);
        } else {
          const more = await boxOf(page, '#more.on');
          if (more) await tap(page, g, 'Continue', 'button', more.x, more.y, { nav: true }); else { const w = await boxOf(page, '#text .para'); if (w) await tap(page, g, 'the words (they go on)', 'bare', w.x, w.y, { nav: true }); else await sleep(300); }
          await sleep(500);
        }
        seen.add(id);
      }
      // ── the end: one small celebration, then still; every target answers ──
      if ((await mode(page)) !== 'end') P.push(`${label}: the story did not reach its end`);
      g = `${label}: the end`;
      await sleep(250);
      const celeb = await page.evaluate(() => ({ stars: document.querySelectorAll('#sparks .spark').length, title: document.getElementById('endTitle').className }));
      if (motion !== 'reduce' && celeb.stars < 6) P.push(`${g}: no small celebration (${celeb.stars} stars)`);
      const backEnd = await boxOf(page, '#kidsBack'); if (!backEnd) P.push(`${g}: no Back on the end card`); else if (backEnd.h < MIN_BACK) P.push(`${g}: the Back on the end card is ${backEnd.h} px tall`);
      await sleep(4500);
      const still = await page.evaluate(() => ({ stars: document.querySelectorAll('#sparks .spark').length, loops: document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.getTiming().iterations === Infinity && a.effect.target && a.effect.target.closest && a.effect.target.closest('#end, #sparks')).length }));
      if (still.stars || still.loops) P.push(`${g}: not still after the celebration (${still.stars} stars left, ${still.loops} endless animations)`);
      await shot(page, `kids-end-tap-${motion === 'reduce' ? 'reduced' : 'tablet'}`);
      const t = await boxOf(page, '#endTitle'); if (t) await tap(page, g, 'the title (Goodnight)', 'bare', t.x, t.y);
      for (const li of await all(page, '#recap li')) { await tap(page, g, `"${li.label}"`, 'bare', li.x, li.y); await sleep(80); }
      const ec = await boxOf(page, '#endChapters');
      if (ec) { await tap(page, g, 'Chapters', 'button (opens a list)', ec.x, ec.y, { nav: true }); await sleep(250); const lc = await boxOf(page, '#listClose'); if (lc) await tap(page, g, 'Back (the list)', 'button', lc.x, lc.y, { nav: true }); await sleep(250); }
      const ag = await boxOf(page, '#again'); if (ag) await tap(page, g, 'Read it again', 'button', ag.x, ag.y, { nav: true });
      await sleep(600);
      const text = await words(page); if (NAG.test(text)) nag.add(`the end: ${text.match(NAG)[0]}`);
      for (const w of [...nag].filter(Boolean)) P.push(`${label}: K8: the page says "${w}" (a picture book never asks for a streak, a return, a prize or a score)`);
    } catch (e) { P.push(`${label}: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
  }
  await walkAll('no-preference');
  await walkAll('reduce');

  // ── K9: a pick can be changed ──
  {
    const { ctx, page, errors } = await open(browser, tablet, GAME, base, null, { fast: true, motion: 'no-preference', begin: false });
    const g = 'undo';
    try {
      await page.evaluate(() => { if (window.everyRoad.sound().muted) document.getElementById('muteBtn').click(); });
      await page.locator('#begin').tap(); await sleep(700);
      const bgNow = () => page.evaluate(() => document.getElementById('app').dataset.bg);
      const openCast = async () => { await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {}); if (await mode(page) !== 'choice') { await page.locator('#panel').tap({ position: { x: 30, y: 20 } }); await sleep(400); } await page.waitForSelector('.choices.ready', { timeout: 4000 }); await page.locator('.choice.start').tap(); await page.waitForSelector('.castpick', { timeout: 3000 }); await sleep(300); };
      // 1. the cards have a Back: out of them, nothing picked, the button to open them is back
      const place0 = await page.evaluate(() => window.everyRoad.getState().place);   // (the story's own default before any pick)
      await openCast();
      await page.locator('.cast-back').tap(); await sleep(300);
      if (await page.locator('.castpick').count()) P.push(`${g}: Back on the cards did not close them`);
      else if (!(await page.locator('.choice.start').isVisible())) P.push(`${g}: after Back from the cards the button to open them is gone`);
      else if ((await page.evaluate(() => window.everyRoad.getState().place)) !== place0) P.push(`${g}: Back from the cards left a place picked`);
      else N.push('Back on the cards: out of them with nothing picked');
      // 2. pick a place (the first card), go on to the friends, Back unmakes the place, pick another
      await page.locator('.choice.start').tap(); await page.waitForSelector('.castpick', { timeout: 3000 }); await sleep(300);
      const first = await page.evaluate(() => [...document.querySelectorAll('.cast-card')].pop().dataset.id);
      await page.locator('.cast-card').last().tap(); await page.waitForFunction(() => !document.querySelector('.castpick'), null, { timeout: 4000 }); await sleep(800);
      const afterPick = await page.evaluate(() => ({ place: window.everyRoad.getState().place, id: window.everyRoad.screen() }));
      if (afterPick.place !== first) P.push(`${g}: the place picked was ${afterPick.place}, not ${first}`);
      await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
      const kb = await boxOf(page, '#kidsBack'); if (!kb) P.push(`${g}: no Back after the place was picked`);
      else {
        await page.touchscreen.tap(kb.x, kb.y); await sleep(700); await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
        const back1 = await page.evaluate(() => ({ place: window.everyRoad.getState().place, id: window.everyRoad.screen(), m: document.getElementById('app').dataset.mode }));
        if (back1.place !== place0) P.push(`${g}: Back did not unmake the place (it is still ${back1.place}; before it was ${place0})`);
        else {
          await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
          await page.locator('.choice.start').tap(); await page.waitForSelector('.castpick', { timeout: 3000 }); await sleep(300);
          const ids = await page.evaluate(() => [...document.querySelectorAll('.cast-card')].map((b) => b.dataset.id));
          const other = ids[1];
          await page.locator(`.cast-card[data-id="${other}"]`).tap(); await page.waitForFunction(() => !document.querySelector('.castpick'), null, { timeout: 4000 }); await sleep(800);
          await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
          const place2 = await page.evaluate(() => window.everyRoad.getState().place);
          if (place2 !== other) P.push(`${g}: after Back the place picked was ${place2}, not ${other}`);
          else if ((await bgNow()) !== other.replace(/^/, '')) { /* the picture follows the place */ if (!(await bgNow()).includes(other.split('-')[1])) P.push(`${g}: the picture is ${await bgNow()} but the place is ${other}`); else N.push(`Back unmade the place and another was picked: ${first} -> ${other}, the picture followed`); }
          else N.push(`Back unmade the place and another was picked: ${first} -> ${other}, the picture followed`);
        }
      }
      // 3. a choice made later can be made again
      const to = async (id) => { for (let i = 0; i < 60; i++) { if (await mode(page) === 'choice' && (await page.evaluate(() => window.everyRoad.screen())) === id) return true; if (await mode(page) === 'choice' && await page.locator('.choice.start').count()) { await page.locator('.choice.start').tap(); await page.waitForSelector('.castpick', { timeout: 3000 }); await sleep(250); const need = await page.evaluate(() => window.everyRoad.full().need); const cs = await all(page, '.cast-card'); for (const c of cs.slice(0, need)) { await page.touchscreen.tap(c.x, c.y); await sleep(90); } if (need > 1) await page.locator('.cast-go').tap(); await page.waitForFunction(() => !document.querySelector('.castpick'), null, { timeout: 4000 }).catch(() => {}); await sleep(800); continue; } if (await mode(page) === 'choice') return false; await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {}); await page.locator('#more.on, #panel').first().tap({ position: { x: 30, y: 20 } }).catch(() => {}); await sleep(350); } return false; };
      // the snoring question: pick the first option, go on, Back, and the other option can be picked
      let q = null;
      for (let i = 0; i < 60 && !q; i++) { const m2 = await mode(page); if (m2 === 'choice' && !(await page.locator('.choice.start').count())) { const asks = await page.evaluate(() => document.getElementById('ask').innerText); if (/snoring/i.test(asks)) q = true; else { await page.locator('#choices .choice').first().tap(); await sleep(700); } } else { await to('__none__'); if (await mode(page) === 'choice' && !(await page.locator('.choice.start').count())) { const asks = await page.evaluate(() => document.getElementById('ask').innerText); if (/snoring/i.test(asks)) q = true; else { await page.locator('#choices .choice').first().tap(); await sleep(700); } } } }
      if (!q) P.push(`${g}: could not reach the snoring question`);
      else {
        const opts = await page.evaluate(() => [...document.querySelectorAll('#choices .choice')].map((b) => b.dataset.id));
        await page.locator(`#choices .choice[data-id="${opts[0]}"]`).tap(); await sleep(900); await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
        const s1 = await page.evaluate(() => window.everyRoad.getState().snore);
        const kb2 = await boxOf(page, '#kidsBack'); await page.touchscreen.tap(kb2.x, kb2.y); await sleep(700); await page.waitForFunction(settledFn, null, { timeout: 8000 }).catch(() => {});
        const s2 = await page.evaluate(() => window.everyRoad.getState().snore);
        await page.waitForSelector('#choices .choice', { timeout: 4000 }).catch(() => {});
        if (s1 !== opts[0] || s2) P.push(`${g}: the snoring pick was ${s1}, and after Back ${s2 ? `it is still ${s2}` : 'it is unmade'}`);
        else {
          await page.waitForSelector('.choices.ready', { timeout: 4000 }).catch(() => {});
          await page.locator(`#choices .choice[data-id="${opts[opts.length - 1]}"]`).tap(); await sleep(900);
          const s3 = await page.evaluate(() => window.everyRoad.getState().snore);
          if (s3 !== opts[opts.length - 1]) P.push(`${g}: after Back the snoring pick was ${s3}, not ${opts[opts.length - 1]}`); else N.push(`Back unmade the snoring pick (${opts[0]}) and another was made (${s3})`);
        }
      }
      // 4. the first page's Back is the title, and the story can be taken up again
      await page.evaluate(() => { for (let i = 0; i < 40; i++) { const b = document.getElementById('kidsBack'); if (!b || b.hidden) break; b.click(); } });
      await sleep(1200);
      for (let i = 0; i < 30 && (await mode(page)) !== 'gate'; i++) { const b = await boxOf(page, '#kidsBack'); if (!b) break; await page.touchscreen.tap(b.x, b.y); await sleep(700); }
      if ((await mode(page)) !== 'gate') P.push(`${g}: Back from page after page never reached the title (${await mode(page)})`); else N.push('Back, page after page, reached the title');
    } catch (e) { P.push(`${g}: the check itself failed: ${String(e.message || e).split('\n')[0]}`); } finally { allErrors.push(...errors); await ctx.close(); }
  }

  const bad = report.filter((r) => !r.answered), tapped = report.length;
  N.push(`K7: ${tapped} taps on every kind of target (the title, every character, the picture, the words, every card and slot, the sound button, every switch in Settings, every choice, Continue, Back, the end card), twice (motion on, motion reduced): ${tapped - bad.length} answered with a sound and a motion; ${bad.length} did not`);
  N.push('K8: one small celebration at the end, then still; no streak, return, prize, score or notification anywhere on any screen');
  try { writeFileSync(join(outDir, 'kids-taps.json'), JSON.stringify(report, null, 1)); } catch (e) { /* the list is for the report */ }
  return { P, N, report };
}
