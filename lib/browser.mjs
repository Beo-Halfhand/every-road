// Browser helpers for the checks that need a real page: a static server for a built dist/, a browser, and fast play.
import http from 'node:http';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';

const TYPES = { '.txt': 'text/plain; charset=utf-8', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' };
// api: an optional handler for the agent door (/agent/v1/...): ({ method, path, headers, body, query }) -> { status, body }.
// The engine's own door over a store in memory (engine/agents/door.js), so the together seat can be played and checked
// on this machine exactly as the Worker serves it.
export async function serveDir(dir, port = 0, { api = null } = {}) {
  const root = resolve(dir);
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local');
    // The door's MCP tools over HTTP, and connector links (worker/mcp-http.js), as the Worker serves them.
    const mc = api && url.pathname.match(/^\/agent\/mcp(?:\/c\/([^/]{1,80}))?\/?$/);
    if (mc) {
      const { createMcpHttp, memorySessions } = await import('../worker/mcp-http.js');
      if (!api.mcpSessions) api.mcpSessions = memorySessions();
      let text = ''; for await (const c of req) text += c;
      const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') h.set(k, v);
      const request = (q) => api({ method: q.method || 'GET', path: q.path, headers: { 'x-player-key': '', 'x-agent-key': '', ...(q.headers || {}) }, body: q.body || {}, query: q.query || {} });
      const out = await createMcpHttp({ request, sessions: api.mcpSessions, origin: `http://${req.headers.host}`, connector: mc[1] || '' })(new Request(`http://${req.headers.host}${url.pathname}`, { method: req.method, headers: h, body: req.method === 'POST' ? text : undefined }));
      const hs = {}; out.headers.forEach((v, k) => { hs[k] = v; }); res.writeHead(out.status, hs); res.end(await out.text()); return;
    }
    if (api && url.pathname.startsWith('/agent/v1')) {
      let text = ''; for await (const c of req) text += c;
      let body = {}; try { body = text ? JSON.parse(text) : {}; } catch (e) { res.writeHead(400, { 'content-type': 'application/json' }); res.end('{"error":"not JSON"}'); return; }
      const out = await api({ method: req.method, path: url.pathname, headers: { 'x-player-key': req.headers['x-player-key'] || '', 'x-agent-key': req.headers['x-agent-key'] || '' }, body, query: Object.fromEntries(url.searchParams) }).catch((e) => ({ status: 500, body: { error: String(e.message || e) } }));
      if (out.stream) {   // server-sent events, as the Worker sends them
        res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' });
        const stop = out.stream((ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`), () => res.end());
        req.on('close', stop); return;
      }
      if (res.destroyed || res.writableEnded) return;   // a held request whose asker has gone
      res.writeHead(out.status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(out.body)); return;
    }
    let p = decodeURIComponent(url.pathname); if (p.endsWith('/')) p += 'index.html';
    const f = join(root, p);
    if (!f.startsWith(root) || !existsSync(f)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
  });
  // Held requests (the live seat) keep their sockets open: closing the server lets them all go at once.
  const sockets = new Set(); server.on('connection', (so) => { sockets.add(so); so.on('close', () => sockets.delete(so)); });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => { if (api && api.stop) api.stop(); for (const so of sockets) so.destroy(); server.close(); } };
}
// The door for a build, over a store in memory, when the story turns outside agents on; null otherwise.
export async function localDoor(data) {
  const cfg = data.config || {};
  if (!(cfg.agents && cfg.agents.enabled && cfg.agents.outside)) return null;
  const { createAgentDoor, memoryHeld, mapData } = await import('../engine/agents/door.js');
  // A webhook on this machine may be plain http to this machine (the checks listen for one); the Worker's is https only.
  const { hookOk } = await import('../engine/agents/door.js');
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(3000) }).catch(() => {});
  return createAgentDoor({ held: memoryHeld(), contents: { chapters: data.chapters }, config: cfg, pictures: data.pictures || null, maps: data.graphs ? mapData(data.graphs) : null, post, allowHook: (u) => hookOk(u) || /^http:\/\/127\.0\.0\.1:\d+\//.test(String(u)) });
}
function cachedChromium() {
  for (const dir of [process.env.PLAYWRIGHT_BROWSERS_PATH, join(process.env.HOME || '', 'Library/Caches/ms-playwright'), join(process.env.HOME || '', '.cache/ms-playwright')].filter(Boolean)) {
    if (!existsSync(dir)) continue;
    for (const d of readdirSync(dir).filter((x) => x.startsWith('chromium_headless_shell-')).sort().reverse()) for (const sub of readdirSync(join(dir, d))) { const exe = join(dir, d, sub, 'chrome-headless-shell'); if (existsSync(exe)) return exe; }
  }
  return undefined;
}
// Silent, always (2026-11-17: a check's narration was heard in the earbuds of the person at the machine). No check
// may play to the speakers, in any engine. Two locks:
//   --mute-audio  Chromium's own switch. WebKit has none.
//   SILENT        an init script put on every page of every context this browser opens (newContext and newPage are
//                 wrapped below): Web Audio's last connection, into the speakers (ctx.destination), is sent through a
//                 node at zero gain instead, and every <audio>/<video> is muted as it plays. The page's sound still
//                 runs in full: the meters (window.everyRoad.meter(), analysers upstream of that last node) read the
//                 same levels, clips end when they end, beds load and loop. Only the speakers get nothing.
// A page shows it is under the lock with window.__EVERY_ROAD_SILENT__ (the browser checks refuse to run without it).
export const SILENT = `(() => {
  try {
    if (window.AudioNode && window.AudioDestinationNode && !AudioNode.prototype.__erSilent) {
      const connect = AudioNode.prototype.connect, sinks = new WeakMap();
      AudioNode.prototype.connect = function (dest, ...rest) {
        if (dest instanceof AudioDestinationNode) {
          let z = sinks.get(dest);
          if (!z) { z = dest.context.createGain(); z.gain.value = 0; connect.call(z, dest); sinks.set(dest, z); }
          return connect.call(this, z, ...rest);
        }
        return connect.call(this, dest, ...rest);
      };
      Object.defineProperty(AudioNode.prototype, '__erSilent', { value: true });
    }
    // An element routed into Web Audio (the voice at a speed other than 1x, 0.0.33) is silenced by the zero gain above,
    // like the rest of the graph; muting the element itself would also silence what the page measures of it (the voice's
    // watchdog would take it for a dropped voice). Every other element is muted as it plays.
    if (window.AudioContext && !AudioContext.prototype.__erSilentSrc) {
      const mk = AudioContext.prototype.createMediaElementSource;
      AudioContext.prototype.createMediaElementSource = function (el) { try { el.__erGraph = true; } catch (e) {} return mk.call(this, el); };
      Object.defineProperty(AudioContext.prototype, '__erSilentSrc', { value: true });
    }
    if (window.HTMLMediaElement) {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...a) { if (!this.__erGraph) { this.muted = true; this.volume = 0; } return play.apply(this, a); };
    }
    window.__EVERY_ROAD_SILENT__ = true;
  } catch (e) { /* the page goes on; the check that needs the flag fails */ }
})();`;
// The player's view (0.0.33): a preview build opens in dev by default (features.devDefault); every check's page sees the
// game as a player does unless its address asks for ?dev=1, or it deletes the flag in an init script of its own (to see
// the preview as its author does: the dev group's default check).
export const PLAYER_VIEW = 'window.erPlayerView = true;';
function silenced(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...a) => { const ctx = await newContext(...a); await ctx.addInitScript(SILENT); await ctx.addInitScript(PLAYER_VIEW); return ctx; };
  browser.newPage = async (opts = {}) => { const ctx = await browser.newContext(opts); const page = await ctx.newPage(); page.on('close', () => ctx.close().catch(() => {})); return page; };
  return browser;
}
// --mute-audio also keeps a machine with no free audio device from raising device errors in the page.
// engine: "chromium" (the default) or "webkit" (the engine under Safari: the nearest thing to an iPhone that runs on a
// desk. It is not an iPhone: no real finger, no iOS chrome, no Low Power Mode). EVERY_ROAD_BROWSER names it too.
export async function launch({ engine = process.env.EVERY_ROAD_BROWSER || 'chromium' } = {}) {
  let chromium, webkit; try { ({ chromium, webkit } = await import('playwright')); } catch (e) { throw new Error('the browser steps need Playwright (an optional dependency of every-road): npm install --save-dev playwright (version 1.65.0)'); }
  if (engine === 'webkit') { try { return silenced(await webkit.launch()); } catch (e) { throw new Error(`no WebKit for the checks yet: npx playwright install webkit (${String(e.message).split('\n')[0]})`); } }
  const args = ['--mute-audio'];
  try { return silenced(await chromium.launch({ args })); } catch (e) {
    const exe = cachedChromium();
    if (!exe) throw new Error('no browser for the checks yet: npx playwright install --only-shell chromium');
    return silenced(await chromium.launch({ executablePath: exe, args }));
  }
}
export const engineOf = (x) => { try { return (x.browser ? x.browser() : x).browserType().name(); } catch (e) { return 'chromium'; } };
// A finger for the checks: down(pt), move(pt), up(), tap(pt).
//   Chromium  a real finger, through the browser's own touch pipeline (slow: the CPU slowed that many times, as on a phone).
//   WebKit    Playwright can tap there (a real touch) but cannot hold a finger down or drag one. A press that is held
//             or dragged is the same pointer and touch events a finger sends, sent in the page at the finger's place:
//             the page's handlers, WebKit's layout, its timers and its drawing all run; its own gesture recogniser
//             (scroll, long-press, the callout) does not. `real` says which it was.
export async function fingerFor(ctx, page, { slow = 0 } = {}) {
  if (engineOf(ctx) === 'chromium') {
    const cdp = await ctx.newCDPSession(page); if (slow) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    const tp = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: Math.round(pt.x), y: Math.round(pt.y), id: 1 }] });
    const hand = { kind: 'a finger', real: true, down: (pt) => tp('touchStart', pt), move: (pt) => tp('touchMove', pt), up: () => tp('touchEnd') };
    hand.tap = async (pt) => { await hand.down(pt); await sleep(70); await hand.up(); };
    return hand;
  }
  const send = (type, pt = { x: 0, y: 0 }) => page.evaluate(({ type: kind, x, y }) => {
    const H = window.__finger || (window.__finger = { el: null });
    const fire = (target, name, px, py) => {
      target.dispatchEvent(new PointerEvent(name, { bubbles: true, cancelable: true, composed: true, clientX: px, clientY: py, screenX: px, screenY: py, pointerId: 11, pointerType: 'touch', isPrimary: true, button: name === 'pointermove' ? -1 : 0, buttons: name === 'pointerup' ? 0 : 1, width: 24, height: 24, pressure: name === 'pointerup' ? 0 : 0.5 }));
      try {   // the touch events a phone sends beside them
        const T = new Touch({ identifier: 11, target, clientX: px, clientY: py, pageX: px, pageY: py, radiusX: 12, radiusY: 12 }); const list = name === 'pointerup' ? [] : [T];
        target.dispatchEvent(new TouchEvent({ pointerdown: 'touchstart', pointermove: 'touchmove', pointerup: 'touchend' }[name], { bubbles: true, cancelable: true, composed: true, touches: list, targetTouches: list, changedTouches: [T] }));
      } catch (e) { /* no touch events in this build: the pointer events are the press */ }
    };
    if (kind === 'down') { const el = document.elementFromPoint(x, y) || document.body; Object.assign(H, { el, x, y, x0: x, y0: y, moved: 0 }); fire(el, 'pointerdown', x, y); }
    else if (kind === 'move' && H.el) { H.moved = Math.max(H.moved, Math.hypot(x - H.x0, y - H.y0)); H.x = x; H.y = y; fire(H.el, 'pointermove', x, y); }
    else if (kind === 'up' && H.el) {
      const el = H.el; H.el = null; fire(el, 'pointerup', H.x, H.y);
      if (H.moved < 10) { const over = document.elementFromPoint(H.x, H.y); if (over && (over === el || el.contains(over) || over.contains(el))) over.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: H.x, clientY: H.y, detail: 1 })); }   // a finger that did not move: the click a tap ends in
    }
  }, { type, x: Math.round(pt.x), y: Math.round(pt.y) });
  const hand = { kind: 'a finger (its events sent in the page)', real: false, down: (pt) => send('down', pt), move: (pt) => send('move', pt), up: () => send('up') };
  hand.tap = (pt) => page.touchscreen.tap(Math.round(pt.x), Math.round(pt.y));   // a tap is a real touch here too
  return hand;
}
export const PHONE = { name: 'phone', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
export const DESKTOP = { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function newPage(browser, vp, { init = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
  if (init) await ctx.addInitScript(init.fn, init.arg);
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  return { ctx, page, errors };
}
export const modeOf = (page) => page.evaluate(() => document.getElementById('app').dataset.mode);
// Plays fast: taps the text panel through lines and takes each pick through the window.everyRoad seam (no timers).
export async function playFast(page, picks, { untilEnds = 1 } = {}) {
  let k = 0, ends = 0;
  for (let guard = 0; guard < 2500; guard++) {
    const mode = await modeOf(page);
    if (mode === 'end') { ends++; if (ends >= untilEnds) return 'end'; await page.locator('#nextChapter').click(); await sleep(250); continue; }
    if (mode === 'choice') { const id = picks[k++]; await page.evaluate((x) => window.everyRoad.choose(x), id); await sleep(110); continue; }
    if (await page.locator('#povcard:not([hidden])').count()) { await page.mouse.click(20, 20); await sleep(120); continue; }
    if (await page.evaluate(() => { const o = window.everyRoad.observe(); if (!(o && o.find)) return false; document.querySelectorAll('.spot.need:not(.found)').forEach((b) => b.click()); return true; })) await sleep(250);   // a find: every glint first
    await page.locator('#panel').click({ position: { x: 40, y: 30 } }); await sleep(28);
  }
  return 'guard';
}
