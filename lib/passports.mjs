// Passports: one locked file for each look of each character, so every picture of them is made from the same words.
//
//   cast/<id>/passport.md      bo, june, you; a new look is a new passport: cast/bo@mud/passport.md
//
//   # Bo
//   One or two lines about who this is (notes; never pasted anywhere).
//   Prompt: an old blue heeler cattle dog, …, his left ear torn short at the tip
//   Flaw: his left ear torn short at the tip
//   Reference: portrait-bo
//
// Prompt is pasted word for word into every art prompt for a picture that shows them (a recipe's "people": ["bo"]).
// Flaw is the one fixed detail that makes drift easy to see: it must be part of the Prompt, and the contact sheet
// asks it as a question under every picture of them. Reference (optional) is the picture that fixes the look; it is
// never rendered again: a new look is a new passport.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const CAST_DIR = 'cast';
export const ID = /^[a-z][a-z0-9_-]{0,30}(@[a-z0-9_-]{1,30})?$/;
const field = (text, name) => { const m = new RegExp(`^\\s*${name}:\\s*(.+?)\\s*$`, 'im').exec(text); return m ? m[1] : ''; };

// { passports: { id: { id, name, prompt, flaw, reference, file } }, problems: [...] }. No cast/ folder: none.
export function readPassports(root) {
  const dir = join(root, CAST_DIR); const passports = {}; const problems = [];
  if (!existsSync(dir)) return { passports, problems };
  for (const id of readdirSync(dir).sort()) {
    const d = join(dir, id); if (!statSync(d).isDirectory()) continue;
    const file = join(CAST_DIR, id, 'passport.md');
    if (!ID.test(id)) { problems.push(`${CAST_DIR}/${id}/: a passport's folder is a short lowercase id, with @look for another look of the same character (bo, bo@mud)`); continue; }
    if (!existsSync(join(root, file))) { problems.push(`${file} is missing`); continue; }
    const text = readFileSync(join(root, file), 'utf8');
    const p = { id, name: (/^#\s+(.+)$/m.exec(text) || [])[1] || id, prompt: field(text, 'Prompt'), flaw: field(text, 'Flaw'), reference: field(text, 'Reference'), file };
    if (!p.prompt) problems.push(`${file}: no "Prompt:" line (the words pasted into every picture of them)`);
    if (!p.flaw) problems.push(`${file}: no "Flaw:" line (the one fixed detail that shows drift)`);
    if (p.prompt && p.flaw && !p.prompt.toLowerCase().includes(p.flaw.toLowerCase())) problems.push(`${file}: the flaw ("${p.flaw}") is not in the Prompt line, so the picture is never told about it`);
    if (p.reference && !/^(bg|portrait|sticker)-[a-z0-9-]+$/.test(p.reference)) problems.push(`${file}: "Reference:" is a picture's key (portrait-bo)`);
    passports[id] = p;
  }
  return { passports, problems };
}
// The passport a picture key is the reference of, or null.
export const referenceOf = (passports, key) => Object.values(passports).find((p) => p.reference === key) || null;
