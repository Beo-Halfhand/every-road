// Release: the preview deploy, and promote (a chapter goes live, on the author's typed words).
//
// Two Workers on the author's own Cloudflare account, with different addresses so preview saves and public saves
// never mix:
//   <workers.preview>  (default "<game>-preview")  every chapter, the dev sandbox, never indexed. deploy goes here only.
//   <workers.live>     (default "<game>")          only chapters released "live". Only promote goes here.
// The Worker settings are written fresh into build/ on every deploy, from story.config.json and this engine's own
// files, so a tag bump of the engine never leaves a stale path behind. The author logs in to Cloudflare themselves
// (npx wrangler login); nothing here reads, prints or stores a key.
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, rmSync } from 'node:fs';
import { mapData } from '../engine/agents/door.js';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { ENGINE, buildSite, buildData, distOf } from './build.mjs';
import { readConfig, CONFIG_FILE } from './config.mjs';
import { freezeLive } from './checks/frozen.mjs';
import { checkForbidden } from './checks/forbidden.mjs';
import { signedOff } from './checks/plans.mjs';
import { standIns, standInSounds, checkRelease } from './checks/release.mjs';
import { walk } from './walk.mjs';

// A release is made from what is committed (LESSONS.md: another tab's unsaved work once went live with a release).
// The story's folder, if it is in a git repository, must have no change that is not committed. EVERY_ROAD_DIRTY_OK=1
// lets a test or a first try through. Returns the commit, or '' when the folder is not in git.
export function cleanTree(root) {
  const inGit = spawnSync('git', ['-C', root, 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' });
  if (inGit.status !== 0) return '';
  const st = spawnSync('git', ['-C', root, 'status', '--porcelain', '--', '.'], { encoding: 'utf8' });
  const dirty = String(st.stdout || '').split('\n').filter((l) => l.trim() && !/\s(build|dist|dist-public|node_modules)\//.test(l));
  if (dirty.length && process.env.EVERY_ROAD_DIRTY_OK !== '1') throw new Error(`the story has changes that are not committed (${dirty.length}: ${dirty.slice(0, 3).map((l) => l.trim()).join(', ')}${dirty.length > 3 ? ' …' : ''}): commit them, or release from a clean checkout`);
  return String(spawnSync('git', ['-C', root, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout || '').trim();
}

export const COMPAT_DATE = '2026-03-01';
export const workerNames = (cfg) => ({ preview: (cfg.workers && cfg.workers.preview) || `${cfg.game}-preview`, live: (cfg.workers && cfg.workers.live) || cfg.game });
const today = (cfg) => new Date().toLocaleDateString('en-CA', { timeZone: cfg.timeZone || 'America/Los_Angeles' });

// The Worker settings for one of the two builds. JSON is valid JSONC. The Worker's entry is the story's own
// (build/worker-entry.mjs): the engine's Worker with the story's data passed in, so a held run can be re-played there.
// The preview also gets the together seat's held runs (a Durable Object class, HeldRun); the live Worker never does.
export function wranglerConfig(root, cfg, which) {
  const names = workerNames(cfg);
  const seat = which !== 'live' && !!(cfg.agents && cfg.agents.enabled && cfg.agents.outside);
  return {
    name: which === 'live' ? names.live : names.preview,
    main: join(root, 'build', `worker-entry-${which}.mjs`),
    compatibility_date: COMPAT_DATE,
    workers_dev: true,
    preview_urls: false,
    assets: { directory: distOf(root, which === 'live'), binding: 'ASSETS', run_worker_first: ['/sound/*', ...(seat ? ['/agent/v1/*', '/agent/mcp', '/agent/mcp/', '/agent/mcp/c/*'] : [])] },
    ...(seat ? { durable_objects: { bindings: [{ name: 'HELD', class_name: 'HeldRun' }] }, migrations: [{ tag: 'held-runs-v1', new_sqlite_classes: ['HeldRun'] }] } : {}),
  };
}
// data: the build's data (lib/build.mjs). Only what a held run needs is passed to the Worker: the chapters, the config,
// and which build this is.
export function writeWranglerConfig(root, cfg, which, data = null) {
  mkdirSync(join(root, 'build'), { recursive: true });
  const f = join(root, 'build', `wrangler-${which}.json`);
  const wdata = { chapters: data ? data.chapters : [], config: data ? data.config : cfg, pictures: data ? data.pictures || null : null, maps: data && data.graphs ? mapData(data.graphs) : null, build: { preview: which !== 'live' } };
  writeFileSync(join(root, 'build', `worker-data-${which}.json`), JSON.stringify(wdata));
  // A kids story's Worker serves its files and nothing else (worker/files.js): no route to an agent, no held runs, and
  // none of their code in it.
  const kids = cfg.edition === 'kids';
  writeFileSync(join(root, 'build', `worker-entry-${which}.mjs`), (kids ? [
    '// Written by every-road deploy: the engine\'s files-only Worker (the kids edition). Not edited by hand.',
    `import { createFilesWorker } from ${JSON.stringify(join(ENGINE, 'worker/files.js'))};`,
    'export default createFilesWorker();', '',
  ] : [
    '// Written by every-road deploy: the engine\'s Worker with this story\'s data. Not edited by hand.',
    `import data from './worker-data-${which}.json';`,
    `import { createWorker, heldRunClass } from ${JSON.stringify(join(ENGINE, 'worker/index.js'))};`,
    'export const HeldRun = heldRunClass(data);',
    'export default createWorker(data);', '',
  ]).join('\n'));
  if (kids) rmSync(join(root, 'build', `worker-data-${which}.json`), { force: true });
  writeFileSync(f, JSON.stringify(wranglerConfig(root, cfg, which), null, 2) + '\n');
  return f;
}

// wrangler: the story's own copy, then the engine's, then one on the PATH. Never installed from here.
export function findWrangler(root) {
  for (const p of [join(root, 'node_modules/.bin/wrangler'), join(ENGINE, 'node_modules/.bin/wrangler')]) if (existsSync(p)) return p;
  const r = spawnSync('sh', ['-c', 'command -v wrangler'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

function runWrangler(root, cfg, which, { dryRun = false, log = console.log, data = null } = {}) {
  const file = writeWranglerConfig(root, cfg, which, data);
  const name = wranglerConfig(root, cfg, which).name;
  if (dryRun) { log(`deploy (dry run): would deploy ${distOf(root, which === 'live').replace(root + '/', '')}/ to the Worker "${name}" with ${file.replace(root + '/', '')}`); return { name, dryRun: true }; }
  const bin = findWrangler(root);
  if (!bin) throw new Error('wrangler is not installed. Install it in the story (npm install --save-dev wrangler), log in yourself (npx wrangler login), then deploy again');
  const r = spawnSync(bin, ['deploy', '--config', file], { cwd: root, encoding: 'utf8', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  if (r.status !== 0) {
    const hint = /not logged in|login|authenticat|CLOUDFLARE_API_TOKEN/i.test(out) ? ' (log in to Cloudflare yourself first: npx wrangler login)' : '';
    throw new Error(`wrangler deploy failed${hint}: ${out.trim().split('\n').slice(-4).join(' | ').slice(0, 400)}`);
  }
  const url = (out.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) || [])[0] || '';
  const version = (out.match(/Current Version ID:\s*([0-9a-f-]+)/i) || [])[1] || '';
  appendFileSync(join(root, 'build', 'deploys.log'), `${new Date().toISOString()} ${which} ${name} ${version} ${url}\n`);
  return { name, url, version };
}

// Wait until the address answers with the build just made (its card.json), so "deployed" means "playing".
async function confirmLive(url, card, { tries = 10, wait = 3000 } = {}) {
  let last = '';
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${url}/card.json?t=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) { const c = await r.json(); if (c.updated === card.updated && c.playable === card.playable && c.build === card.build) return true; last = `card.json says ${c.line}, ${c.build}`; }
      else last = `answered ${r.status}`;
    } catch (e) { last = e.message; }
    await new Promise((res) => setTimeout(res, wait));
  }
  throw new Error(`deployed, but ${url} does not show this build yet (${last})`);
}

// Sets one field of story.config.json without touching the rest of the file's text more than it must.
function setConfig(root, fn) {
  const f = join(root, CONFIG_FILE); const raw = JSON.parse(readFileSync(f, 'utf8'));
  fn(raw); writeFileSync(f, JSON.stringify(raw, null, 1) + '\n');
}

// every-road deploy: the preview only. The first deploy learns the preview's address and writes it into
// sites.preview, then builds and deploys once more so the link card's address is a full one.
export async function deployPreview(root, { dryRun = false, confirm = true, log = console.log } = {}) {
  let { card, data } = await buildSite(root);
  const forb = checkForbidden({ root });
  if (!forb.ok) throw new Error(`the forbidden check failed, so nothing was deployed:\n  ${forb.problems.join('\n  ')}`);
  let cfg = readConfig(root);
  let r = runWrangler(root, cfg, 'preview', { dryRun, log, data });
  if (dryRun) return r;
  if (r.url && !cfg.sites.preview) {
    setConfig(root, (c) => { c.sites = { ...(c.sites || {}), preview: r.url }; });
    log(`deploy: the preview's address is ${r.url}; written into story.config.json (sites.preview). Deploying once more so the link card carries it.`);
    ({ card, data } = await buildSite(root)); cfg = readConfig(root);
    r = runWrangler(root, cfg, 'preview', { log, data });
  }
  const url = (cfg.sites.preview || r.url).replace(/\/$/, '');
  if (confirm && url) await confirmLive(url, card);
  // The seat must never silently vanish (2026-11-15): with agents on, the deployed preview must hand a run over, show
  // a code, pair, observe and keep the play log, or the deploy has failed.
  let seat = null;
  if (confirm && url && cfg.agents && cfg.agents.enabled && cfg.agents.outside) {
    seat = await seatSmoke(url, data);
    if (!seat.ok) throw new Error(`deployed (${r.version}), but the agent seat does not work on it: ${seat.problems.join('; ')}. Roll back with: npx wrangler rollback --name ${r.name} <the version before>`);
    log(`deploy: the agent seat works on the preview (${seat.notes.join('; ')})`);
  }
  return { ...r, url, card, seat };
}

// The together seat, end to end, on a deployed preview: a fresh run handed over, a code shown, an agent paired, what
// it sees, the shared play log, the seat taken back. Nothing here plays the story; the run is a new one.
export async function seatSmoke(url, data, { fetchFn = globalThis.fetch } = {}) {
  const problems = [], notes = [];
  const call = async (method, path, body, headers = {}) => { const r = await fetchFn(`${url}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined }); let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ } return { status: r.status, body: j }; };
  try {
    const { createGame } = await import('../engine/core/engine.js');
    const g = createGame({ contents: { chapters: data.chapters }, config: data.config, clock: () => Date.now(), newId: () => `r_seatcheck${Date.now().toString(36)}` });
    g.act({ type: 'advance' });
    const h = await call('POST', '/agent/v1/runs', { run: g.run(), cursor: g.cursor(), dev: true });
    if (h.status !== 201) { problems.push(`hand a run over: ${h.status} ${h.body.error || ''}`); return { ok: false, problems, notes }; }
    const P = { 'x-player-key': h.body.key };
    const o = await call('POST', `/agent/v1/runs/${h.body.run}/offer`, { seat: { mode: 'together', lead: 'human' } }, P);
    if (o.status !== 201 || !/^[A-Z2-9]{3}-[A-Z2-9]{3}$/.test(o.body.code || '')) { problems.push(`show a code: ${o.status} ${o.body.error || ''}`); return { ok: false, problems, notes }; }
    const pr = await call('POST', '/agent/v1/pair', { code: o.body.code, agent: 'seat-check' });
    if (pr.status !== 200) { problems.push(`pair: ${pr.status} ${pr.body.error || ''}`); return { ok: false, problems, notes }; }
    const A = { 'x-agent-key': pr.body.key };
    const ob = await call('GET', `/agent/v1/runs/${h.body.run}/observe`, null, A);
    if (ob.status !== 200 || !ob.body.observation || !ob.body.observation.screen) problems.push(`observe: ${ob.status} ${ob.body.error || '(no screen ID)'}`);
    // The live seat: a waiting agent is answered when the person reads on, a line it says reaches the person's
    // screen, and a nudge reaches it.
    const R = `/agent/v1/runs/${h.body.run}`;
    if (ob.status === 200) {
      const waitP = call('GET', `${R}/observe?wait=1&after=${ob.body.at}`, null, A); await new Promise((r) => setTimeout(r, 400)); const t0 = Date.now();
      const mv = await call('POST', `${R}/act`, { action: { type: 'advance' } }, P);
      const woke = await Promise.race([waitP, new Promise((r) => setTimeout(() => r(null), 8000))]); const took = Date.now() - t0;
      if (mv.status !== 200 || !woke || woke.status !== 200 || !woke.body.changed) problems.push(`the live seat: a waiting agent was not answered when the person read on (${mv.status}/${woke ? woke.status : 'no answer in 8 s'})`);
      else notes.push(`a waiting agent was woken ${took} ms after the person read on`);
      const sy = await call('POST', `${R}/say`, { text: 'seat check' }, A); const fl = await call('GET', `${R}/follow?after=0`, null, P);
      if (sy.status !== 201 || fl.status !== 200 || !(fl.body.says || []).some((x) => x.text === 'seat check')) problems.push(`the live seat: a line the agent said did not reach the person's screen (${sy.status}/${fl.status})`);
      const ng = await call('POST', `${R}/nudge`, null, P); const o2 = await call('GET', `${R}/observe`, null, A);
      if (ng.status !== 200 || !o2.body.nudge) problems.push(`the live seat: a nudge did not reach the agent (${ng.status})`);
    }
    const lg = await call('POST', `/agent/v1/runs/${h.body.run}/log`, { screen: ob.body.observation ? ob.body.observation.screen : '1·1·1' }, P);
    const nt = await call('POST', `/agent/v1/runs/${h.body.run}/notes`, { screen: '1·1·1', text: 'seat check' }, A);
    const rd = await call('GET', `/agent/v1/runs/${h.body.run}/log`, null, P);
    if (lg.status !== 200 || nt.status !== 201 || rd.status !== 200 || !(rd.body.lines || []).some((l) => /seat check/.test(l))) problems.push(`the play log: ${lg.status}/${nt.status}/${rd.status}`);
    // A chat agent's seat: the agent can get up, the person's screen is told why, and the key that left says so. Then a
    // new code seats it again (the person's own take-back is the last step).
    const RR = `/agent/v1/runs/${h.body.run}`;
    const lv = await call('POST', `${RR}/leave`, null, A); const fw = await call('GET', `${RR}/follow?after=0`, null, P); const gone = await call('GET', `${RR}/observe`, null, A);
    if (lv.status !== 200 || lv.body.ended !== 'left' || fw.status !== 200 || !(fw.body.ended && fw.body.ended.why === 'left') || gone.status !== 403 || gone.body.ended !== 'left') problems.push(`the chat-agent seat: leave was ${lv.status} ${lv.body.ended || ''}, the person's screen was told "${fw.body.ended ? fw.body.ended.why : 'nothing'}", the old key was answered ${gone.status} ${gone.body.ended || ''}`);
    const o3 = await call('POST', `${RR}/offer`, { seat: { mode: 'together', lead: 'human' } }, P);
    const pr3 = o3.status === 201 ? await call('POST', '/agent/v1/pair', { code: o3.body.code, agent: 'seat-check' }) : { status: o3.status, body: o3.body };
    if (pr3.status !== 200) problems.push(`a new code after the agent left: ${pr3.status} ${pr3.body.error || ''}`);
    const up = await call('POST', `${RR}/unpair`, null, P);
    if (up.status !== 200) problems.push(`take the seat back: ${up.status}`);
    const gone2 = pr3.status === 200 ? await call('GET', `${RR}/observe`, null, { 'x-agent-key': pr3.body.key }) : null;
    if (gone2 && (gone2.status !== 403 || gone2.body.ended !== 'person')) problems.push(`after the person took the seat back, its key was answered ${gone2.status} ${gone2.body.ended || ''}, not 403 "person"`);
    if (!problems.length) notes.push(`code ${o.body.code.slice(0, 1)}··-··· shown and paired, the agent saw ${ob.body.observation.screen}, a line and a nudge crossed, the play log kept a note, the agent left and the person's screen was told why, a new code seated it again, the seat taken back`);
  } catch (e) { problems.push(`could not reach it: ${String(e.message || e).slice(0, 120)}`); }
  return { ok: !problems.length, problems, notes };
}

// The words an author types to promote a chapter. An agent never types them for the author.
export const promoteWords = (chId) => `promote ${chId}`;
export async function askWords(question) {
  if (!process.stdin.isTTY) throw new Error('promote asks the author to type the words at a terminal, and there is no terminal here. Run it yourself: npx every-road promote <chapter>');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try { return await new Promise((res) => rl.question(question, res)); } finally { rl.close(); }
}

// every-road promote <ch>: checks first, then the author's typed words, then: the chapter is marked live, its ids
// are frozen, the What's new line is written, the public build is made (only live chapters) and deployed to the
// public Worker. words: what the author typed (the command asks for them at a terminal). checks: the result of
// every-road check, run by the caller; promote refuses if any failed.
export async function promote(root, chId, { words, checks = null, note = '', deploy = true, dryRun = false, log = console.log } = {}) {
  const cfg = readConfig(root);
  const i = cfg.chapters.findIndex((c) => c.id === chId);
  if (i < 0) throw new Error(`there is no chapter "${chId}" in ${CONFIG_FILE}`);
  const ch = cfg.chapters[i];
  if (ch.release === 'live') throw new Error(`${chId} is already live`);
  const earlier = cfg.chapters.slice(0, i).filter((c) => c.release !== 'live');
  if (earlier.length) throw new Error(`${earlier.map((c) => c.id).join(', ')} must go live before ${chId}: chapters go live in order`);
  const plan = signedOff(root, chId);
  if (!plan.signed) throw new Error(`${chId} has no signed plan: plans/${chId}.md needs a line "Signed off: <the author's name>, <date>", typed by the author, before it can go live`);
  const stand = [...standIns(root, cfg, ch), ...standInSounds(root)];
  if (stand.length) throw new Error(`${chId} still has stand-ins (DRAFT ART): ${stand.map((x) => `${x.key} (${x.why})`).join(', ')}: replace them before it goes live`);
  if (!checks) throw new Error('promote runs every-road check first; no check results were given');
  const failed = checks.filter((r) => !r.ok).map((r) => r.name);
  if (failed.length) throw new Error(`every-road check failed (${failed.join(', ')}): fix it on the preview first`);
  if ((words || '').trim() !== promoteWords(chId)) throw new Error(`the words were not "${promoteWords(chId)}", so nothing was changed`);
  const commit = cleanTree(root);
  if (dryRun) { log(`promote (dry run): ${chId} would go live${commit ? ` from commit ${commit}` : ''}; nothing was changed`); return { dryRun: true }; }

  const { data } = buildData(root, { quiet: true });
  const meta = data.chapters[i].meta;
  setConfig(root, (c) => { c.chapters[i].release = 'live'; });
  const news = join(root, (cfg.content && cfg.content.shared) || 'content/shared', 'news.json');
  const items = existsSync(news) ? (JSON.parse(readFileSync(news, 'utf8')).items || []) : [];
  const text = note || `Chapter ${i + 1}${meta.title ? `, "${meta.title}",` : ''} is out.`;
  items.push({ date: today(cfg), chapter: chId, text });
  writeFileSync(news, JSON.stringify({ items }, null, 1) + '\n');
  const after = buildData(root, { quiet: true }).data;
  freezeLive(root, { chapters: after.chapters }, after.graphs);
  const { card, dist } = await buildSite(root, { publicBuild: true });
  // Both checks guard every deploy of the public build, the second one after sites.live is written too (outside review
  // 2026-12-06, L2).
  const guard = () => {
    const forb = checkForbidden({ root });
    if (!forb.ok) throw new Error(`${chId} is marked live, but the public build failed the forbidden check, so nothing was deployed:\n  ${forb.problems.join('\n  ')}`);
    // The release-ready check on the very build that would be deployed (outside review 2026-12-06, M1): before, it ran
    // only in the checks before the promote, when no chapter was live yet and there was no public build to look at.
    const rel = checkRelease({ root, config: after.config, walked: walk({ contents: { chapters: after.chapters }, config: after.config, graphs: after.graphs, paths: 2000 }) });
    if (!rel.ok) throw new Error(`${chId} is marked live, but the public build failed the release-ready check, so nothing was deployed (git checkout . puts the story back as it was):\n  ${rel.problems.join('\n  ')}`);
  };
  guard();
  log(`promote: ${chId} is live; its ids are frozen; What's new: "${text}"; public build in ${dist.replace(root + '/', '')}/ (${card.line})`);
  if (!deploy) return { card, text };
  const cfg2 = readConfig(root);
  let r = runWrangler(root, cfg2, 'live', { log });
  if (r.url && !cfg2.sites.live) {
    setConfig(root, (c) => { c.sites = { ...(c.sites || {}), live: r.url }; });
    log(`promote: the public address is ${r.url}; written into story.config.json (sites.live)`);
    await buildSite(root, { publicBuild: true }); guard(); r = runWrangler(root, readConfig(root), 'live', { log });
  }
  const url = (readConfig(root).sites.live || r.url).replace(/\/$/, '');
  if (url) await confirmLive(url, card);
  // The link to post (LESSONS.md: X keeps a page's card for days, a failed one too): this release's own address.
  const shared = JSON.parse(readFileSync(join(distOf(root, true), 'card.json'), 'utf8')).share || '';
  if (shared) log(`promote: the link to post for this release: ${shared}`);
  return { ...r, url, card, text, commit, share: shared };
}
