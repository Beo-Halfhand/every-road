// every-road card: the link card for X and other sites (og:image / twitter:image), 1200x630 JPEG, made from a real
// screen of the game: the scene's picture and a real question with its choices, nothing redrawn, the title, the
// chapters line and the credit beside it in the game's own type and colours.
//
//   every-road card [--ch ch1] [--scene scene1] [--at "<words in an option>"] [--sub "<line>"]
//
// 1. Builds the preview and opens the dev sandbox (its own save slot, so no real save is touched) at a chapter's scene
//    on a phone screen, plays to the first choice (or the first whose options match --at), and photographs it.
// 2. Cuts two bands from that photograph (the picture at the top; the question to its last option) and sets them
//    beside the words. Writes public/social-card.jpg; the build then gives its address a hash (?v=…), so no site
//    shows a stale card. The full phone screen and the card PNG are kept in art/social/.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSite } from './build.mjs';
import { serveDir, launch, sleep } from './browser.mjs';

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export async function makeCard(root, { ch = null, scene = null, at = null, sub = null, log = console.log } = {}) {
  const { data, dist, devAllowed } = await buildSite(root);
  if (!devAllowed) throw new Error('the card is made from the dev sandbox, and features.dev is off in story.config.json');
  const cfg = data.config;
  const chId = ch || data.chapters[0].id; const c = data.chapters.find((x) => x.id === chId);
  if (!c) throw new Error(`no chapter "${chId}"`);
  const sceneId = scene || c.meta.scenes[0].id;
  if (!c.meta.scenes.some((s) => s.id === sceneId)) throw new Error(`${chId} has no scene "${sceneId}"`);
  const AT = at ? new RegExp(at, 'i') : null;
  const keep = join(root, 'art/social'); mkdirSync(keep, { recursive: true });
  const phonePng = join(keep, 'card-phone.png'), cardPng = join(keep, 'card.png'), out = join(root, 'public/social-card.jpg');
  mkdirSync(join(root, 'public'), { recursive: true });
  const server = await serveDir(dist); const browser = await launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await ctx.addInitScript(([k, d]) => { try { localStorage.setItem(k, 'true'); localStorage.setItem(d, '"off"'); } catch (e) {} }, [`${cfg.game}-muted`, `${cfg.game}-demo-notes`]);   // the card shows the story: no demo notes
    const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e.message)));
    await page.goto(`${server.base}/?dev=1`, { waitUntil: 'load' }); await sleep(400);
    await page.locator('#chaptersBtn').click(); await sleep(300);
    await page.locator(`#chapters .chrow[data-ch="${chId}"] .chscene`).selectOption(sceneId);
    await page.locator(`#chapters .chrow[data-ch="${chId}"] .chgo.dev`).first().click(); await sleep(1200);
    const mode = () => page.evaluate(() => document.getElementById('app').dataset.mode);
    let found = false;
    for (let guard = 0; guard < 600 && !found; guard++) {
      if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(300); continue; }
      const m = await mode();
      if (m === 'end') break;
      if (m === 'choice') {
        await page.waitForSelector('.choices.ready', { timeout: 5000 }).catch(() => {});
        const texts = await page.locator('#choices .choice').allInnerTexts();
        if (!AT || texts.some((t) => AT.test(t))) { found = true; break; }
        const id = await page.evaluate(() => window.everyRoad.listChoices().find((x) => !x.hidden).id);
        await page.evaluate((x) => window.everyRoad.choose(x), id); await sleep(300); continue;
      }
      await page.waitForFunction(() => document.getElementById('more').classList.contains('on') || document.getElementById('app').dataset.mode !== 'line', null, { timeout: 20000 }).catch(() => {});
      if ((await mode()) !== 'line') continue;
      await sleep(120); await page.locator('#panel').click({ position: { x: 40, y: 30 } }).catch(() => {}); await sleep(120);
    }
    if (!found) throw new Error(`never reached a choice${AT ? ` with an option matching "${at}"` : ''} from ${chId} ${sceneId}`);
    await page.evaluate(() => document.getElementById('app').classList.remove('devbar-on'));   // the dev bar's room at the foot of the panel: not in the picture
    await page.addStyleTag({ content: '.devbar, .devtag, #devBtn, .devstrip, #timer, .demopill { display: none !important; }' });   // the sandbox's own marks, a countdown bar mid-drain, and demo mode's pill
    await page.evaluate(() => { if (window.everyRoad.timing()) document.getElementById('timer').hidden = true; });
    await page.mouse.move(0, 0); await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
    await sleep(2500);
    const crumb = await page.locator('#crumb').innerText();
    const bands = await page.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const crumbTop = r(document.getElementById('crumb')).top;
      const ask = document.getElementById('ask'); const btns = [...document.querySelectorAll('#choices .choice')];
      return { art: [0, Math.floor(crumbTop - 6)], ask: [Math.floor(r(ask).top - 10), Math.ceil(r(btns[btns.length - 1]).bottom + 12)] };
    });
    await page.screenshot({ path: phonePng });
    // The picture band. A long passage makes the text panel tall and leaves only a strip of the picture showing, so
    // the picture is photographed once more with the panel and the buttons out of the way: the same screen, the same
    // picture, the part of it a short passage would have shown.
    const ART_MIN = 300;
    let artShot = null;
    if (bands.art[1] - bands.art[0] < ART_MIN) {
      await page.addStyleTag({ content: '#panel, .tools, #portrait, #pov, #spots, #spotline { visibility: hidden !important; }' });
      await sleep(300); const artPng = join(keep, 'card-art.png'); await page.screenshot({ path: artPng });
      artShot = `data:image/png;base64,${readFileSync(artPng).toString('base64')}`; bands.art = [0, ART_MIN];
    }
    if (errors.length) throw new Error(`page errors while making the card: ${errors.join('; ')}`);
    await ctx.close();

    const shot = `data:image/png;base64,${readFileSync(phonePng).toString('base64')}`;
    const artH = bands.art[1] - bands.art[0], askH = bands.ask[1] - bands.ask[0];
    const k = (630 - 28 - 10) / (artH + askH), colW = Math.round(390 * k);
    const band = ([y0, y1], img = shot) => `<div class="band" style="height:${Math.round((y1 - y0) * k)}px;background-image:url(${img});background-size:${Math.round(390 * k)}px ${Math.round(844 * k)}px;background-position:0 ${-Math.round(y0 * k)}px"></div>`;
    const th = cfg.theme, col = th.colors;
    const n = data.chapters.length;
    const line = sub || (n === 1 ? 'A story game · Chapter 1' : `A story game · Chapters 1 to ${n}`);
    const html = `<!doctype html><meta charset="utf-8"><style>
  :root { --prose: ${th.fonts.prose}; --ui: ${th.fonts.ui}; }
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: ${col.ink}; }
  .bg { position: absolute; inset: -40px; background: url(${artShot || shot}) 0 0 / 1290px auto no-repeat; filter: blur(26px) brightness(.42) saturate(1.2); }
  .left { position: absolute; left: 64px; top: 0; bottom: 0; width: ${1200 - colW - 14 - 64 - 48}px; display: flex; flex-direction: column; justify-content: center; }
  h1 { margin: 0 0 22px; font: 600 ${cfg.title.length > 22 ? 58 : 74}px/1.04 var(--prose); color: ${col.text}; letter-spacing: -.01em; overflow-wrap: break-word; }
  .sub { margin: 0 0 14px; font: 700 30px/1.25 var(--ui); color: ${col.accent}; }
  .credit { margin: 0; font: 500 24px/1.3 var(--ui); color: ${col.text}; opacity: .78; }
  .where { margin: 26px 0 0; font: 600 18px/1.3 var(--ui); letter-spacing: .08em; text-transform: uppercase; color: ${col.text}; opacity: .55; }
  .col { position: absolute; right: 14px; top: 14px; width: ${colW}px; display: flex; flex-direction: column; gap: 10px; }
  .band { width: ${colW}px; background-repeat: no-repeat; border-radius: 14px; box-shadow: 0 10px 40px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.12); }
</style><div class="bg"></div>
<div class="left"><h1>${esc(cfg.title)}</h1><p class="sub">${esc(line)}</p>${cfg.credit ? `<p class="credit">${esc(cfg.credit)}</p>` : ''}<p class="where">${esc(crumb)}</p></div>
<div class="col">${band(bands.art, artShot || shot)}${band(bands.ask)}</div>`;
    const cctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
    const card = await cctx.newPage(); await card.setContent(html, { waitUntil: 'load' }); await sleep(300);
    await card.screenshot({ path: cardPng });
    await card.screenshot({ path: out, type: 'jpeg', quality: 86 });
    await cctx.close();
    log(`card: ${crumb} | ${out.replace(root + '/', '')} (1200x630); the phone screen and the PNG are in art/social/`);
    const rebuilt = await buildSite(root);
    return { out, crumb, image: rebuilt.card.image };
  } finally { await browser.close(); server.close(); }
}
