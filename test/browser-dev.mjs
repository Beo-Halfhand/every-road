// The dev tools, in a real browser, on the two-chapter test story: the dev bar with Back, the screen ID, the Test map
// and the Journal.
// Back goes one screen at a time and unmakes a choice; the Test map opens any scene or any screen that needs input; the
// Journal opens the screen where a choice was made; a
// press-and-hold can be played, stepped back to with Back, and played again without restarting the chapter (real
// mouse and real touch); a real save is never touched; none of it is in a public build or without ?dev=1. Dev mode
// stays with the tab once ?dev=1 has opened it (five screens, the browser's Back twice, a reload, an address that has
// lost ?dev=1, back from the choice map and the make page), until ?dev=0.
//   node test/browser-dev.mjs
import assert from 'node:assert/strict';
import { buildSite } from '../lib/build.mjs';
import { serveDir, launch, sleep, modeOf, PHONE, DESKTOP } from '../lib/browser.mjs';
import { fixtureStory, cleanup, read, editJson } from './helpers.mjs';

const dir = fixtureStory('dev');
const { dist } = await buildSite(dir, { log: () => {} });
const server = await serveDir(dist); const browser = await launch();
const out = [];
const settled = () => document.getElementById('more').classList.contains('on') || document.getElementById('app').dataset.mode !== 'line';
try {
  for (const vp of [PHONE, DESKTOP]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('two-rooms-muted', 'true'); localStorage.setItem('two-rooms-run-1', JSON.stringify({ marker: 'a real save' })); } catch (e) {} });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
    const cdp = vp.hasTouch ? await ctx.newCDPSession(page) : null;
    const id = () => page.locator('#devShot').innerText();
    const text = () => page.locator('#text').innerText();
    const picks = () => page.evaluate(() => window.everyRoad.getState().choices.join(','));
    const tap = async () => { await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(80); };
    const down = async (sel) => { const b = await page.locator(sel).boundingBox(); const pt = { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...pt, id: 1 }] }); else { await page.mouse.move(pt.x, pt.y); await page.mouse.down(); } };
    const up = async () => { if (cdp) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); };

    // without ?dev=1 there is no dev bar
    await page.goto(server.base + '/'); await sleep(300);
    assert.equal(await page.locator('.devbar').count(), 0, 'no dev bar without ?dev=1');
    await page.goto(server.base + '/?dev=1'); await sleep(300);
    assert.equal(await page.locator('.devbar').count(), 1, 'the dev bar is there with ?dev=1');
    assert.ok(await page.locator('#devBack').isDisabled(), 'nothing to go back to on the title screen');

    // the screen ID, and Back one screen at a time
    await page.locator('#begin').click(); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(200);
    assert.equal(await id(), '1·1·1'); const first = await text();
    assert.equal(await modeOf(page), 'choice', 'the test story opens on a choice under its first screen');
    await page.locator('#choices .choice').first().click(); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(350);
    assert.equal(await id(), '1·1·2'); assert.equal(await picks(), 'open'); const second = await text();
    await tap(); assert.equal(await id(), '1·2·1', 'a new scene starts its count again');
    await page.locator('#devBack').click(); await sleep(400);
    assert.equal(await id(), '1·1·2'); assert.equal(await text(), second, 'Back shows the screen before');
    await page.locator('#devBack').click(); await sleep(400);
    assert.equal(await id(), '1·1·1'); assert.equal(await text(), first); assert.equal(await modeOf(page), 'choice'); assert.equal(await picks(), '', 'Back unmakes the choice');
    assert.ok(await page.locator('#devBack').isDisabled(), 'the first screen has nothing before it');
    await page.locator('#choices .choice').nth(1).click(); await sleep(450); assert.equal(await picks(), 'wait', 'and the other option can be taken');

    // the Test map: every scene, and every screen that needs input, with its kind
    await page.locator('#devTestMap').click(); await sleep(300);
    const rows = await page.locator('#devTestMapSheet .tmap-row').evaluateAll((els) => els.map((e) => `${e.querySelector('.tmap-id').textContent} ${e.dataset.point} ${e.dataset.kind}`));
    assert.deepEqual(rows, ['1·1·1 door plain choice', '1·2·2 shut hold', '1·2·4 candle plain choice', '2·1·2 tell timed choice'], `the Test map lists the input screens (${rows.join(' | ')})`);
    assert.equal(await page.locator('#devTestMapSheet .tmap-scene').count(), 4, 'two scenes in each chapter');
    await page.locator('#devTestMapSheet .tmap-row[data-point="shut"]').click(); await sleep(500);
    assert.equal(await modeOf(page), 'choice'); assert.equal(await id(), '1·2·2');
    assert.match(await text(), /front door has come open again/, 'a jump to a choice shows the passage it sits under');
    assert.equal(await page.locator('#devTestMapSheet').count(), 0, 'the sheet closes on a jump');

    // the hold, with real input; then Back to it and again, without restarting the chapter
    for (const round of [1, 2, 3]) {
      await page.waitForSelector('.choice.hold', { timeout: 4000 }); await sleep(round === 1 ? 600 : 100);
      await down('.choice.hold');
      await page.waitForFunction(() => document.getElementById('app').dataset.mode !== 'choice', null, { timeout: 5000 });
      await up(); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(200);
      assert.equal((await picks()).split(',').pop(), 'push', `round ${round}: the hold took the held option`);
      assert.match(await page.locator('.devstrip').innerText(), /hold · /, 'the dev strip says what the hold saw');
      await page.locator('#devBack').click(); await sleep(450);
      assert.equal(await modeOf(page), 'choice', `round ${round}: Back returns to the hold`); assert.equal(await id(), '1·2·2');
    }
    // a press that lands off the button is named
    const r = await page.locator('#ask').boundingBox();
    if (cdp) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(r.x + 20), y: Math.round(r.y + 8), id: 1 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else await page.mouse.click(r.x + 20, r.y + 8);
    await sleep(150); assert.match(await page.locator('.devstrip').innerText(), /landed on #ask, not on the hold button/);

    // the Journal: every choice in this run, each opening the screen where it was made
    await page.locator('#devJournal').click(); await sleep(400);
    const jrows = await page.locator('#devJournalSheet .journal-row').evaluateAll((els) => els.map((e) => `${e.dataset.id} ${e.dataset.point}`));
    assert.ok(jrows.length >= 1 && jrows[0] === '1·1·1 door', `the Journal lists this run's choices from the first (${jrows.join(' | ')})`);
    await page.locator('#devJournalSheet .journal-row[data-point="door"]').click(); await sleep(500);
    assert.equal(await modeOf(page), 'choice'); assert.equal(await id(), '1·1·1', 'a Journal row opens the screen where that choice was made'); assert.equal(await picks(), '', 'with the choice not yet made');
    await page.locator('#choices .choice').first().click(); await sleep(450);

    // a scene of Chapter 2, and Back across the chapter line
    await page.locator('#devTestMap').click(); await sleep(250);
    await page.locator('#devTestMapSheet .tmap-scene[data-ch="ch2"]').first().click(); await sleep(600);
    if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(300); }
    assert.equal(await id(), '2·1·1');
    // a jump back into Chapter 1, and Backspace is Back in the dev sandbox
    if (!vp.hasTouch) { await page.locator('#devTestMap').click(); await sleep(200); await page.locator('#devTestMapSheet .tmap-row[data-point="candle"]').click(); await sleep(500); assert.equal(await id(), '1·2·4'); assert.ok(await page.locator('#devBack').isDisabled(), 'Back goes as far as where you came in'); await page.locator('#choices .choice').first().click(); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(400); assert.equal(await id(), '1·2·5'); await page.keyboard.press('Backspace'); await sleep(450); assert.equal(await id(), '1·2·4', 'Backspace is Back in the dev sandbox'); assert.equal(await modeOf(page), 'choice'); }

    assert.equal(await page.evaluate(() => localStorage.getItem('two-rooms-run-1')), JSON.stringify({ marker: 'a real save' }), 'the real save was never touched');
    assert.deepEqual(errors, [], `page errors: ${errors.join('; ')}`);
    out.push(`ok    ${vp.name}: dev bar, screen ID, Back (a choice unmade), Test map (4 input screens, 4 scenes), Journal jump, the hold played three times through Back with real ${cdp ? 'touch' : 'mouse'}`);
    await ctx.close();
  }
  // Dev mode stays with the tab: once a page has opened with ?dev=1 it is on whatever the address does, until ?dev=0.
  for (const vp of [PHONE, DESKTOP]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch, reducedMotion: 'reduce' });
    await ctx.addInitScript(() => { try { localStorage.setItem('two-rooms-muted', 'true'); localStorage.setItem('two-rooms-run-1', JSON.stringify({ marker: 'a real save' })); } catch (e) {} });
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
    const bar = () => page.locator('.devbar').count();
    const step = async () => { if ((await modeOf(page)) === 'choice') { const c = await page.evaluate(() => window.everyRoad.listChoices().find((x) => !x.hidden).id); await page.evaluate((x) => window.everyRoad.choose(x), c); } else await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(300); };
    await page.goto(server.base + '/?dev=1'); await sleep(300);
    await page.locator('#begin').click(); await page.waitForFunction(settled, null, { timeout: 8000 }); await sleep(200);
    for (let i = 0; i < 5; i++) await step();                                  // five screens
    const before = await page.locator('#devShot').innerText();
    await page.goBack(); await sleep(450); await page.goBack(); await sleep(450);   // the browser's own Back, twice
    assert.equal(await bar(), 1, 'the dev bar is still there after the browser\'s Back'); assert.notEqual(await page.locator('#devShot').innerText(), before, 'and Back stepped the game back');
    await page.reload(); await sleep(400);
    assert.equal(await bar(), 1, 'the dev bar is still there after five screens, Back twice and a reload');
    // the address loses ?dev=1 (a bookmark made of a rewritten address, a link back into the game): still dev mode
    await page.evaluate(() => history.replaceState(null, '', location.pathname)); await page.reload(); await sleep(400);
    assert.equal(await bar(), 1, 'dev mode stays on in this tab when the address loses ?dev=1'); assert.ok(/[?&]dev=1/.test(page.url()), 'and ?dev=1 is put back in the address, so a bookmark opens the sandbox');
    assert.match(await page.title(), /dev sandbox/);
    await page.goto(server.base + '/map/?run=local'); await sleep(400); await page.locator('#mapBack').click(); await sleep(700);
    assert.equal(await bar(), 1, 'back from the choice map by its own button: still dev mode'); assert.ok(/[?&]dev=1/.test(page.url()) && !/go=/.test(page.url()), `the address is tidy after it (${page.url().replace(server.base, '')})`);
    await page.goto(server.base + '/make/'); await sleep(300); await page.locator('.make-back').click(); await sleep(500);
    assert.equal(await bar(), 1, 'back from the make page by its own link: still dev mode');
    // A new tab (the make page opens in one; a playtest, 2026-11-15: dev mode kept dropping): dev mode goes with it, for
    // twelve hours in this browser, until a page opens with ?dev=0.
    const other = await ctx.newPage(); await other.goto(server.base + '/'); await sleep(300);
    assert.equal(await other.locator('.devbar').count(), 1, 'a new tab in this browser is in dev mode too'); await other.close();
    await page.goto(server.base + '/?dev=0'); await sleep(300);
    assert.equal(await bar(), 0, '?dev=0 leaves dev mode');
    await page.goto(server.base + '/'); await sleep(300);
    assert.equal(await bar(), 0, 'and it stays off in this tab afterwards');
    const third = await ctx.newPage(); await third.goto(server.base + '/'); await sleep(300);
    assert.equal(await third.locator('.devbar').count(), 0, 'and in a new tab'); await third.close();
    assert.equal(await page.evaluate(() => localStorage.getItem('two-rooms-run-1')), JSON.stringify({ marker: 'a real save' }), 'the real save was never touched');
    assert.deepEqual(errors, [], `page errors: ${errors.join('; ')}`);
    out.push(`ok    ${vp.name}: dev mode stays on: five screens, the browser's Back twice, a reload, an address without ?dev=1, back from the choice map and the make page, a new tab; ?dev=0 leaves it, in this tab and the next`);
    await ctx.close();
  }
  // a public build has none of it
  editJson(dir, 'story.config.json', (c) => { c.chapters[0].release = 'live'; });
  await buildSite(dir, { publicBuild: true, log: () => {} });
  const js = read(dir, 'dist-public/game.js');
  for (const word of ['devBack', 'devTestMap', 'devJournal', 'tmap-row', 'DEV SANDBOX', 'not on the hold button', 'dev-tab']) assert.ok(!js.includes(word), `a public build has no "${word}"`);
  {   // and ?dev=1 does nothing on it
    const pub = await serveDir(`${dir}/dist-public`); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
    try { await page.goto(pub.base + '/?dev=1'); await sleep(400); assert.equal(await page.locator('.devbar').count(), 0, '?dev=1 does nothing on a public build'); assert.equal(await page.evaluate(() => sessionStorage.length), 0, 'and the tab remembers nothing'); assert.doesNotMatch(await page.title(), /dev sandbox/); }
    finally { await ctx.close(); pub.close(); }
  }
  out.push('ok    a public build carries none of the dev tools');
} catch (e) { out.push(`FAIL  ${e.message}`); process.exitCode = 1; } finally { await browser.close(); server.close(); cleanup(); }
console.log(out.join('\n'));
