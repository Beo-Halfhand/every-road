#!/usr/bin/env node
// every-road: the one command. Run it inside a story's folder (the one with story.config.json).
import { resolve } from 'node:path';
import { init } from '../lib/init.mjs';
import { buildData, buildSite } from '../lib/build.mjs';
import { runChecks, report } from '../lib/check.mjs';
import { walk } from '../lib/walk.mjs';
import { recordTranscripts } from '../lib/transcripts.mjs';
import { freezeLive } from '../lib/checks/frozen.mjs';
import { serveDir, localDoor } from '../lib/browser.mjs';
import { runBrowserChecks } from '../lib/browser-checks.mjs';
import { makeCard } from '../lib/card.mjs';
import * as art from '../lib/art.mjs';
import { printRun } from '../lib/print.mjs';
import { readMap, compareMaps, compareText } from '../lib/compare.mjs';
import { deployPreview, promote, promoteWords, askWords } from '../lib/release.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const flag = (k) => rest.includes(k);
const opt = (k, d) => { const i = rest.indexOf(k); return i >= 0 && rest[i + 1] !== undefined ? rest[i + 1] : d; };
const root = resolve(opt('--dir', '.'));
const LATER = {};

const HELP = `every-road <command>

  init [dir] [--id <id>] [--title "<title>"] [--notes-in-git]   a new story with one bare chapter
                                     (bible/ and plans/ are git-ignored unless --notes-in-git)
  build [--public]                   compile the story and build the site into dist/
  dev [--port 8790]                  build, then serve dist/ on this machine
  check [--paths 2000]               every check: build, walk, transcripts, plans, beats, carries, choices,
                                     values, frozen ids, art and sound lists, forbidden text
  check --browser [--quick]          the slow checks in a real browser: reading time, text that stays put,
                                     saves and slots, Start over, side trips, the narrator card, the map,
                                     pages that scroll, fit at nine widths, overlap at five sizes
  check --browser --only scroll,fit  part of them, while working on one thing (a partial run, said so;
                                     groups: reading, clock, continue, pages, sound, carry, demo, games, dev,
                                     seat, still, scroll, fit, screens, overlap)
  check --browser --webkit           the same checks in WebKit, the engine under Safari: the stand-in for an
                                     iPhone (it is not one: see the README)
  print [--ch ch1] [--picks a,b,c] [--seed n] [--touch] [--values]
                                     one whole run as plain text, to read: the author's own road, the
                                     picks you name, or a random road
  show <screen ID> [--json]          one screen by the ID the dev sandbox shows (2·1·4: chapter · scene · screen):
                                     its words, its kind, its settings, and what carries from it. show 2·1
                                     lists every screen of a scene
  walk [--paths 2000]                only the walk (an agent plays every chapter through the door)
  record --because "<why>"           record the transcripts again after a deliberate change, and
                                     freeze the ids of every live chapter
  compare <a.json> <b.json> [--names "A,B"] [--json]
                                     two copied choice maps ("Copy my map"): where they parted,
                                     what each never saw
  art <render|sheet|pick|reroll|pack|placeholders|status>
                                     pictures: art/recipes.json, the local model or your own,
                                     contact sheet, picks, rerolls with a reason, hand fixes, pack
  card [--ch ch1] [--scene scene1] [--at "<words>"]
                                     the link card (1200x630) from a real choice screen
  narrate --samples | --voice <id> --chapter <ch> [--list] [--dry] [--force]
                                     record the narration (story.config.json "narration"): the sample page's
                                     screens in every sample voice, or a whole chapter in one voice. Needs
                                     EVERY_ROAD_TTS_PYTHON (a Python with mlx-audio and the Kokoro model)
  log [show]                         the generation log (generations.jsonl): every picture and sound made, and
                                     the verdict on each. log sound <bed> --take n --file f --tool "…" adds a
                                     sound; log pick|reject <picture|sound> <key> <take> [--why "…"] decides one
  play [--new] [--pick <n>] [--save build/play.json]
                                     play the story a screen at a time, as a person sees it (no hidden values):
                                     each call shows the words up to the next choice and numbers what can be done.
                                     For an agent, or a cold reviewer who must not read the files
  mcp [--base <url>] [--code ABC-234 --as <name>] [--seat <file>]
                                     the story's agent door as an MCP server over stdio, for tool agents (look,
                                     say, suggest, act, point, map, leave, pair, read). The seat is kept in a file
                                     (mode 600), so a restarted host stays seated. --base: the story's address
                                     (default: its preview address, run in a story's folder)
  deploy [--dry-run]                 build and deploy the PREVIEW Worker (every chapter, not indexed).
                                     Log in to Cloudflare yourself first: npx wrangler login
  promote <ch> [--note "<line>"] [--no-deploy]
                                     make a chapter live: every check, then the words you type,
                                     then the public build (live chapters only) to the public Worker
`;

async function main() {
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') { console.log(HELP); return 0; }
  if (cmd === 'init') {
    const dir = rest[0] && !rest[0].startsWith('--') ? rest[0] : '.';
    const r = init(dir, { id: opt('--id'), title: opt('--title'), engine: opt('--engine'), notesInGit: flag('--notes-in-git') });
    console.log(`A new story, "${r.title}" (${r.gameId}), in ${r.root}\n${flag('--notes-in-git') ? 'BIBLE.md, bible/ and plans/ will be committed with the story.' : 'BIBLE.md, bible/ and plans/ are git-ignored (planning files stay off a public repo). To commit them: init --notes-in-git, or take those three lines out of .gitignore.'}\nNext: cd into it, git init, npm install, then npx every-road record --because "first record", npx every-road check, npx every-road dev`);
    return 0;
  }
  if (cmd === 'build') { const r = await buildSite(root, { publicBuild: flag('--public') }); console.log(`built ${r.data.chapters.length} chapter(s) into ${r.dist} (dev sandbox ${r.devAllowed ? 'in this build' : 'compiled out'})`); return 0; }
  if (cmd === 'dev') {
    const r = await buildSite(root);
    const api = await localDoor(r.data);   // the together seat's door, in memory, when the story turns agents on
    const s = await serveDir(r.dist, Number(opt('--port', 8790)), { api });
    console.log(`${s.base}/   (opens in dev mode; the reader's view: ${s.base}/?dev=0)${api ? `   (agent door: ${s.base}/agent/)` : ''}   Ctrl+C to stop`);
    return new Promise(() => {});
  }
  if (cmd === 'check') {
    if (flag('--browser')) {
      console.log('every-road check --browser: the slow checks in a real browser (a few minutes)');
      const only = opt('--only', null); const res = await runBrowserChecks(root, { quick: flag('--quick'), ...(flag('--webkit') ? { engine: 'webkit' } : {}), only: only ? only.split(',').map((x) => x.trim()).filter(Boolean) : null });
      console.log(report(res)); console.log(`pictures of every state: build/browser${flag('--webkit') ? '-webkit' : ''}/`); if (only) console.log('PARTIAL RUN (--only): before a release, run every-road check --browser with no --only'); return res.every((r) => r.ok) ? 0 : 1;
    }
    const res = await runChecks(root, { paths: Number(opt('--paths', 0)) || undefined }); console.log(report(res)); return res.every((r) => r.ok) ? 0 : 1;
  }
  if (cmd === 'walk') {
    const { data, graphProblems } = buildData(root, { quiet: true });
    const w = walk({ contents: { chapters: data.chapters }, config: data.config, graphs: data.graphs, paths: Number(opt('--paths', 2000)) });
    for (const [ch, s] of Object.entries(w.stats)) console.log(`${ch}: ${s.points} choice points, ${s.options} options, ${s.screens} distinct screens, ${s.choices[0]}-${s.choices[1]} choices and ${s.words[0]}-${s.words[1]} words a run, at most ${s.worstIdle} screens in a row with nothing to do`);
    console.log(`${w.paths} runs by agent:walk through observe/actions/act; ${w.actsTaken} actions; the pace floor held ${w.paceHolds} times`);
    const p = [...graphProblems, ...w.problems]; for (const x of p) console.log(`  ✗ ${x}`);
    return p.length ? 1 : 0;
  }
  if (cmd === 'record') {
    const { data } = buildData(root, { quiet: true });
    const lines = recordTranscripts(root, { chapters: data.chapters }, data.config, { because: opt('--because') });
    freezeLive(root, { chapters: data.chapters }, data.graphs);
    console.log(lines.join('\n'));
    return 0;
  }
  if (cmd === 'print') {
    const { data } = buildData(root, { quiet: true });
    console.log(printRun({ contents: { chapters: data.chapters }, config: data.config, recaps: data.recaps }, { picks: (opt('--picks', '') || '').split(',').map((x) => x.trim()).filter(Boolean), seed: opt('--seed', null), only: opt('--ch', null), values: flag('--values'), touch: flag('--touch') }));
    return 0;
  }
  if (cmd === 'show') {
    const { showScreen, formatShow } = await import('../lib/show.mjs');
    const idText = rest.filter((x) => !x.startsWith('--') && x !== opt('--dir')).join(' ');
    if (!idText) { console.log('show <screen ID>   e.g. every-road show 1·2·5 (or 1.2.5), or 1·2 for a whole scene'); return 2; }
    const { data } = buildData(root, { quiet: true });
    const r = showScreen({ contents: { chapters: data.chapters }, config: data.config }, idText);
    console.log(flag('--json') ? JSON.stringify(r, null, 1) : formatShow(r));
    return 0;
  }
  if (cmd === 'mcp') {
    let base = opt('--base', process.env.EVERY_ROAD_BASE || '');
    if (!base) { try { const { readConfig, withDefaults } = await import('../lib/config.mjs'); base = (withDefaults(readConfig(root)).sites || {}).preview || ''; } catch (e) { /* not in a story's folder */ } }
    if (!base) { process.stderr.write('every-road mcp: the story\'s address is needed: --base https://… (or EVERY_ROAD_BASE, or run it in the story\'s folder, which names its preview)\n'); return 2; }
    const { serveMcp, defaultSeatFile } = await import('../lib/mcp-server.mjs');
    await serveMcp({ base, seatFile: opt('--seat', defaultSeatFile()), launch: { code: opt('--code', ''), agent: opt('--as', ''), kind: opt('--kind', '') } });
    return 0;
  }
  if (cmd === 'narrate') {
    const { narrateCommand } = await import('../lib/narrate.mjs');
    const { data } = buildData(root, { quiet: true });
    return narrateCommand(root, data, rest);
  }
  if (cmd === 'log') {
    // The generation log (generations.jsonl): every picture and sound made, and the verdict on each.
    const { readLog, logTable, appendLog, LOG_FILE } = await import('../lib/genlog.mjs');
    const sub = rest[0];
    if (!sub || sub === 'show') { const l = readLog(root); console.log(l.exists ? (logTable(l.lines) || '(empty)') : `no ${LOG_FILE} yet`); return 0; }
    if (sub === 'sound') {
      const key = rest[1], take = opt('--take'), tool = opt('--tool'), source = opt('--source'), file = opt('--file');
      if (!key || !take || !tool || !file) { console.log('log sound <bed> --take <n> --file <file in public/sound, no extension> --tool "<what made it>" [--source "<its own page>"] [--seconds n] [--note "<what was done to it>"]'); return 2; }
      appendLog(root, { kind: 'sound', key, take: Number.isNaN(Number(take)) ? take : Number(take), tool, file, ...(source ? { source } : {}), ...(opt('--note') ? { note: opt('--note') } : {}), ...(opt('--seconds') ? { seconds: Number(opt('--seconds')) } : {}), cost: Number(opt('--cost', 0)), verdict: 'open' });
      console.log(`log: sound ${key} take ${take} (open). Pick it once the author has heard it: every-road log pick sound ${key} ${take}`); return 0;
    }
    if (sub === 'pick' || sub === 'reject') {
      const [kind, key, take] = rest.slice(1, 4);
      if (!kind || !key || take === undefined || (sub === 'reject' && !opt('--why'))) { console.log(`log ${sub} <picture|sound> <key> <take>${sub === 'reject' ? ' --why "<reason>"' : ''}`); return 2; }
      appendLog(root, { kind, key, take: Number.isNaN(Number(take)) ? take : Number(take), verdict: sub === 'pick' ? 'picked' : 'rejected', ...(opt('--why') ? { why: opt('--why') } : {}) });
      console.log(`log: ${kind} ${key} take ${take} ${sub === 'pick' ? 'picked' : 'rejected'}`); return 0;
    }
    console.log('every-road log [show] | sound <bed> … | pick <kind> <key> <take> | reject <kind> <key> <take> --why "…"'); return 2;
  }
  if (cmd === 'play') {
    const { stepPlay } = await import('../lib/step.mjs');
    const r = stepPlay(root, { save: opt('--save', null), pick: opt('--pick', null), fresh: flag('--new'), road: flag('--road') });
    console.log(r.text); return r.code;
  }
  if (cmd === 'art') {
    const sub = rest[0]; const keys = rest.slice(1).filter((x) => !x.startsWith('--') && ![opt('--only'), opt('--why'), opt('--roll'), opt('--dir')].includes(x));
    if (sub === 'render') { const m = await art.render(root, { only: opt('--only'), force: flag('--force') }); console.log(`art: ${m.length} rendered (art/render/, art/rolls.log). Next: every-road art sheet`); return 0; }
    if (sub === 'reroll') { if (!keys[0]) { console.log('art reroll <key> --why "<reason>" [--roll n]'); return 2; } await art.reroll(root, keys[0], { why: opt('--why'), roll: opt('--roll', null) }); console.log(`art: ${keys[0]} rendered again; the old one is in art/rejected/ with the reason`); return 0; }
    if (sub === 'pick') { const k = art.pick(root, flag('--all') ? ['--all'] : keys); console.log(`art: picked ${k.join(', ')}`); return 0; }
    if (sub === 'pack') { await art.pack(root, { all: flag('--all') }); return 0; }
    if (sub === 'placeholders') {
      // the pictures the story itself names, so this works before any recipe is written
      const { data } = buildData(root, { quiet: true });
      const w = walk({ contents: { chapters: data.chapters }, config: data.config, graphs: data.graphs, paths: 300 });
      const names = [...Object.keys(art.usesOf(data, w)), ...data.chapters.flatMap((c) => (c.spots || []).map((sp) => `bg-${sp.bg}`))];
      const r = art.placeholders(root, { names });
      console.log(`art: ${r.made.length} placeholder${r.made.length === 1 ? '' : 's'} made${r.made.length ? ` (${r.made.join(', ')})` : ''}${r.gone.length ? `; ${r.gone.length} that nothing names any more taken away (${r.gone.join(', ')})` : ''}`); return 0;
    }
    if (sub === 'sheet') {
      const { data } = buildData(root, { quiet: true });
      const w = walk({ contents: { chapters: data.chapters }, config: data.config, graphs: data.graphs, paths: 300 });
      const r = await art.sheet(root, { data, walked: w }); console.log(`art: contact sheet ${r.file.replace(root + '/', '')} (and art/sheet.png): ${r.items} pictures, ${r.picked} picked`); return 0;
    }
    if (sub === 'status') { for (const x of art.status(root)) console.log(`${x.key.padEnd(28)} rendered ${x.rendered.padEnd(8)} ${x.picked ? 'picked ' : 'not picked'} ${x.packed ? 'packed' : ''}`); return 0; }
    console.log(`every-road art <step>
  render [--only <key>] [--force]   the local model, one picture at a time, after a memory check
  sheet                             art/sheet.html: every picture beside the words it goes with
  pick <key …> | --all              the author's pick of what is rendered now
  reroll <key> --why "<reason>" [--roll n]   the old one to art/rejected/, a new seed, render again
  pack [--all]                      picked pictures, with their fixes, to public/art/ as WebP
  placeholders                      a named card for every picture not made yet
  status                            what is rendered, picked and packed`); return sub ? 2 : 0;
  }
  if (cmd === 'compare') {
    const files = rest.filter((x) => !x.startsWith('--') && x !== opt('--names'));
    if (files.length !== 2) { console.log('compare two copied maps: every-road compare mine.json theirs.json [--names "Ana,Ben"]'); return 2; }
    const names = (opt('--names', '') || '').split(',').map((x) => x.trim()).filter(Boolean);
    const r = compareMaps(readMap(resolve(files[0])), readMap(resolve(files[1])), names.length === 2 ? { names } : {});
    console.log(flag('--json') ? JSON.stringify(r, null, 1) : compareText(r)); return 0;
  }
  if (cmd === 'card') {
    const r = await makeCard(root, { ch: opt('--ch'), scene: opt('--scene'), at: opt('--at'), sub: opt('--sub') });
    console.log(r.image ? `card: its address in the pages is ${r.image}` : 'card: set sites.preview (a deploy does it) so the pages can carry the card\'s full address');
    return 0;
  }
  if (cmd === 'deploy') {
    const r = await deployPreview(root, { dryRun: flag('--dry-run') });
    if (!r.dryRun) console.log(`deploy: the preview plays at ${r.url}/ (${r.card.line}); Worker ${r.name}, version ${r.version}`);
    return 0;
  }
  if (cmd === 'promote') {
    const ch = rest[0] && !rest[0].startsWith('--') ? rest[0] : null;
    if (!ch) { console.log('promote which chapter? every-road promote ch1'); return 2; }
    console.log('promote: running every check first');
    const checks = await runChecks(root, {}); console.log(report(checks));
    if (checks.some((r) => !r.ok)) { console.log('promote: a check failed; nothing was changed'); return 1; }
    const words = await askWords(`\nThis makes ${ch} live for everyone${flag('--no-deploy') ? ' (public build only, no deploy)' : ' and deploys the public Worker'}.\nType "${promoteWords(ch)}" to go on, anything else to stop: `);
    const r = await promote(root, ch, { words, checks, note: opt('--note', ''), deploy: !flag('--no-deploy'), dryRun: flag('--dry-run') });
    if (r.url) console.log(`promote: live at ${r.url}/ (${r.card.line}); Worker ${r.name}, version ${r.version}`);
    return 0;
  }
  if (LATER[cmd]) { console.log(`"${cmd}" (${LATER[cmd]}) is not in this version of every-road yet.`); return 2; }
  console.log(`unknown command "${cmd}"\n\n${HELP}`); return 2;
}
main().then((code) => { if (typeof code === 'number') process.exitCode = code; }, (e) => { console.error(`every-road: ${e.message}`); process.exitCode = 1; });
