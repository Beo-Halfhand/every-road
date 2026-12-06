// Narration: every paragraph a player can see has its clip (0.0.30, from a Storm Night play: the voice went silent on
// "The calves are calling for breakfast" and skipped "You feed the calves, and the yard goes quiet at once", lines that
// only a feed run that was made puts on screen). The paragraphs are the ones `every-road narrate` records: the story's
// own road and narration.roads random roads, each with its own run, so every roll of a die and every carried value is
// met. Each must have a clip in the story's voice; the sample screens must have one in every sample voice. A missing
// clip fails, with its screen and words, and the fix is `every-road narrate --voice <id> --chapter <ch>`.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { result } from './result.mjs';
import { collect } from '../narrate.mjs';
import { narrationOf, manifestPath } from '../../engine/core/narr-key.js';

export function checkNarration({ root, contents, config }) {
  const n = narrationOf(config); if (!n || !n.voice) return result('narration', { notes: ['no narration in this story'] });
  const problems = [], notes = [];
  const clipsOf = (voice, ch) => { const f = join(root, 'public', n.base, manifestPath(voice, ch)); try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).clips || {} : null; } catch (e) { return null; } };
  const items = collect({ contents, config }, { roads: Number(n.roads) || 400 });
  for (const ch of contents.chapters.map((c) => c.id)) {
    const mine = items.filter((x) => x.chapter === ch); if (!mine.length) continue;
    const clips = clipsOf(n.voice, ch);
    if (!clips) { problems.push(`${ch}: no narration recorded in voice ${n.voice} (every-road narrate --voice ${n.voice} --chapter ${ch})`); continue; }
    const miss = mine.filter((x) => !clips[x.key]);
    for (const x of miss) problems.push(`${x.screen}: no clip in voice ${n.voice} for "${x.text.slice(0, 80)}${x.text.length > 80 ? '…' : ''}" (every-road narrate --voice ${n.voice} --chapter ${ch})`);
    notes.push(`${ch}: ${mine.length - miss.length} of ${mine.length} paragraphs a player can see have a clip in voice ${n.voice}`);
  }
  const samples = n.samples && n.samples.screens && n.samples.voices ? collect({ contents, config }, { screens: n.samples.screens }) : [];
  for (const v of (n.samples && n.samples.voices) || []) for (const x of samples) { const c = clipsOf(v, x.chapter); if (!c || !c[x.key]) problems.push(`${x.screen}: no sample clip in voice ${v} for "${x.text.slice(0, 60)}…" (every-road narrate --samples)`); }
  return result('narration', { problems, notes });
}
