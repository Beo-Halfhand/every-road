// The overlap check: things on screen drawn on top of each other (UX rule L3).
//
// fit-check catches split words, clipped text and sideways scroll. It does not catch two things drawn in the same
// place: a question printed across the last paragraph, a name printed across the scene label. This does.
//
// What counts as a thing: a run of text (measured by its ink, line by line, not by its block), a button or link,
// and a small picture (a face). The art behind the page is not a thing; text over art is the design.
// Two things overlap when their visible boxes share more than 3 px each way, neither is inside the other, and the
// one underneath is really showing there: nothing opaque lies between them. A thing behind an opaque sheet, the
// text panel or a full-screen card is covered, not overlapped. While a dialog is open only the dialog is measured.
// overlapsOnPage runs in the page (pass it to page.evaluate, with a list of allowed "<top> over <under>" patterns).
// Ported to the engine from the story it was first written for.
export function overlapsOnPage(allow = []) {
  const vw = innerWidth, vh = innerHeight, MIN = 3;
  const style = document.createElement('style'); style.textContent = '* { pointer-events: auto !important; }'; document.head.append(style);
  try {
    const dialogs = [...document.querySelectorAll('[aria-modal="true"]')].filter((d) => !d.hidden && d.getClientRects().length);
    const scope = dialogs.length ? dialogs[dialogs.length - 1] : document.body;
    const shown = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.1) return false; } return true; };
    // The part of a box that is on screen: clipped by the window and by every ancestor that clips or scrolls.
    const clip = (r, el) => {
      let x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(vw, r.right), y1 = Math.min(vh, r.bottom);
      for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
        const s = getComputedStyle(e); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const c = e.getBoundingClientRect();
        if (s.overflowX !== 'visible') { x0 = Math.max(x0, c.left); x1 = Math.min(x1, c.right); }
        if (s.overflowY !== 'visible') { y0 = Math.max(y0, c.top); y1 = Math.min(y1, c.bottom); }
      }
      return x1 - x0 > 1 && y1 - y0 > 1 ? { x0, y0, x1, y1 } : null;
    };
    const name = (el) => { const id = el.id ? '#' + el.id : ''; const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; return id || el.tagName.toLowerCase() + cls; };
    const label = (el) => `${name(el)} "${(el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 34)}"`;
    const things = [];
    const walk = (el) => {
      if (el.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(el.tagName)) return;
      if (!el.getClientRects().length || !shown(el)) return;
      if (/^(BUTTON|A|SELECT|INPUT|TEXTAREA)$/.test(el.tagName) || el.getAttribute('role') === 'button') {
        const b = clip(el.getBoundingClientRect(), el); if (b) things.push({ el, kind: 'button', boxes: [b] }); return;
      }
      const boxes = [];
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) { const b = clip(r, { parentElement: el }); if (b) boxes.push(b); }
      }
      if (boxes.length) things.push({ el, kind: 'text', boxes });
      else {
        const s = getComputedStyle(el), r = el.getBoundingClientRect(), area = r.width * r.height;
        if (/url\(/.test(s.backgroundImage) && area > 400 && area < vw * vh * 0.15) { const b = clip(r, el); if (b) things.push({ el, kind: 'picture', boxes: [b] }); }
      }
      for (const c of el.children) walk(c);
    };
    walk(scope);
    const opaque = (el) => { const s = getComputedStyle(el); if (s.backgroundImage !== 'none') return true; const m = s.backgroundColor.match(/rgba?\(([^)]+)\)/); if (!m) return false; const p = m[1].split(',').map((x) => parseFloat(x)); return (p.length < 4 ? 1 : p[3]) >= 0.85; };
    const hits = [], seen = new Set();
    for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) {
      const A = things[i], B = things[j];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      let worst = null;
      for (const a of A.boxes) for (const b of B.boxes) {
        const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (w > MIN && h > MIN && (!worst || w * h > worst.w * worst.h)) worst = { w, h, x: Math.max(a.x0, b.x0) + w / 2, y: Math.max(a.y0, b.y0) + h / 2 };
      }
      if (!worst) continue;
      // Which is on top at that point, and is the other one really showing under it?
      const stack = document.elementsFromPoint(worst.x, worst.y);
      const ia = stack.findIndex((e) => e === A.el || A.el.contains(e)), ib = stack.findIndex((e) => e === B.el || B.el.contains(e));
      if (ia < 0 || ib < 0) continue;
      const top = ia < ib ? A : B, under = ia < ib ? B : A;
      const covered = stack.slice(Math.min(ia, ib) + 1, Math.max(ia, ib)).some((e) => !e.contains(under.el) && !top.el.contains(e) && e !== top.el && opaque(e));
      if (covered) continue;
      const key = `${name(top.el)} over ${name(under.el)}`;
      if (allow.some((re) => new RegExp(re).test(key)) || seen.has(key)) continue;
      seen.add(key);
      hits.push({ key, top: label(top.el), under: label(under.el), w: Math.round(worst.w), h: Math.round(worst.h), at: [Math.round(worst.x), Math.round(worst.y)] });
    }
    const panel = document.getElementById('panel');
    return { hits, things: things.length, scroll: panel && panel.getClientRects().length ? Math.max(0, panel.scrollHeight - panel.clientHeight) : 0 };
  } finally { style.remove(); }
}
