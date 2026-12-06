// every-road check --browser, on the engine's two test stories: every browser check must pass on both.
//   two-rooms   two chapters: choices, a press-and-hold, a countdown, a change of narrator, a recorded bed
//   hen-yard    one chapter with one of each newer small game (keep hold, the die, three stones, trace, gather)
//   node test/browser-checks.mjs [--quick]
import { buildData } from '../lib/build.mjs';
import { recordTranscripts } from '../lib/transcripts.mjs';
import { runBrowserChecks } from '../lib/browser-checks.mjs';
import { report } from '../lib/check.mjs';
import { fixtureStory, cleanup } from './helpers.mjs';

let ok = true;
for (const which of ['two-rooms', 'hen-yard']) {
  const dir = fixtureStory(`browser-${which}`, which);
  const { data } = buildData(dir, { quiet: true }); recordTranscripts(dir, { chapters: data.chapters }, data.config, { because: 'test' });
  const t0 = Date.now();
  const res = await runBrowserChecks(dir, { quick: process.argv.includes('--quick') });
  console.log(`── ${which} ──`); console.log(report(res)); console.log(`(${Math.round((Date.now() - t0) / 1000)} s)`);
  if (!res.every((r) => r.ok)) ok = false;
}
process.exitCode = ok ? 0 : 1;
cleanup();
