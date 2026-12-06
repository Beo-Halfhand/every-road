// Carried lines (0.0.30, from a Storm Night play): a paragraph whose words come from an earlier chapter's choice gets a
// light mark on screen, with a small "from Chapter 1" the reader can tap to see which choice put it there.
//
// Which paragraphs: worked out from the chapter's own ink when the story is built (lib/build.mjs), so nothing has to be
// tagged by hand. A chapter says which values it reads from earlier chapters (chapter.json "reads"); every paragraph of
// its ink that prints one of them ({first}) or turns on one ({wash == "soaked": …|…}) is carried. Each becomes a
// pattern of its words (an alternative for each branch, a wildcard for a printed value), and the page matches what it
// shows against them. Pure: no screen, no files.
//
//   carriedPatterns(inkSource, values) -> [{ src, values }]     at build time
//   carriedIn(patterns, rawParagraph)  -> [values]                on screen ([] for a paragraph that carries nothing)

const KEYWORDS = new Set(['and', 'or', 'not', 'true', 'false', 'mod', 'has', 'hasnt']);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The literal words of a template part: runs of white space are any white space, or none (a branch's words are
// spaced inside its braces, "{ x == 1: I saw it. | … }", and a paragraph on screen is trimmed).
const lit = (s) => esc(s).replace(/\s+/g, '\\s*');
// The index of the brace that closes the one at i, or -1.
function closeOf(s, i) { let d = 0; for (let k = i; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}') { d--; if (d === 0) return k; } } return -1; }
// Split at a character, at the top level only (not inside braces).
function topSplit(s, ch) { const out = []; let d = 0, from = 0; for (let k = 0; k < s.length; k++) { if (s[k] === '{') d++; else if (s[k] === '}') d--; else if (s[k] === ch && d === 0) { out.push(s.slice(from, k)); from = k + 1; } } out.push(s.slice(from)); return out; }
const idsIn = (expr) => (String(expr).replace(/"[^"]*"/g, ' ').match(/[A-Za-z_]\w*/g) || []).filter((w) => !KEYWORDS.has(w));

// One template (a paragraph's ink) as a pattern, and the names it reads. A branch that starts new paragraphs of its own
// ({dest == "archive": ¶ The primary archive…}, 2026-11-18): the words before its first ¶ stay in this paragraph, and
// each paragraph after one goes to extra, carried by the branch's condition. If no branch adds words to this
// paragraph, this paragraph does not read the condition.
function convert(t, ids, extra = null, carry = []) {
  let out = '', k = 0;
  while (k < t.length) {
    const i = t.indexOf('{', k);
    if (i < 0) { out += lit(t.slice(k)); break; }
    out += lit(t.slice(k, i));
    const j = closeOf(t, i); if (j < 0) { out += lit(t.slice(i)); break; }
    const inner = t.slice(i + 1, j);
    const colon = topSplit(inner, ':');
    if (colon.length > 1 && !/^\s*[~&!]/.test(inner)) {   // {cond: a|b}
      const cond = idsIn(colon[0]);
      const parts = topSplit(colon.slice(1).join(':'), '|').map((a) => topSplit(a, '¶'));
      if (extra) for (const segs of parts) for (const seg of segs.slice(1)) if (seg.trim()) extra.push({ t: seg.trim(), carry: [...carry, ...cond] });
      const heads = parts.map((segs) => segs[0]);
      if (heads.some((h) => h.trim()) || !parts.some((segs) => segs.length > 1)) for (const id of cond) ids.add(id);
      const alts = heads.map((a) => convert(a, ids, extra, [...carry, ...cond]));
      out += alts.length > 1 ? `(?:${alts.join('|')})` : `(?:${alts[0]})?`;
    } else if (topSplit(inner, '|').length > 1) {   // a sequence, a cycle or a shuffle
      out += `(?:${topSplit(inner.replace(/^\s*[~&!]/, ''), '|').map((a) => convert(a, ids)).join('|')})`;
    } else { for (const id of idsIn(inner)) ids.add(id); out += '(?:.+?)'; }   // a printed value
    k = j + 1;
  }
  return out;
}

export function carriedPatterns(source, values) {
  const want = new Set((values || []).map(String)); if (!want.size) return [];
  const out = [];
  // Ink functions that read a carried value ({left()} in Storm Night: "calves" or "horses" by the first field): a call
  // to one counts as reading what it reads. Followed through calls of calls.
  const fnIds = new Map(); let cur = null;
  for (const raw of String(source || '').split('\n')) {
    const m = /^\s*===\s*function\s+(\w+)/.exec(raw); if (m) { cur = new Set(); fnIds.set(m[1], cur); continue; }
    if (/^\s*===/.test(raw)) { cur = null; continue; }
    if (cur) for (const id of idsIn(raw.replace(/\/\/.*$/, ''))) cur.add(id);
  }
  const readsOf = (id, seen = new Set()) => { if (want.has(id)) return [id]; if (!fnIds.has(id) || seen.has(id)) return []; seen.add(id); return [...fnIds.get(id)].flatMap((x) => readsOf(x, seen)); };
  let inFn = false;
  // A multi-line conditional (ink's "{ cond:" on a line of its own, "- else:" / "- cond:" for the other branches, "}" to close;
  // a long story game was written this way): every paragraph line inside it carries the values its conditions read (0.0.32, from a
  // sibling game's polish). Each open block keeps the ids of its condition and of its other branches' conditions.
  const blocks = [];
  for (let line of String(source || '').split('\n')) {
    if (/^\s*===\s*function\b/.test(line)) { inFn = true; continue; }
    if (/^\s*===/.test(line)) inFn = false;
    if (inFn) continue;
    line = line.replace(/\/\/.*$/, '').trim();
    if (!line) continue;
    if (/^\{[^}]*:\s*$/.test(line)) { blocks.push(new Set(idsIn(line.slice(1, line.lastIndexOf(':'))))); continue; }   // "{ cond:"
    if (/^\{\s*$/.test(line)) { blocks.push(new Set()); continue; }   // "{" alone: its "- cond:" lines name the conditions
    if (blocks.length && /^-\s*[^-].*:\s*$/.test(line) && !/^-\s*\(/.test(line)) { for (const id of idsIn(line.replace(/^-\s*/, '').replace(/:\s*$/, ''))) blocks[blocks.length - 1].add(id); continue; }   // "- else:" / "- cond:"
    if (blocks.length && /^\}\s*$/.test(line)) { blocks.pop(); continue; }
    const inBlock = [...new Set(blocks.flatMap((b) => [...b]))];
    if (!line || /^(=|~|VAR\b|CONST\b|INCLUDE\b|->|\*|\+|TODO)/.test(line)) continue;
    line = line.replace(/^-\s*(\(\w+\)\s*)?/, '').replace(/\s*#.*$/, '').replace(/<>/g, '').replace(/->\s*[\w.]+/g, '').trim();
    if (!line.includes('{') && !inBlock.length) continue;
    const todo = topSplit(line, '¶').map((para) => ({ t: para.trim(), carry: inBlock }));
    for (let n = 0; n < todo.length && n < 500; n++) {
      const { t: p, carry } = todo[n]; if (!p.includes('{') && !carry.length) continue;
      const ids = new Set(carry); const extra = []; const src = convert(p, ids, extra, carry); todo.push(...extra);
      const vs = [...new Set([...ids].flatMap((x) => readsOf(x)))]; if (!vs.length) continue;
      if (src.split('(?:.+?)').join('').replace(/\\s\*/g, ' ').replace(/[^A-Za-z]/g, '').length < 8) continue;   // too few words of its own to know it by
      out.push({ src, values: vs });
    }
  }
  return out;
}

const compiled = new WeakMap();
export function carriedIn(patterns, raw) {
  if (!patterns || !patterns.length) return [];
  let res = compiled.get(patterns); if (!res) { res = patterns.map((p) => { try { return { re: new RegExp(p.src), values: p.values }; } catch (e) { return null; } }).filter(Boolean); compiled.set(patterns, res); }
  const text = String(raw || '').replace(/\s+/g, ' ').trim(); const hit = new Set();
  for (const r of res) if (r.re.test(text)) for (const v of r.values) hit.add(v);
  return [...hit];
}
