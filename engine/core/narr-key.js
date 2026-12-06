// Narration: one spoken clip for each paragraph a screen can show, found by a key made from the paragraph's own
// words. A branching story needs no table of screens: whatever paragraph is on screen, its words name its clip, and a
// paragraph whose words change simply has no clip until it is recorded again (it is shown, not read).
//
// Pure, and shared by the recorder (lib/narrate.mjs) and the page (engine/ui/narration.js): both must make the same
// key from the same paragraph.
//   spoken(p)       the words of one paragraph as they are read: the engine's marks taken off (^portrait, @Name:, the
//                   curly quotes the page puts round a spoken line), white space made single. '' for a ◆ note: a
//                   consequence note is the game's own line, not the narrator's, and is not read.
//   narrKey(p)      the clip's name for that paragraph: 11 characters, 0-9 a-z ('' when nothing is read).
//   paragraphsOf(t) the paragraphs of one screen's text, as the page splits them (on ¶).
export function spoken(p) {
  let s = String(p || '').trim();
  s = s.replace(/^\^[a-z_0-9]+\s+/, '');
  if (s.startsWith('◆')) return '';
  s = s.replace(/^@[\p{L}][\p{L}\p{N} .'’-]{0,38}?:\s+/u, '');
  s = s.replace(/^“([\s\S]*)”$/, '$1');
  return s.replace(/\s+/g, ' ').trim();
}
// Who says a paragraph: the @Name: it opens with, or '' for the narrator.
export function speakerOf(p) {
  const m = /^(?:\^[a-z_0-9]+\s+)?@([\p{L}][\p{L}\p{N} .'’-]{0,38}?):\s+/u.exec(String(p || '').trim());
  return m ? m[1] : '';
}
// cyrb53 (public domain, bryc): 53 bits, the same in the browser and in Node, no async.
export function narrKey(p) {
  const s = spoken(p); if (!s) return '';
  let h1 = 0xdeadbeef ^ 0x5eed, h2 = 0x41c6ce57 ^ 0x5eed;
  for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(11, '0');
}
export const paragraphsOf = (text) => String(text || '').split(/\s*¶\s*/).map((p) => p.trim()).filter(Boolean);

// The story's narration settings (story.config.json "narration"), checked and filled in.
//   voices   { <id>: { label, engine: 'kokoro', voice, speed, lang } }  how each voice is recorded
//   voice    the voice the game reads with ('' until one is chosen: then nothing is read, except a voice asked for
//            by the address while the samples are being heard, ?voice=<id>)
//   samples  { screens: [screen IDs], voices: [ids], note }  the sample page (preview builds only)
//   base     where the clips are, under the site: sound/narration/
//   roads    how many random roads the recorder walks to find every paragraph (400; more where picks fill the words)
export function narrationOf(config) {
  const n = (config && config.narration) || null;
  if (!n || n.enabled === false) return null;
  const voices = n.voices && typeof n.voices === 'object' ? n.voices : {};
  const samples = n.samples && Array.isArray(n.samples.screens) ? { screens: n.samples.screens.map(String), voices: (Array.isArray(n.samples.voices) ? n.samples.voices : Object.keys(voices)).filter((v) => voices[v]), note: String(n.samples.note || '') } : null;
  return { voices, voice: voices[n.voice] ? String(n.voice) : '', samples, base: String(n.base || 'sound/narration/'), roads: Number.isInteger(n.roads) && n.roads > 0 ? n.roads : 400 };
}
// A voice's manifest for one chapter: sound/narration/<voice>/<chapter>.json
//   { v: 1, voice, chapter, made, clips: { <key>: { ms, words, screen } }, total: { clips, words, ms, bytes } }
export const manifestPath = (voice, chapter) => `${voice}/${chapter}.json`;
export const clipPath = (voice, chapter, key) => `${voice}/${chapter}/${key}.m4a`;
