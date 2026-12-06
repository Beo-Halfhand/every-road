// Pairing an outside agent to a player's run, with no accounts: the game shows a short code, the person gives it to
// their agent, the agent trades it for a key. The Worker keeps only hashes of the code and the key.
import { sha256 } from '../core/digest.js';

// No 0/O, 1/I/L: a code is read off a phone screen and typed or spoken.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_TTL_MS = 10 * 60 * 1000;
const pickFrom = (alphabet, n, random) => { const b = random(n); return [...b].map((x) => alphabet[x % alphabet.length]).join(''); };
export const defaultRandom = (n) => { const b = new Uint8Array(n); globalThis.crypto.getRandomValues(b); return b; };

export function newPairCode(random = defaultRandom) { const s = pickFrom(CODE_ALPHABET, 6, random); return `${s.slice(0, 3)}-${s.slice(3)}`; }
export const normalCode = (code) => String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isPairCode = (code) => new RegExp(`^[${CODE_ALPHABET}]{6}$`).test(normalCode(code));
export function newKey(random = defaultRandom) { return [...random(24)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
export const hashSecret = (s, subtle) => sha256(`every-road:${s}`, subtle);
