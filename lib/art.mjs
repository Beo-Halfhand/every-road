// Art: one pipeline whichever way a picture is made. Visual canon, recipe, render, contact sheet, pick or reroll,
// hand fix, pack.
//
//   art/recipes.json   one recipe per picture (below). A reroll is one number in it.
//   art/render/        what the model made, one PNG per key (git-ignore it or keep it; your choice)
//   art/rejected/      every render that was rerolled, with the reason in art/rejected/REASONS.md
//   art/rolls.log      one line per render: when, key, roll, size, provider
//   art/picks.json     which render of each picture the author picked (key: roll, date)
//   art/sheet.html     the contact sheet: every picture beside the words it goes with
//   public/art/        what the game serves: WebP files and manifest.json, written by pack
//
// recipes.json:
//   { "style": "one paragraph, in front of every prompt"  (or "styleFile": "bible/visual/STYLE.md": its first paragraph),
//     "people": { "wren@1": "the constants line for Wren at stage 1: build, hair, eyes, clothes" },   (or a passport: cast/<id>/passport.md)
//     "never": ["text", "letters", "signature", "watermark"],
//     "local": { "minFreeGB": 20 },
//     "items": [
//       { "key": "bg-landing", "kind": "bg", "size": [1280, 800], "roll": 7, "people": ["wren@1"], "subject": "…" },
//       { "key": "bg-landing-day", "kind": "bg", "size": [1280, 800], "roll": 7, "init": "bg-landing", "strength": 0.45, "subject": "…" },
//       { "key": "bg-landing-dark", "kind": "bg", "from": "bg-landing", "steps": [{ "light": { "b": 0.6 } }] },
//       { "key": "portrait-wren", "kind": "portrait", "size": [768, 1024], "roll": 3, "people": ["wren@1"], "name": "Wren", "subject": "…",
//         "fix": [{ "crop": [0, 40, 768, 984] }] } ] }
// init + strength: start from another picture (a variant that keeps its composition). With the local model, strength is
// how much of the starting picture is kept: 0.8 is nearly the same picture, 0.3 keeps the layout and changes the light.
// ground: for a picture characters stand on (the kids edition's stickers), how far down it the ground begins, in percent of its height
// (a character the reader drags stays below it). pos: which part of the picture a narrow screen keeps, as a CSS background-position ("15% 50%": the left). A phone
// shows only the middle of a wide picture; set this when the subject is off-centre.
// kind: bg (packed to 1280x800), portrait (480x640) or sticker (a character cut out of its backdrop, packed to a
// transparent 512x512 PNG standing on its feet at the foot of the square: see stickers below). "from" makes a variant of another picture by steps, with no
// render. "fix" and "steps" are the same list of hand fixes: crop [x, y, w, h], light { b, c, s }, tint { rgb, amount },
// vignette <0..1>, flip true, paint { box: [x, y, w, h], from: [x, y] } (copy a same-size patch over a box). They are
// applied at pack time, so a re-render gets them again. A variant with "raw": true is made from its source's render as
// it came, before the source's own fixes: two crops of one tall render are a picture with a crop for its fix, and a
// raw variant with another crop.
// Your own pictures: put a PNG or JPEG named for the key in art/render/ (bg-landing.png) and skip render.
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, appendFileSync, readdirSync, rmSync } from 'node:fs';
import { join, extname } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { totalmem, freemem, platform } from 'node:os';
import { readConfig } from './config.mjs';
import { placeholderSvg } from './placeholder.mjs';
import { readPassports, referenceOf } from './passports.mjs';
import { appendLog, promptHash, readLog, foldLog } from './genlog.mjs';
import { fileURLToPath } from 'node:url';
const ENGINE_DIR = join(fileURLToPath(import.meta.url), '..', '..');

const KINDS = { bg: { size: [1280, 800], q: 78 }, portrait: { size: [480, 640], q: 82 }, sticker: { size: [512, 512], png: true } };
const KEY_RE = /^(bg|portrait|sticker)-[a-z0-9-]+$/;
const STEP_OPS = ['crop', 'light', 'tint', 'vignette', 'flip', 'paint'];
const P = (root) => ({ recipes: join(root, 'art/recipes.json'), render: join(root, 'art/render'), rejected: join(root, 'art/rejected'), log: join(root, 'art/rolls.log'), picks: join(root, 'art/picks.json'), sheet: join(root, 'art/sheet.html') });
const readJson = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
export const manifestKey = (key) => key.replace(/^bg-/, 'bg.').replace(/^portrait-/, 'portrait.').replace(/^sticker-/, 'sticker.');

export function loadRecipes(root) {
  const f = P(root).recipes;
  if (!existsSync(f)) throw new Error('no art/recipes.json: one recipe per picture (every-road art --help shows the shape)');
  const r = JSON.parse(readFileSync(f, 'utf8'));
  const problems = [];
  if (r.styleFile && !existsSync(join(root, r.styleFile))) problems.push(`styleFile "${r.styleFile}" is missing`);
  // styleFile: the style line is the file's first paragraph (after any heading); the rest of the file is notes.
  const style = r.styleFile && existsSync(join(root, r.styleFile)) ? (readFileSync(join(root, r.styleFile), 'utf8').split(/\n\s*\n/).map((x) => x.replace(/^#.*$/gm, '').replace(/\s+/g, ' ').trim()).find(Boolean) || '') : (r.style || '');
  if (!style) problems.push('"style": one paragraph that goes in front of every prompt (or "styleFile")');
  const { passports, problems: pp } = readPassports(root); problems.push(...pp);
  for (const id of Object.keys(r.people || {})) if (passports[id]) problems.push(`"people": "${id}" also has a passport (cast/${id}/passport.md): keep the passport and take the line out of recipes.json`);
  const keys = new Set();
  for (const it of r.items || []) {
    if (!KEY_RE.test(it.key || '')) { problems.push(`"${it.key}": a key like bg-landing, portrait-wren or sticker-goat`); continue; }
    if (keys.has(it.key)) problems.push(`"${it.key}" is listed twice`); keys.add(it.key);
    if (!KINDS[it.kind] || !it.key.startsWith(`${it.kind}-`)) problems.push(`"${it.key}": kind must be bg, portrait or sticker, and the key must start with it`);
    if (it.ground !== undefined && !(Number.isFinite(it.ground) && it.ground >= 0 && it.ground <= 95)) problems.push(`"${it.key}": ground is how far down the picture the ground begins, in percent of its height (0 to 95): a character the reader moves stays below it`);
    if (it.outline !== undefined && !(Number.isInteger(it.outline) && it.outline >= 0 && it.outline <= 16)) problems.push(`"${it.key}": outline is the white sticker edge in pixels, 0 to 16`);
    for (const s of [...(it.fix || []), ...(it.steps || [])]) { const op = Object.keys(s)[0]; if (!STEP_OPS.includes(op) || Object.keys(s).length !== 1) problems.push(`"${it.key}": a step is one of ${STEP_OPS.join(', ')}`); }
    if (it.raw !== undefined && (typeof it.raw !== 'boolean' || !it.from)) problems.push(`"${it.key}": raw is true or false, on a variant ("from")`);
    if (it.raw && (r.items || []).some((x) => x.key === it.from && x.from)) problems.push(`"${it.key}": a raw variant is made from a rendered picture, and "${it.from}" is itself a variant`);
    if (it.from) { if (!(r.items || []).some((x) => x.key === it.from)) problems.push(`"${it.key}" is a variant of "${it.from}", which has no recipe`); continue; }
    if (!Array.isArray(it.size) || it.size.length !== 2 || it.size.some((n) => !Number.isInteger(n) || n % 16 || n < 256 || n > 2048)) problems.push(`"${it.key}": size [width, height], each a multiple of 16 from 256 to 2048`);
    if (!Number.isInteger(it.roll)) problems.push(`"${it.key}": roll, a whole number (the seed)`);
    if (!it.subject) problems.push(`"${it.key}": subject, what is in the picture`);
    for (const who of it.people || []) if (!passports[who] && !(r.people || {})[who]) problems.push(`"${it.key}": person "${who}" has no passport (cast/${who}/passport.md) and no constants line in "people"`);
    if (it.init && !(r.items || []).some((x) => x.key === it.init && !x.from)) problems.push(`"${it.key}": init "${it.init}" is not a rendered picture`);
  }
  if (problems.length) throw new Error(`art/recipes.json:\n  ${problems.join('\n  ')}`);
  return { ...r, style, passports, never: r.never || ['text', 'letters', 'signature', 'watermark'], items: r.items || [] };
}

// The prompt: the style paragraph, the subject, each person's passport Prompt line (word for word) or constants
// line, then what must never be in it.
export function promptFor(item, rec) {
  const people = (item.people || []).map((p) => ((rec.passports || {})[p] ? rec.passports[p].prompt : (rec.people || {})[p])).filter(Boolean);
  return `${rec.style} ${[item.subject, ...people, ...rec.never.map((n) => `no ${n}`)].filter(Boolean).join(', ')}`.replace(/\s+/g, ' ').trim();
}

// ── The local model: FLUX.1-schnell through mflux, 8-bit, 4 steps, one picture at a time, a memory check before each.
// Is the model itself running? Looks at the program each process runs (or the script its Python runs), not at any
// command line that merely mentions the name: a shell loop waiting to render must not count as a render.
export function renderRunning(lines = null) {
  const out = lines || (spawnSync('ps', ['-Ao', 'args='], { encoding: 'utf8' }).stdout || '').split('\n');
  const isIt = (t) => /(^|\/)mflux-generate$/.test(t || '');
  // the model itself; its Python running it; or either one under a timer (/usr/bin/time -l mflux-generate …)
  const runs = (t) => isIt(t[0]) || (/(^|\/)python[\d.]*$/.test(t[0] || '') && isIt(t[1]));
  return out.some((l) => { const t = l.trim().split(/\s+/); if (/(^|\/)time$/.test(t[0] || '')) { let k = 1; while (k < t.length && t[k].startsWith('-')) k++; return runs(t.slice(k)); } return runs(t); });
}
export function localReady(rec) {
  const minGB = (rec['local'] || {}).minFreeGB || 20;
  if (spawnSync('sh', ['-c', 'command -v mflux-generate'], { encoding: 'utf8' }).status !== 0) return { ok: false, why: 'mflux-generate is not installed (the local model). Install mflux, or put your own pictures in art/render/' };
  if (renderRunning()) return { ok: false, why: 'another render is running on this machine (one picture at a time): try again when it is done' };
  let freeGB = freemem() / 2 ** 30;
  if (platform() === 'darwin') { const m = spawnSync('memory_pressure', [], { encoding: 'utf8' }); const pct = Number((m.stdout.match(/free percentage:\s*(\d+)/i) || [])[1]); if (pct) freeGB = (pct / 100) * (totalmem() / 2 ** 30); }
  if (freeGB < minGB) return { ok: false, why: `only ${freeGB.toFixed(0)} GB of memory free; the local model needs ${minGB} GB (art/recipes.json "local": { "minFreeGB" })` };
  return { ok: true, freeGB };
}
function runLocal(out, item, prompt, root) {
  const args = ['--model', 'schnell', '-q', '8', '--steps', '4', '--seed', String(item.roll), '--width', String(item.size[0]), '--height', String(item.size[1]), '--prompt', prompt, '--output', out];
  if (item.init) args.push('--image-path', join(P(root).render, `${item.init}.png`), '--image-strength', String(item.strength ?? 0.5));
  return new Promise((res) => {
    const c = spawn('mflux-generate', args, { env: { ...process.env, HF_HUB_DISABLE_TELEMETRY: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let err = ''; c.stderr.on('data', (d) => { err = (err + d).slice(-2000); }); c.stdout.on('data', () => {});
    c.on('exit', (code) => res({ code, err }));
  });
}

// every-road art render [--only key] [--force]: renders every recipe with no render yet (or the one named), one at a time.
export async function render(root, { only = null, force = false, log = console.log, provider = runLocal } = {}) {
  const rec = loadRecipes(root); const p = P(root);
  mkdirSync(p.render, { recursive: true });
  const todo = rec.items.filter((it) => !it.from && (!only || it.key === only));
  if (only && !todo.length) throw new Error(`no rendered recipe "${only}"`);
  // a picture that starts from another one waits for it
  todo.splice(0, todo.length, ...todo.filter((x) => !x.init), ...todo.filter((x) => x.init));
  const made = [];
  for (const it of todo) {
    const out = join(p.render, `${it.key}.png`);
    if (existsSync(out) && !force) { log(`skip  ${it.key} (rendered; reroll it to change it)`); continue; }
    if (it.init && !existsSync(join(p.render, `${it.init}.png`))) throw new Error(`${it.key} starts from ${it.init}, which is not rendered yet`);
    if (provider === runLocal) { const ready = localReady(rec); if (!ready.ok) throw new Error(`stopped before ${it.key}: ${ready.why}`); log(`render ${it.key} (roll ${it.roll}, ${it.size.join('x')}; ${ready.freeGB.toFixed(0)} GB free)`); }
    const tmp = join(p.render, `.${it.key}.tmp.png`); rmSync(tmp, { force: true });   // mflux never overwrites; it would write key_1.png
    const t0 = Date.now();
    const r = await provider(tmp, it, promptFor(it, rec), root);
    if (r.code !== 0 || !existsSync(tmp)) throw new Error(`the render of ${it.key} failed: ${String(r.err || '').trim().split('\n').slice(-3).join(' | ').slice(0, 300)}`);
    renameSync(tmp, out);
    const secs = Math.round((Date.now() - t0) / 1000), prompt = promptFor(it, rec);
    appendFileSync(p.log, `${new Date().toISOString()} ${it.key} roll=${it.roll} ${it.size.join('x')} provider=local${it.init ? ` init=${it.init} strength=${it.strength ?? 0.5}` : ''} ${secs}s\n`);
    appendLog(root, { kind: 'picture', key: it.key, take: it.roll, tool: provider === runLocal ? 'local model: FLUX.1-schnell through mflux, 8-bit, 4 steps' : 'a provider given to render()', size: it.size, ...(it.init ? { init: it.init, strength: it.strength ?? 0.5 } : {}), prompt, hash: promptHash(prompt), people: it.people || [], seconds: secs, cost: 0, verdict: 'open' });
    made.push(it.key);
  }
  return made;
}

// every-road art reroll <key> --why "<reason>" [--roll n]: the old render moves to art/rejected/ with the reason, the
// recipe's roll goes up by one (or to n), and the picture is rendered again. Its pick is cleared.
export async function reroll(root, key, { why, roll = null, log = console.log, provider } = {}) {
  if (!why || !why.trim()) throw new Error('a reroll needs a reason: --why "the lamp is on the wrong side"');
  const p = P(root); const raw = JSON.parse(readFileSync(p.recipes, 'utf8'));
  const it = (raw.items || []).find((x) => x.key === key);
  if (!it || it.from) throw new Error(`no rendered recipe "${key}"`);
  const ref = referenceOf(readPassports(root).passports, key);
  // A reference is still being found until it is picked; from then on it is fixed.
  const refPicked = ref && foldLog(readLog(root).lines).get(`picture|${key}`) && [...foldLog(readLog(root).lines).get(`picture|${key}`).values()].some((t) => t.verdict === 'picked');
  if (refPicked) throw new Error(`${key} is the reference picture of ${ref.file}: a reference is never rendered again. A new look is a new passport (cast/${ref.id.split('@')[0]}@<look>/passport.md) with a picture of its own`);
  if (!provider) { const ready = localReady(loadRecipes(root)); if (!ready.ok) throw new Error(`nothing was changed: ${ready.why}`); }   // the old render stays until a new one can be made
  const old = join(p.render, `${key}.png`);
  appendLog(root, { kind: 'picture', key, take: it.roll, verdict: 'rejected', why: why.trim() });
  if (existsSync(old)) { mkdirSync(p.rejected, { recursive: true }); renameSync(old, join(p.rejected, `${key}-r${it.roll}.png`)); appendFileSync(join(p.rejected, 'REASONS.md'), `- ${today()} · ${key} roll ${it.roll}: ${why.trim()}\n`); }
  it.roll = roll !== null ? Number(roll) : it.roll + 1;
  writeFileSync(p.recipes, JSON.stringify(raw, null, 1) + '\n');
  const picks = readJson(p.picks, {}); delete picks[key]; writeFileSync(p.picks, JSON.stringify(picks, null, 1) + '\n');
  return render(root, { only: key, log, ...(provider ? { provider } : {}) });
}

// every-road art pick <key …> | --all: the author's pick of what is rendered now.
export function pick(root, keys) {
  const rec = loadRecipes(root); const p = P(root); const picks = readJson(p.picks, {});
  const want = keys.includes('--all') ? rec.items.map((x) => x.key) : keys;
  for (const k of want) {
    const it = rec.items.find((x) => x.key === k); if (!it) throw new Error(`no recipe "${k}"`);
    if (!it.from && !existsSync(join(p.render, `${k}.png`)) && !ownPicture(root, k)) throw new Error(`${k} is not rendered yet`);
    picks[k] = { roll: it.from ? null : it.roll, date: today() };
    // The author's own picture (put in art/render/, never rendered here) has no take in the log yet: write one first,
    // so the generations check sees what made it. A rendered picture already has its take from render.
    const own = !it.from && ownPicture(root, k);
    if (own && !foldLog(readLog(root).lines).get(`picture|${k}`)?.get(String(it.roll))?.tool) appendLog(root, { kind: 'picture', key: k, take: it.roll, tool: "the author's own picture, put in art/render/", file: own.slice(P(root).render.length + 1), verdict: 'open' });
    if (!it.from) appendLog(root, { kind: 'picture', key: k, take: it.roll, verdict: 'picked' });   // a variant is made from its source's take
  }
  writeFileSync(p.picks, JSON.stringify(picks, null, 1) + '\n');
  return want;
}
function ownPicture(root, key) { for (const ext of ['.png', '.jpg', '.jpeg']) { const f = join(P(root).render, key + ext); if (existsSync(f)) return f; } return null; }

// Hand fixes and variant steps, with sharp. Each step works on the whole picture at its current size.
async function applySteps(buf, steps) {
  const { default: sharp } = await import('sharp');
  for (const s of steps || []) {
    const [op, v] = Object.entries(s)[0];
    const meta = await sharp(buf).metadata(); const W = meta.width, H = meta.height;
    if (op === 'crop') buf = await sharp(buf).extract({ left: v[0], top: v[1], width: v[2], height: v[3] }).png().toBuffer();
    else if (op === 'flip') buf = await sharp(buf).flop().png().toBuffer();
    else if (op === 'light') { const c = v.c ?? 1; buf = await sharp(buf).modulate({ brightness: v.b ?? 1, saturation: v.s ?? 1 }).linear(c, 128 * (1 - c)).png().toBuffer(); }
    else if (op === 'tint') { const [r, g, b] = v.rgb; buf = await sharp(buf).composite([{ input: { create: { width: W, height: H, channels: 4, background: { r, g, b, alpha: v.amount ?? 0.3 } } } }]).png().toBuffer(); }
    else if (op === 'vignette') { const k = Math.max(0, Math.min(1, Number(v))); const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="v" cx="50%" cy="50%" r="72%"><stop offset="0.45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${k}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`; buf = await sharp(buf).composite([{ input: Buffer.from(svg) }]).png().toBuffer(); }
    else if (op === 'paint') { const [x, y, w, h] = v.box; const patch = await sharp(buf).extract({ left: v.from[0], top: v.from[1], width: w, height: h }).png().toBuffer(); buf = await sharp(buf).composite([{ input: patch, left: x, top: y }]).png().toBuffer(); }
  }
  return buf;
}

// every-road art pack [--all]: every picked picture, with its fixes, to public/art/<key>.webp and manifest.json.
// Refuses a picture the author has not picked (or whose pick was for an earlier roll) unless --all.
export async function pack(root, { all = false, log = console.log } = {}) {
  let sharp; try { ({ default: sharp } = await import('sharp')); } catch (e) { throw new Error('packing pictures needs sharp (npm install --save-dev sharp)'); }
  const rec = loadRecipes(root); const p = P(root); const cfg = readConfig(root);
  const picks = readJson(p.picks, {});
  const unpicked = rec.items.filter((it) => !picks[it.key] || (!it.from && picks[it.key].roll !== it.roll && !ownPicture(root, it.key)));
  if (unpicked.length && !all) throw new Error(`not picked yet: ${unpicked.map((x) => x.key).join(', ')}. Look at the contact sheet (every-road art sheet), then every-road art pick <key>`);
  const outDir = join(root, cfg.content.art, '..'); mkdirSync(outDir, { recursive: true });
  const mf = join(root, cfg.content.art); const manifest = readJson(mf, { style: '', items: {} }); manifest.items = manifest.items || {};
  const source = async (it) => {
    if (it.from && it.raw) { const f0 = ownPicture(root, it.from); if (!f0) throw new Error(`${it.from} is not rendered (art/render/${it.from}.png)`); return applySteps(readFileSync(f0), it.steps); }
    if (it.from) return applySteps(await source(rec.items.find((x) => x.key === it.from)), it.steps);
    const f = ownPicture(root, it.key); if (!f) throw new Error(`${it.key} is not rendered (art/render/${it.key}.png)`);
    return applySteps(readFileSync(f), it.fix);
  };
  const done = [];
  for (const it of rec.items) {
    if (unpicked.includes(it) && !all) continue;
    const [w, h] = KINDS[it.kind].size;
    const buf = await source(it);
    const file = `${it.key}.${KINDS[it.kind].png ? 'png' : 'webp'}`;
    if (it.kind === 'sticker') writeFileSync(join(outDir, file), await stickerOf(buf, it, root));
    else {
      // A background whose fixes cropped it to another shape (a cream border cut off its sides) keeps that shape, at the
      // standard height: the engine reads each picture's own aspect, and squeezing it back to 16:10 would crop its top and bottom.
      const m = await sharp(buf).metadata(), keepShape = it.kind === 'bg' && (it.fix || []).some((s) => s.crop) && Math.abs(m.width / m.height - w / h) > 0.02;
      await (keepShape ? sharp(buf).resize({ height: h }) : sharp(buf).resize(w, h, { fit: 'cover', position: it.kind === 'portrait' ? 'north' : 'centre' })).webp({ quality: KINDS[it.kind].q }).toFile(join(outDir, file));
    }
    const k = manifestKey(it.key); const was = manifest.items[k] || {};
    manifest.items[k] = { ...was, src: file, ...((it.kind === 'portrait' || it.kind === 'sticker') && it.name ? { name: it.name } : {}), ...(it.pos ? { pos: it.pos } : {}), ...(Number.isFinite(it.ground) && it.ground > 0 ? { ground: it.ground } : {}), ...(typeof it.alt === 'string' && it.alt ? { alt: it.alt } : {}) };   // alt: what the picture shows, in a line (told to an agent in the seat, who cannot see it)
    for (const ext of ['.svg', it.kind === 'sticker' ? '.webp' : '.png']) { const ph = join(outDir, it.key + ext); if (existsSync(ph) && ph !== join(outDir, file)) rmSync(ph); }
    done.push(it.key);
  }
  manifest.style = rec.styleName || 'painted';
  writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n');
  log(`pack: ${done.length} picture${done.length === 1 ? '' : 's'} into ${cfg.content.art.replace(/\/[^/]+$/, '/')}`);
  return done;
}

// every-road art placeholders: a flat card with its name for every picture that has none yet, so the story plays
// before any art exists. Which pictures: every recipe, and every picture the story itself names (names: the keys
// the walk saw, "bg-landing", "portrait-wren"), so it works on day one with no recipes at all. A placeholder that
// nothing names any more (the starter chapter's, once it is replaced) is taken away.
export function placeholders(root, { names = null } = {}) {
  const cfg = readConfig(root);
  let items = [];
  if (existsSync(P(root).recipes)) { try { items = (JSON.parse(readFileSync(P(root).recipes, 'utf8')).items || []).filter((x) => KEY_RE.test(x.key || '')); } catch (e) { throw new Error(`art/recipes.json is not valid JSON: ${e.message}`); } }
  const want = new Map(items.map((it) => [it.key, it.name || '']));
  for (const k of names || []) if (/^(bg|portrait|sticker)-[a-z0-9_-]+$/.test(k) && !want.has(k)) want.set(k, '');
  const outDir = join(root, cfg.content.art, '..'); mkdirSync(outDir, { recursive: true });
  const mf = join(root, cfg.content.art); const manifest = readJson(mf, { style: 'placeholder', items: {} }); manifest.items = manifest.items || {};
  const made = [], gone = [];
  for (const [key, name] of want) {
    const k = manifestKey(key);
    if (manifest.items[k] && existsSync(join(outDir, manifest.items[k].src))) continue;
    writeFileSync(join(outDir, `${key}.svg`), placeholderSvg(key.replace(/^(bg|portrait|sticker)-/, '').replace(/[-_]/g, ' '), key.startsWith('sticker-')));
    manifest.items[k] = { src: `${key}.svg`, ...(name ? { name } : {}) }; made.push(key);
  }
  if (names) for (const [k, it] of Object.entries(manifest.items)) {
    const key = k.replace(/^bg\./, 'bg-').replace(/^portrait\./, 'portrait-').replace(/^sticker\./, 'sticker-');
    if (!want.has(key) && it && /\.svg$/.test(it.src || '')) { rmSync(join(outDir, it.src), { force: true }); delete manifest.items[k]; gone.push(key); }
  }
  writeFileSync(mf, JSON.stringify(manifest, null, 2) + '\n');
  return { made, gone };
}

// Where each picture is used: the chapter, scene and words of the screens that name it, from the walk's runs.
export function usesOf(data, walked) {
  const uses = {}, seen = new Set();
  const portraits = (data.system && data.system.portraits && data.system.portraits.people) || {};
  for (const r of walked.runs) for (const [ch, C] of Object.entries(r.chapters)) {
    const c = data.chapters.find((x) => x.id === ch); const n = data.chapters.indexOf(c) + 1;
    C.tags.forEach((t, i) => {
      // who is on screen: a portrait: tag or a paragraph's ^key; which picture they wear comes from portraits.json
      const people = [...(typeof t.portrait === 'string' && t.portrait !== 'none' ? [t.portrait] : []), ...((C.who || [])[i] || [])];
      const worn = (who) => { const rules = portraits[who]; return rules ? rules.map((r) => r.art).filter(Boolean).map((k) => k.replace(/^portrait\./, 'portrait-')) : [`portrait-${who}`]; };
      const keys = [...['bg', 'cue', 'hit'].filter((k) => typeof t[k] === 'string').map((k) => `bg-${t[k]}`), ...people.flatMap(worn)];
      for (const key of keys) {
        const id = `${key}|${C.text[i]}`; if (seen.has(id)) continue; seen.add(id);
        const si = (c.meta.scenes || []).findIndex((s) => s.id === C.at[i]);
        (uses[key] = uses[key] || []).push({ where: `Ch ${n} · Scene ${si + 1} · ${si >= 0 ? c.meta.scenes[si].title : ''}`, text: C.text[i].replace(/\s+/g, ' ').slice(0, 110) });
      }
    });
  }
  return uses;
}

// every-road art sheet: art/sheet.html, every picture (packed if it is, else its render) with its key, roll, whether it
// is picked, the subject, and where the story uses it. Also art/sheet.png, a picture of the sheet.
export async function sheet(root, { data = null, walked = null, png = true } = {}) {
  const rec = loadRecipes(root); const p = P(root); const cfg = readConfig(root);
  const picks = readJson(p.picks, {});
  const uses = data && walked ? usesOf(data, walked) : {};
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const outDir = join(root, cfg.content.art, '..');
  // Variants have no render of their own: the sheet shows them made from their source's render, as pack will.
  const prev = join(p.render, '.sheet'); mkdirSync(prev, { recursive: true });
  for (const it of rec.items.filter((x) => x.from || (x.fix && x.fix.length))) {
    const chain = []; let src = it; while (src && src.from) { chain.unshift(src); src = rec.items.find((x) => x.key === src.from); }
    const base = src && ownPicture(root, src.key); if (!base) continue;
    try { let buf = chain.length && chain[0].raw ? readFileSync(base) : await applySteps(readFileSync(base), src.fix); for (const v of chain) buf = await applySteps(buf, v.steps); writeFileSync(join(prev, `${it.key}.png`), buf); } catch (e) { /* sharp missing: the unfixed render shows */ }
  }
  // What is shown: the render with its fixes (or the variant) as pack would make it today; a packed file only when
  // nothing newer exists. So a fix added after packing shows at once.
  const imgOf = (it) => { if (it.kind === 'sticker') { const cut = join(outDir, `${it.key}.png`); if (existsSync(cut)) return cut; } const v = join(prev, `${it.key}.png`); if (existsSync(v)) return v; const packed = join(outDir, `${it.key}.webp`); if (existsSync(packed) && !ownPicture(root, it.key)) return packed; const own = ownPicture(root, it.key); if (own) return own; const ph = join(outDir, `${it.key}.svg`); return existsSync(ph) ? ph : ''; };
  const cards = rec.items.map((it) => {
    const img = imgOf(it); const pk = picks[it.key]; const isPicked = pk && (it.from || pk.roll === it.roll);
    const u = (uses[it.key] || []).slice(0, 3).map((x) => `<li><b>${esc(x.where)}</b>${x.text ? ` · ${esc(x.text)}` : ''}</li>`).join('');
    // each passport's flaw, as a question to answer by eye: the quickest way to see a look drifting
    const flaws = sourcePeople(it, rec).map((who) => rec.passports[who]).filter(Boolean).map((pp) => `<p class="flaw">Check ${esc(pp.name)}: ${esc(pp.flaw)}? <span>yes / no</span></p>`).join('');
    return `<figure class="${it.kind}"><div class="img">${img ? `<img src="file://${esc(img)}" alt="">` : '<span>not rendered</span>'}</div><figcaption><p class="k">${esc(it.key)} <span class="${isPicked ? 'ok' : 'todo'}">${isPicked ? 'picked' : 'not picked'}</span></p><p class="m">${it.from ? `variant of ${esc(it.from)}: ${esc((it.steps || []).map((s) => Object.keys(s)[0]).join(', '))}` : `roll ${it.roll} · ${it.size.join('×')}${it.init ? ` · from ${esc(it.init)}` : ''}${it.fix ? ` · fixes: ${esc(it.fix.map((s) => Object.keys(s)[0]).join(', '))}` : ''}`}</p>${it.subject ? `<p class="s">${esc(it.subject)}</p>` : ''}${u ? `<ul>${u}</ul>` : '<p class="s warn">not used by any screen</p>'}${flaws}</figcaption></figure>`;
  }).join('\n');
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(cfg.title)}: contact sheet</title><style>
body{margin:0;padding:24px;background:#141414;color:#eee;font:14px/1.4 system-ui,sans-serif}h1{font:600 22px Georgia,serif;margin:0 0 4px}.lead{color:#aaa;margin:0 0 18px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:18px}figure{margin:0;background:#1d1d1d;border-radius:10px;overflow:hidden}
.img{aspect-ratio:16/10;background:#000;display:flex;align-items:center;justify-content:center}.portrait .img{aspect-ratio:3/4;max-height:420px}.sticker .img{aspect-ratio:1;max-height:340px;background:repeating-conic-gradient(#2a2a2a 0 25%,#333 0 50%) 0 0/24px 24px}.sticker .img img{object-fit:contain}.img img{width:100%;height:100%;object-fit:cover}
figcaption{padding:10px 12px}.k{font:600 14px ui-monospace,monospace;margin:0}.flaw{margin:6px 0 0;color:#f0c674;font-size:13px}.flaw span{color:#888;margin-left:6px}.ok{color:#7c7;font-weight:500}.todo{color:#e9a23b;font-weight:500}.m{color:#aaa;margin:2px 0}.s{color:#ccc;margin:6px 0 0;font-size:13px}.warn{color:#e9a23b}ul{margin:6px 0 0;padding-left:16px;color:#bbb;font-size:13px}
</style><h1>${esc(cfg.title)}: contact sheet</h1><p class="lead">${rec.items.length} pictures · ${Object.keys(picks).length} picked · ${esc(rec.style.slice(0, 160))}${rec.style.length > 160 ? '…' : ''}</p><div class="grid">
${cards}
</div>`;
  writeFileSync(p.sheet, html);
  if (png) {
    const { launch } = await import('./browser.mjs'); const b = await launch();
    try { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx.newPage(); await pg.goto(`file://${p.sheet}`); await pg.waitForTimeout(400); await pg.screenshot({ path: join(root, 'art/sheet.png'), fullPage: true }); } finally { await b.close(); }
  }
  return { file: p.sheet, items: rec.items.length, picked: Object.keys(picks).length };
}

// Who is in a picture: its own people, or, for a variant, its source's.
function sourcePeople(it, rec) { let x = it; for (let i = 0; x && x.from && i < 8; i++) x = rec.items.find((y) => y.key === x.from); return (x && x.people) || []; }

export function status(root) {
  const rec = loadRecipes(root); const p = P(root); const picks = readJson(p.picks, {}); const cfg = readConfig(root);
  const outDir = join(root, cfg.content.art, '..');
  return rec.items.map((it) => ({ key: it.key, rendered: it.from ? 'variant' : ownPicture(root, it.key) ? 'yes' : 'no', picked: !!(picks[it.key] && (it.from || picks[it.key].roll === it.roll)), packed: existsSync(join(outDir, `${it.key}.${KINDS[it.kind] && KINDS[it.kind].png ? 'png' : 'webp'}`)) }));
}
export const rejectedList = (root) => (existsSync(P(root).rejected) ? readdirSync(P(root).rejected).filter((f) => extname(f) === '.png') : []);

// ── Stickers ──
// A sticker is a character on its own, cut out of the plain backdrop it was painted on, so it can stand on any
// picture (a story where the reader picks the cast: any cast on any scene, with no picture made per reader). The
// render is a single character on a plain backdrop; pack lifts it out (on a Mac, with the system's own subject lift:
// lib/cutout.swift, macOS 14 or later; no service), trims it, gives it a thin white sticker edge (outline,
// px; 0 for none) and stands it on its feet at the foot of a transparent 512x512 PNG. A picture you put in
// art/render/ yourself that is already transparent is used as it is: nothing is lifted.
export async function stickerOf(buf, it, root) {
  const { default: sharp } = await import('sharp');
  const meta = await sharp(buf).metadata();
  let cut = buf;
  const opaque = !meta.hasAlpha || (await sharp(buf).extractChannel(3).stats()).channels[0].min === 255;
  if (opaque) cut = cutout(buf, root, it.key);
  cut = await sharp(cut).trim({ threshold: 1 }).png().toBuffer();
  const edge = it.outline ?? 5;
  if (edge > 0) {
    const m = await sharp(cut).metadata(); const pad = edge * 2 + 2;
    const padded = await sharp(cut).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    // the white edge: the outline of the cut-out, grown by `edge` pixels (a blur of its alpha, cut hard)
    const grown = await sharp(padded).extractChannel(3).blur(Math.max(0.6, edge * 0.7)).threshold(6).toColourspace('b-w').png().toBuffer();
    const white = await sharp({ create: { width: m.width + pad * 2, height: m.height + pad * 2, channels: 3, background: { r: 252, g: 250, b: 244 } } }).joinChannel(grown).png().toBuffer();
    cut = await sharp(white).composite([{ input: padded }]).png().toBuffer();
  }
  const [W, H] = KINDS.sticker.size, foot = 6;
  const fitted = await sharp(cut).resize(W - 16, H - 16 - foot, { fit: 'inside' }).png().toBuffer();
  const fm = await sharp(fitted).metadata();
  return sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: fitted, left: Math.round((W - fm.width) / 2), top: H - foot - fm.height }])
    .png({ palette: true, quality: 92, effort: 8 }).toBuffer();
}
// The system's subject lift (macOS 14+). Compiled once into the story's build/ folder (git-ignored), then run.
function cutout(buf, root, key) {
  if (platform() !== 'darwin') throw new Error(`${key}: cutting a sticker out of its backdrop needs a Mac (macOS 14 or later); or put a transparent PNG in art/render/${key}.png`);
  const src = join(ENGINE_DIR, 'lib/cutout.swift'), bin = join(root, 'build', 'cutout');
  mkdirSync(join(root, 'build'), { recursive: true });
  if (!existsSync(bin)) { const c = spawnSync('swiftc', ['-O', src, '-o', bin], { encoding: 'utf8' }); if (c.status !== 0) throw new Error(`could not build the cut-out tool (swiftc): ${(c.stderr || '').slice(-300)}`); }
  const tin = join(root, 'build', `.cut-${key}-in.png`), tout = join(root, 'build', `.cut-${key}-out.png`);
  writeFileSync(tin, buf);
  const r = spawnSync(bin, [tin, tout], { encoding: 'utf8' });
  rmSync(tin, { force: true });
  if (r.status !== 0 || !existsSync(tout)) throw new Error(`${key}: the cut-out found no character to lift (${(r.stderr || r.stdout || '').trim().slice(0, 200)}); reroll it on a plainer backdrop`);
  const out = readFileSync(tout); rmSync(tout, { force: true });
  return out;
}
