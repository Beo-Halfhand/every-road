// Release, in a real browser: Chapter 1 is promoted while Chapter 2 stays on the preview; the public build carries
// Chapter 1 only, with its What's new line; then Chapter 1's words change (a live chapter may change words only),
// and a save made on the old words resumes on the same screen in the new ones.
//   node test/browser-release.mjs
import assert from 'node:assert/strict';
import { buildSite, buildData } from '../lib/build.mjs';
import { runChecks } from '../lib/check.mjs';
import { recordTranscripts } from '../lib/transcripts.mjs';
import { promote } from '../lib/release.mjs';
import { serveDir, launch, sleep, modeOf, PHONE } from '../lib/browser.mjs';
import { fixtureStory, cleanup, editText, read } from './helpers.mjs';

const dir = fixtureStory('release');
const { data } = buildData(dir, { quiet: true }); recordTranscripts(dir, { chapters: data.chapters }, data.config, { because: 'test' });
const checks = await runChecks(dir, { paths: 150 });
assert.ok(checks.every((r) => r.ok), checks.filter((r) => !r.ok).map((r) => `${r.name}: ${r.problems.join('; ')}`).join(' | '));
// The fixture's pictures are placeholder cards, and promote refuses a chapter that shows one (LESSONS.md: DRAFT ART):
// real pictures in their place first, as an author would.
{
  const { createRequire } = await import('node:module'); const sharp = createRequire(import.meta.url)('sharp');
  const { readFileSync: rf, writeFileSync: wf } = await import('node:fs'); const { join: jn } = await import('node:path');
  const mfPath = jn(dir, 'public/art/manifest.json'); const mf = JSON.parse(rf(mfPath, 'utf8')); let n = 0;
  for (const it of Object.values(mf.items)) if (/\.svg$/.test(it.src)) {
    const f = it.src.replace(/\.svg$/, '.webp'); n++;
    wf(jn(dir, 'public/art', f), await sharp({ create: { width: 640, height: 400, channels: 3, background: { r: 20 + n * 9, g: 30, b: 60 } } }).composite([{ input: { create: { width: 200, height: 120, channels: 3, background: { r: 200, g: 150, b: 60 } } }, left: 40 + n * 10, top: 200 }]).webp().toBuffer());
    it.src = f;
  }
  wf(mfPath, JSON.stringify(mf, null, 1));
}
const p = await promote(dir, 'ch1', { words: 'promote ch1', checks, deploy: false, log: () => {} });
const out = [];
let server = await serveDir(`${dir}/dist-public`);
const browser = await launch();
const settled = () => document.getElementById('more').classList.contains('on') || document.getElementById('app').dataset.mode !== 'line';
try {
  const ctx = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('two-rooms-muted', 'true'); localStorage.setItem('two-rooms-test-fast-reading', 'true'); } catch (e) {} });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
  await page.goto(server.base + '/'); await sleep(300);
  assert.equal(await page.locator('#news').innerText(), `What's new: ${p.text}`, 'the title screen carries the What\'s new line');
  await page.locator('#chaptersBtn').click(); await sleep(200);
  assert.equal(await page.locator('#chapters .chrow').count(), 1, 'the public build lists Chapter 1 only');
  assert.match(await page.locator('#chapters .listnote.news').innerText(), /What's new/);
  await page.locator('#listClose').click(); await sleep(100);
  // play to the hallway's first screen, and leave
  await page.locator('#begin').click(); await sleep(400);
  for (let i = 0; i < 60; i++) {
    const m = await modeOf(page);
    if (m === 'choice') { await page.evaluate(() => window.everyRoad.choose('wait')); await sleep(150); continue; }
    await page.waitForFunction(settled, null, { timeout: 10000 }).catch(() => {});
    if (/rain sounds closer/.test(await page.locator('#text').innerText())) break;
    await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(100);
  }
  assert.match(await page.locator('#text').innerText(), /In the dark hallway the rain sounds closer\./);
  const state = await ctx.storageState(); await ctx.close();
  out.push('ok    public build: Chapter 1 only, What\'s new on the title and Chapters screens');
  // Chapter 1's words change; the public build is made again
  editText(dir, 'content/ch1/story.ink', 'Rain on the window. Someone knocks', 'Rain runs down the window. Someone knocks');
  editText(dir, 'content/ch1/story.ink', 'In the dark hallway the rain sounds closer.', 'Out in the dark hallway, the rain sounds closer.');
  await buildSite(dir, { publicBuild: true }); server.close(); server = await serveDir(`${dir}/dist-public`);
  const ctx2 = await browser.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: { ...state, origins: state.origins.map((o) => ({ ...o, origin: server.base })) } });
  const page2 = await ctx2.newPage(); page2.on('pageerror', (e) => errors.push(String(e.message)));
  await page2.goto(server.base + '/'); await sleep(800);
  assert.match(await page2.locator('#begin').innerText(), /^continue$/i);
  await page2.locator('#begin').click(); await sleep(600);
  await page2.waitForFunction(settled, null, { timeout: 10000 }).catch(() => {});
  const now = await page2.locator('#text').innerText();
  assert.match(now, /Out in the dark hallway, the rain sounds closer\./, `an old save resumes on the same screen in the new words (got "${now.slice(0, 60)}")`);
  await page2.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(200);
  for (let i = 0; i < 30 && (await modeOf(page2)) !== 'end'; i++) { if ((await modeOf(page2)) === 'choice') await page2.evaluate(() => window.everyRoad.choose(window.everyRoad.listChoices().find((c) => !c.hidden).id)); else await page2.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(150); }
  assert.equal(await modeOf(page2), 'end');
  assert.equal(await page2.locator('#nextChapter').isVisible(), false, 'no Chapter 2 in the public build');
  assert.match(await page2.locator('#recap').innerText(), /You waited, and the knocking stopped/, 'the old save kept its Chapter 1 choice');
  assert.deepEqual(errors, []);
  await ctx2.close();
  out.push('ok    an old save resumes on the same screen after a live chapter\'s words change, and keeps its choices');
  out.push(`ok    promote: ${JSON.parse(read(dir, 'story.config.json')).chapters.map((c) => `${c.id} ${c.release}`).join(', ')}; ${JSON.parse(read(dir, 'dist-public/card.json')).line}`);
} finally { await browser.close(); server.close(); }
for (const l of out) console.log(l);
cleanup();
