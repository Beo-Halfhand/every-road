// Canon colours (LESSONS.md, 2026-11-18: a new set of pictures came out with a dark-eyed baby drawn blue-eyed and
// light-haired). For a story that keeps art/colours.json, every picture in the art list says who in it shows a picked
// colour, and where; each box is measured against the person's picked tone.
//
//   art/colours.json
//   { "tones":    { "eyeDarkBrown": { "lumMax": 78, "blueMax": 8 }, "black": { "lumMax": 58, "warmMax": 32 }, ... },
//     "people":   { "wren": { "hair": "black", "eyes": "eyeDarkBrown" } },
//     "pictures": { "bg.kitchen": { "wren": { "hair": [x0, y0, x1, y1], "eyes": [x0, y0, x1, y1] } },
//                   "bg.yard": "none" } }                  (boxes in the picture's own pixels; "none": nobody picked)
//
// A tone is a set of limits on the box's median colour: lumMin, lumMax (luminance), maxChannelMax, warmMax (red over
// blue), blueMax (blue over red: for eyes, taken at the 95th percentile of the iris pixels, so a blue iris anywhere in
// the box is seen), satMax. Fails on: a box outside its tone; a picture in the art list that colours.json does not
// list (a new picture must say who is in it, so none skips the check); an entry naming a person, tone or picture that
// does not exist. It measures a hand-marked box by numbers: it does not find a face, and it does not judge lighting.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { createRequire } from 'node:module';
import { result } from './result.mjs';

export function toneOk(tone, [r, g, b], blue = null) {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b, warm = r - b, mx = Math.max(r, g, b), sat = mx - Math.min(r, g, b); const bl = blue === null ? b - r : blue;
  const why = [];
  if ('lumMax' in tone && lum > tone.lumMax) why.push(`too light (luminance ${lum.toFixed(0)}, at most ${tone.lumMax})`);
  if ('lumMin' in tone && lum < tone.lumMin) why.push(`too dark (luminance ${lum.toFixed(0)}, at least ${tone.lumMin})`);
  if ('maxChannelMax' in tone && mx > tone.maxChannelMax) why.push(`too bright a channel (${mx.toFixed(0)}, at most ${tone.maxChannelMax})`);
  if ('warmMax' in tone && warm > tone.warmMax) why.push(`too warm: red over blue by ${warm.toFixed(0)}, at most ${tone.warmMax}`);
  if ('blueMax' in tone && bl > tone.blueMax) why.push(`blue over red by ${bl.toFixed(0)}, at most ${tone.blueMax}`);
  if ('satMax' in tone && sat > tone.satMax) why.push(`too coloured (saturation ${sat.toFixed(0)}, at most ${tone.satMax})`);
  return { ok: !why.length, why: why.join('; ') };
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
// The median colour of a box; for eyes, of the iris pixels only (not the white, the skin or the lash line), and blue
// as the 95th percentile of blue over red.
export function measure({ data, width, height, channels }, box, feature) {
  let [x0, y0, x1, y1] = box;
  if (feature === 'eyes') { x0 -= 14; y0 -= 12; x1 += 14; y1 += 12; }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(width, x1); y1 = Math.min(height, y1);
  let px = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * width + x) * channels; px.push([data[i], data[i + 1], data[i + 2]]); }
  if (feature === 'eyes') { const keep = px.filter(([r, g, b]) => { const l = 0.299 * r + 0.587 * g + 0.114 * b; return l > 14 && l < 140; }); if (keep.length >= 12) px = keep; }
  const rgb = [0, 1, 2].map((c) => median(px.map((p) => p[c])));
  return { rgb, blue: feature === 'eyes' ? pct(px.map((p) => p[2] - p[0]), 0.95) : null };
}

export async function checkColours({ root, config }) {
  const file = join(root, (config.content && config.content.colours) || 'art/colours.json');
  if (!existsSync(file)) return result('canon colours', { notes: ['no art/colours.json: no picked colours to hold the pictures to'] });
  let sharp; try { sharp = createRequire(join(root, 'package.json'))('sharp'); } catch (e) { try { sharp = createRequire(import.meta.url)('sharp'); } catch (e2) { sharp = null; } }
  if (!sharp) return result('canon colours', { problems: ['art/colours.json is kept but sharp is not installed, so no picture was measured'] });
  const problems = [], notes = [];
  let spec; try { spec = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { return result('canon colours', { problems: [`art/colours.json does not read: ${e.message}`] }); }
  const tones = spec.tones || {}, people = spec.people || {}, pics = spec.pictures || {};
  const mfPath = join(root, config.content.art); const items = existsSync(mfPath) ? (JSON.parse(readFileSync(mfPath, 'utf8')).items || {}) : {};
  for (const [who, feats] of Object.entries(people)) for (const [f, t] of Object.entries(feats)) if (!tones[t]) problems.push(`colours.json: ${who}'s ${f} names the tone "${t}", which is not in "tones"`);
  const shown = Object.keys(items).filter((k) => /^(bg|portrait)\./.test(k) && items[k] && /\.(webp|png|jpe?g)$/i.test(items[k].src || ''));
  for (const k of shown) if (!(k in pics)) problems.push(`${k} is not in colours.json "pictures": say who in it shows a picked colour, and where (or "none")`);
  let boxes = 0;
  for (const [k, entry] of Object.entries(pics)) {
    if (!items[k]) { problems.push(`colours.json names the picture ${k}, which is not in the art list`); continue; }
    if (entry === 'none') continue;
    const f = join(dirname(mfPath), items[k].src);
    let img; try { const { data, info } = await sharp(readFileSync(f)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); img = { data, ...info }; } catch (e) { problems.push(`${k}: the picture does not read (${e.message})`); continue; }
    for (const [who, feats] of Object.entries(entry)) {
      if (!people[who]) { problems.push(`${k}: colours.json names ${who}, who has no picked colours in "people"`); continue; }
      for (const [feat, box] of Object.entries(feats)) {
        const t = tones[people[who][feat]]; if (!t) { problems.push(`${k}: ${who}'s ${feat} has no picked tone`); continue; }
        const m = measure(img, box, feat); boxes++;
        const v = toneOk(t, m.rgb, m.blue);
        if (!v.ok) problems.push(`${k}: ${who}'s ${feat} is not ${people[who][feat]}: ${v.why} (median ${m.rgb.map((x) => Math.round(x)).join(', ')})`);
      }
    }
  }
  notes.push(`${Object.keys(people).length} people with picked colours; ${shown.length} pictures in the art list, ${boxes} boxes measured`);
  return result('canon colours', { problems, notes });
}
