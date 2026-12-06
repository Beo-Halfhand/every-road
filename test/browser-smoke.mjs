// A real browser plays a built two-chapter story at phone and desktop sizes: the title screen, a choice, the end
// card and its recap, the next chapter's narrator card, the choice map, the dev sandbox. Fails on any page error.
//   npm run smoke      (needs a Chromium for Playwright; a cached headless shell is found on its own)
import assert from 'node:assert/strict';
import { buildSite } from '../lib/build.mjs';
import { serveDir, launch, newPage, PHONE, DESKTOP, sleep, modeOf } from '../lib/browser.mjs';
import { tmpStory, cleanup, addChapterTwo, editJson } from './helpers.mjs';

const dir = tmpStory('smoke', (d) => addChapterTwo(d));
await buildSite(dir);
const server = await serveDir(`${dir}/dist`);
const browser = await launch();
const results = [];
async function tapUntil(page, want) {
  for (let i = 0; i < 60; i++) {
    const m = await modeOf(page); if (m === want) return;
    if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(150); continue; }
    await page.locator('#panel').click({ position: { x: 30, y: 20 } }); await sleep(120);
  }
  throw new Error(`never reached "${want}" (stuck in "${await modeOf(page)}")`);
}
try {
  for (const vp of [PHONE, DESKTOP]) {
    const { page, errors, ctx } = await newPage(browser, vp);
    await page.goto(`${server.base}/`);
    assert.equal(await page.locator('.gate-title').innerText(), 'Test smoke');
    await page.locator('#begin').click(); await sleep(800);
    await tapUntil(page, 'choice');
    assert.equal(await page.locator('#ask').innerText(), 'Do you open it?');
    await page.locator('.choice.ready, .choices.ready .choice').first().waitFor();
    await page.locator('.choices.ready .choice', { hasText: 'Wait' }).click();
    await tapUntil(page, 'end');
    assert.match(await page.locator('#recap').innerText(), /You waited, and the knocking stopped/);
    assert.equal(await page.locator('#nextChapter').isVisible(), true);
    await page.locator('#nextChapter').click(); await sleep(400);
    assert.equal(await page.locator('#povcard').isVisible(), true, 'Chapter 2 opens on the narrator\'s card');
    assert.match(await page.locator('#povcardName').innerText(), /neighbour/i);
    await page.mouse.click(20, 20); await sleep(300);
    await tapUntil(page, 'choice');
    assert.match(await page.locator('#text').innerText(), /stayed shut all night/, 'Chapter 2 remembers the Chapter 1 choice');
    assert.match(await page.locator('#crumb').innerText(), /Chapter 2 · Neighbour · Next door/);
    await page.locator('.choices.ready .choice', { hasText: 'Tell' }).click();
    await tapUntil(page, 'end');
    const href = await page.locator('#mapLink').getAttribute('href');
    await page.goto(`${server.base}/${href}`); await sleep(600);
    assert.match(await page.locator('#mapTitle').innerText(), /Chapter 2/);
    assert.equal(await page.locator('.map-opt.taken').count() >= 1, true, 'the map lights the pick');
    await page.goto(`${server.base}/map/?run=local&ch=ch1`); await sleep(500);
    assert.equal(await page.locator('.map-opt.taken', { hasText: 'Wait' }).count(), 1);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: server.base });
    await page.locator('#mapCopy').click(); await sleep(300);
    const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => page.locator('#mapCopyText').inputValue());
    const m = JSON.parse(copied);
    assert.equal(m.kind, 'every-road map'); assert.deepEqual(m.chapters.map((c) => c.choices.map((x) => x.picked)), [['Wait'], ['Tell']], 'Copy my map: both chapters\' picks, in words');
    assert.ok(!/"answer"\s*:|"told"\s*:/.test(copied), 'no hidden value in the copy');
    await page.goto(`${server.base}/?dev=1`); await sleep(400);
    assert.equal(await page.locator('.devtag').count(), 1, 'the dev sandbox is in a preview build');
    await page.screenshot({ path: `${dir}/smoke-${vp.name}.png` });
    assert.deepEqual(errors, [], `${vp.name}: page errors`);
    results.push(`${vp.name}: played both chapters, end cards, narrator card, choice map, Copy my map, dev sandbox; no page errors`);
    await ctx.close();
  }
  // The bare story re-themed from the config alone: a light page, another accent, another face.
  const themed = tmpStory('themed', (d) => editJson(d, 'story.config.json', (c) => { c.theme = { colors: { ink: '#f4efe6', panel: '#ebe4d8', text: '#1d1b18', dim: '#5d574e', accent: '#2f6f8f', accentDeep: '#1f4f66', surface: '#fffaf2', surfaceHi: '#e3eef3', onAccent: '#ffffff', note: '#1f4f66', warn: '#b3261e' }, fonts: { prose: 'Georgia, serif', ui: 'Verdana, sans-serif' } }; }));
  await buildSite(themed);
  const s2 = await serveDir(`${themed}/dist`);
  try {
    const { page, errors, ctx } = await newPage(browser, PHONE);
    await page.goto(`${s2.base}/`); await sleep(300);
    const look = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, title: getComputedStyle(document.querySelector('.gate-title')).color, font: getComputedStyle(document.querySelector('.gate-title')).fontFamily, btn: getComputedStyle(document.getElementById('begin')).fontFamily }));
    assert.equal(look.bg, 'rgb(244, 239, 230)'); assert.equal(look.title, 'rgb(29, 27, 24)'); assert.match(look.font, /Georgia/); assert.match(look.btn, /Verdana/);
    await page.screenshot({ path: `${themed}/themed-phone.png` });
    assert.deepEqual(errors, []); await ctx.close();
    results.push(`phone: the bare story re-themed from story.config.json alone (page ${look.bg}, title ${look.title}, ${look.font.split(',')[0]} and ${look.btn.split(',')[0]})`);
  } finally { s2.close(); }
} finally { await browser.close(); server.close(); }
for (const r of results) console.log(`ok    ${r}`);
cleanup();
