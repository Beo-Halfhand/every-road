// every-road check: everything that can be proven without a browser, in order. Stops early only when the story
// does not build at all.
import { buildData, buildSite } from './build.mjs';
import { walk } from './walk.mjs';
import { checkTranscripts } from './transcripts.mjs';
import { checkBeats } from './checks/beats.mjs';
import { checkCarries } from './checks/carries.mjs';
import { checkChoices } from './checks/choices.mjs';
import { checkValues } from './checks/values.mjs';
import { checkFrozen } from './checks/frozen.mjs';
import { checkLists } from './checks/lists.mjs';
import { checkForbidden } from './checks/forbidden.mjs';
import { checkPlans } from './checks/plans.mjs';
import { checkEndcard } from './checks/endcard.mjs';
import { checkReading } from './checks/reading.mjs';
import { checkGames } from './checks/games.mjs';
import { checkPlain } from './checks/plain.mjs';
import { checkGenerations } from './checks/generations.mjs';
import { checkKids } from './checks/kids.mjs';
import { checkPictures } from './checks/pictures.mjs';
import { checkNarration } from './checks/narration.mjs';
import { checkWords } from './checks/words.mjs';
import { checkRelease } from './checks/release.mjs';
import { checkColours } from './checks/colours.mjs';
import { result } from './checks/result.mjs';

export async function runChecks(root, { paths } = {}) {
  const out = [];
  let built;
  try { built = buildData(root, { quiet: true }); } catch (e) { out.push(result('build', { problems: (e.problems || [e.message]) })); return out; }
  const { data, graphProblems, warnings } = built;
  out.push(result('build', { problems: graphProblems, warnings, notes: [`${data.chapters.length} chapter${data.chapters.length === 1 ? '' : 's'} compiled`] }));
  const contents = { chapters: data.chapters }, config = data.config;
  const walked = walk({ contents, config, graphs: data.graphs, paths: paths || (config.rules && config.rules.walkPaths) || 2000 });
  const st = Object.entries(walked.stats).map(([ch, s]) => `${ch}: ${s.points} points, ${s.options} options, ${s.screens} screens, at most ${s.worstIdle} idle in a row`);
  out.push(result('walk', { problems: walked.problems, notes: [`${walked.paths} runs by agent:${'walk'} in a watch seat through observe/actions/act; ${walked.actsTaken} actions, pace floor held ${walked.paceHolds} times`, ...st] }));
  const tr = checkTranscripts(root, contents, config);
  out.push(result('transcripts', { problems: tr.filter((x) => !x.ok).map((x) => x.missing ? `${x.ch}: ${x.note}` : `${x.ch}: ${x.total - x.same} of ${x.total} recorded paths came out different (first: ${x.bad[0]})`), notes: tr.filter((x) => x.ok).map((x) => `${x.ch}: ${x.same} of ${x.total} paths identical`) }));
  const ctx = { root, contents, config, system: data.system, recaps: data.recaps, graphs: data.graphs, walked };
  out.push(checkPlans(ctx), checkBeats(ctx), checkCarries(ctx), checkChoices(ctx), checkValues(ctx), checkReading(ctx), checkGames(ctx), ...((config.features && config.features.demo) || config.edition === 'kids' ? [checkPlain(ctx)] : []), checkEndcard(ctx), checkFrozen(ctx), checkLists(ctx), checkGenerations(ctx));
  try { out.push(checkWords(ctx)); } catch (e) { out.push(result('words on screen', { problems: [`the words check could not run: ${e.message}`] })); }
  try { out.push(checkNarration(ctx)); } catch (e) { out.push(result('narration', { problems: [`the narration check could not run: ${e.message}`] })); }
  try { out.push(await checkColours(ctx)); } catch (e) { out.push(result('canon colours', { problems: [`the colour check could not run: ${e.message}`] })); }
  try { out.push(await checkPictures(ctx)); } catch (e) { out.push(result('pictures', { problems: [`the picture check could not run: ${e.message}`] })); }
  try { await buildSite(root); if (config.chapters.some((c) => c.release === 'live')) await buildSite(root, { publicBuild: true }); out.push(checkForbidden(ctx)); } catch (e) { out.push(result('forbidden', { problems: [`the site did not build: ${e.message}`] })); }
  try { out.push(checkRelease(ctx)); } catch (e) { out.push(result('release ready', { problems: [`the release check could not run: ${e.message}`] })); }
  if (config.edition === 'kids') { try { out.push(await checkKids(ctx)); } catch (e) { out.push(result('kids', { problems: [`the kids check could not run: ${e.message}`] })); } }
  return out;
}

export function report(results) {
  const lines = [];
  for (const r of results) {
    lines.push(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.warnings.length ? `  (${r.warnings.length} warning${r.warnings.length === 1 ? '' : 's'})` : ''}`);
    for (const p of r.problems.slice(0, 12)) lines.push(`      ✗ ${p}`);
    if (r.problems.length > 12) lines.push(`      … and ${r.problems.length - 12} more`);
    for (const w of r.warnings.slice(0, 8)) lines.push(`      ! ${w}`);
    for (const n of r.notes) lines.push(`      · ${n}`);
  }
  const failed = results.filter((r) => !r.ok).map((r) => r.name);
  lines.push('', failed.length ? `every-road check: ${failed.length} failed (${failed.join(', ')})` : `every-road check: all ${results.length} passed`);
  return lines.join('\n');
}
