// Test helpers: stories made in a temporary folder from the bare template, with changes planted on purpose.
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { init } from '../lib/init.mjs';
import { buildData } from '../lib/build.mjs';

const made = [];
export function tmpStory(name = 'story', change = null) {
  const dir = mkdtempSync(join(tmpdir(), `every-road-${name}-`)); made.push(dir);
  init(dir, { id: name, title: `Test ${name}`, engine: 'file:../every-road' });
  if (change) change(dir);
  return dir;
}
// The two-chapter test story (test/fixtures/two-rooms), copied to a temporary folder: two scenes and two choices,
// then the neighbour's chapter with a countdown and a change of narrator, nine pictures, one recorded bed.
export const FIXTURE = join(new URL('.', import.meta.url).pathname, 'fixtures/two-rooms');
// which: 'two-rooms' (the default), or 'hen-yard' (one chapter with one of each newer small game, in plain words).
export function fixtureStory(name = 'two-rooms', which = 'two-rooms') {
  const from = join(FIXTURE, '..', which);
  const dir = mkdtempSync(join(tmpdir(), `every-road-${name}-`)); made.push(dir);
  cpSync(from, dir, { recursive: true, filter: (src) => !/\/(build|dist|dist-public|fixtures)(\/|$)/.test(src.slice(from.length)) });
  return dir;
}
export const cleanup = () => { for (const d of made) rmSync(d, { recursive: true, force: true }); };
export const write = (dir, rel, text) => { mkdirSync(join(dir, rel, '..'), { recursive: true }); writeFileSync(join(dir, rel), text); };
export const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');
export const editJson = (dir, rel, fn) => { const o = JSON.parse(read(dir, rel)); fn(o); write(dir, rel, JSON.stringify(o, null, 1)); };
export const editText = (dir, rel, from, to) => { const s = read(dir, rel); if (!s.includes(from)) throw new Error(`test setup: "${from}" not in ${rel}`); write(dir, rel, s.replace(from, to)); };
export const loaded = (dir) => { const { data } = buildData(dir, { quiet: true }); return { data, contents: { chapters: data.chapters }, config: data.config }; };

// A second chapter, told by the other person, that reads what the first chapter left. reads: "answer".
export const CH2_INK = `// The second chapter: the neighbour's side of the same night.
VAR answer = ""
VAR told = false

-> start

=== start ===
# scene:scene1 # bg:door # ctx:Next door. Morning.
{ answer == "open": I saw your door standing open at midnight. | Your door stayed shut all night. I know, because I knocked. } # ask:Do I tell you it was me? # point:tell
+ [Tell # id:tell]
    ~ told = true
    I tell you. You laugh, and the morning goes on.
+ [Keep it # id:keep]
    I keep it to myself. The morning goes on.
- # end
-> END
`;
export function addChapterTwo(dir, { reads = [{ value: 'answer', from: 'ch1:door', scenes: ['scene1'] }], ink = CH2_INK, crew = null } = {}) {
  write(dir, 'content/ch2/story.ink', ink);
  write(dir, 'content/ch2/chapter.json', JSON.stringify({
    id: 'ch2', title: 'The Morning', story: 'story.ink', pov: 'Neighbour',
    scenes: [{ id: 'scene1', title: 'Next door' }],
    points: [{ id: 'tell', scene: 'scene1', kind: 'choice', title: 'Telling', road: 'tell', ...(crew ? { crew } : {}) }],
    beats: [{ id: 'morning', anchor: 'the morning goes on' }],
    reads,
    end: { kicker: 'End of Chapter 2', title: 'Morning.' },
  }, null, 1));
  editJson(dir, 'story.config.json', (c) => { c.chapters.push({ id: 'ch2', dir: 'content/ch2', release: 'preview' }); });
}
