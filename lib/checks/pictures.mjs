// Pictures: a background has no pale border down its sides. A picture model sometimes paints a cream frame (a birch
// trunk, a page edge) along one or both sides; on a tall screen the frame is cropped away, on a wide one it shows as a
// strip of paper. The test looks only at the sky (the top 40%), where a frame would still be a whole strip: a pale sand or
// snow floor, or pale sky between two posts, is the picture and passes. The fix is a crop step in the recipe
// (art/recipes.json: "fix": [{ "crop": [x, y, w, h] }]); the pack keeps the cropped shape.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { result } from './result.mjs';

const BAND = 4, SKY = 0.4, MOST = 0.85;
const cream = (r, g, b) => r > 235 && g > 228 && b > 195 && Math.abs(r - g) < 16;
export async function edgeFractions(buf, sharp) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true }); const { width: W, height: H, channels: C } = info;
  const rows = Math.max(1, Math.floor(H * SKY));
  const frac = (x0) => { let n = 0; for (let y = 0; y < rows; y++) for (let x = x0; x < x0 + BAND; x++) { const i = (y * W + x) * C; if (cream(data[i], data[i + 1], data[i + 2])) n++; } return n / (rows * BAND); };
  return { left: frac(2), right: frac(W - 2 - BAND), width: W, height: H };
}
const FLAT = 4;   // the mean of the three channels' standard deviations, out of 255
export async function checkPictures({ root, config }) {
  const problems = [], warnings = [], notes = [];
  let sharp; try { sharp = createRequire(join(root, 'package.json'))('sharp'); } catch (e) { try { sharp = createRequire(import.meta.url)('sharp'); } catch (e2) { sharp = null; } }
  const mfPath = join(root, config.content.art);
  const mf = existsSync(mfPath) ? JSON.parse(readFileSync(mfPath, 'utf8')) : { items: {} };
  const bgs = Object.entries(mf.items || {}).filter(([k, it]) => /^bg[.-]/.test(k) && it && /\.webp$/.test(it.src || ''));
  if (!bgs.length) return result('pictures', { notes: ['no packed backgrounds to look at'] });
  if (!sharp) return result('pictures', { warnings: ['sharp is not installed, so the picture borders were not looked at'] });
  let looked = 0;
  for (const [k, it] of bgs) {
    const f = join(root, config.content.art, '..', it.src); if (!existsSync(f)) continue;
    const buf = readFileSync(f);
    // A blank or flat render (LESSONS.md: a run under low memory came back with sixteen near-empty pictures): almost no
    // change from one pixel to the next across the whole picture.
    try { const st = await sharp(buf).stats(); const sd = st.channels.slice(0, 3).reduce((a, c) => a + c.stdev, 0) / 3; if (sd < FLAT) problems.push(`${k}: the picture is nearly flat (a spread of ${sd.toFixed(1)} across its pixels, under ${FLAT}): a blank render? Make it again`); } catch (e) { problems.push(`${k}: the picture does not read (${e.message})`); continue; }
    const e = await edgeFractions(buf, sharp); looked++;
    for (const side of ['left', 'right']) if (e[side] >= MOST) problems.push(`${k}: a pale border runs down its ${side} edge (${Math.round(e[side] * 100)}% of the sky rows are cream): crop it off in art/recipes.json, "fix": [{ "crop": [x, 0, w, ${e.height}] }], then every-road art pack`);
  }
  notes.push(`${looked} backgrounds looked at: none blank, no pale border down either side`);
  return result('pictures', { problems, warnings, notes });
}
