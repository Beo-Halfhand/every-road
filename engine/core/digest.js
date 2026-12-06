// The run's fingerprint: SHA-256 over the log in a fixed canonical form. The form is named in the run
// ("sha256-c1") because changing it would break every earlier commitment; a new form gets a new name.
// Canonical form c1: JSON with object keys sorted, no spaces, strings as JSON.stringify writes them,
// whole numbers only (anything else is refused), undefined fields left out.
import { DIGEST_FORM } from './events.js';

export function canonical(v) {
  if (v === null) return 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'number') { if (!Number.isInteger(v)) throw new Error(`canonical form holds whole numbers only, got ${v}`); return String(v); }
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  throw new Error(`canonical form cannot hold ${typeof v}`);
}

// What the fingerprint covers: the run's identity, the content it was played on, and every event.
export const digestBody = (run) => canonical({ form: DIGEST_FORM, schema: run.schema, game: run.game, run: run.run, content: run.content, events: run.events });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256(text, subtle = globalThis.crypto.subtle) {
  return hex(await subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
export async function digest(run, subtle) {
  return `${DIGEST_FORM}:${await sha256(digestBody(run), subtle)}`;
}
// A rolling fingerprint: each event hashed with the one before. One commitment per choice, if ever wanted.
export async function rolling(run, subtle) {
  let h = await sha256(canonical({ form: DIGEST_FORM, game: run.game, run: run.run, content: run.content }), subtle);
  const out = [];
  for (const ev of run.events) { h = await sha256(h + canonical(ev), subtle); out.push(h); }
  return out;
}
