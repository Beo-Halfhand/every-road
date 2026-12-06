// Reach scan: runs INSIDE the page (pass it to page.evaluate). With a sheet open (Settings, the chapter list, the save
// slots), is everything on it within a finger's reach? The card is inside the screen; every control on it can be scrolled
// into view and is then the thing under the finger (nothing lies over it); and the way out (opts.closer) is on the screen
// without scrolling, at the top of the sheet and at the bottom. A sheet that is taller than a short or narrow window and
// cannot scroll (it was pinned to the bottom with its top and its close button off the screen) fails here.
export const reachOnPage = (opts) => {
  const hits = [];
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const sheet = [...document.querySelectorAll('.sheet')].filter((s) => !s.hidden && s.getBoundingClientRect().height > 0).pop();
  if (!sheet) return { hits: [{ kind: 'no-sheet', detail: 'no sheet is open' }], controls: 0 };
  const card = sheet.querySelector('.sheet-card');
  const name = `#${sheet.id || 'sheet'}`;
  const inside = (r, box) => r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.left >= box.left - 1 && r.right <= box.right + 1;
  const screen = { top: 0, left: 0, right: vw, bottom: vh };
  const cr = card.getBoundingClientRect();
  if (!inside(cr, screen)) hits.push({ kind: 'card-off-screen', detail: `${name}'s card is at ${Math.round(cr.top)}..${Math.round(cr.bottom)} of a screen ${vh} tall (${Math.round(cr.left)}..${Math.round(cr.right)} of ${vw} wide): part of it is off the screen and nothing scrolls it back` });
  // every scroller inside the card
  const scrollers = [card, ...card.querySelectorAll('*')].filter((e) => { const o = getComputedStyle(e).overflowY; return /auto|scroll/.test(o) && e.scrollHeight > e.clientHeight + 1; });
  const closer = opts.closer ? sheet.querySelector(opts.closer) : null;
  const visibleAndHit = (e) => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const clip = { top: Math.max(0, cr.top), bottom: Math.min(vh, cr.bottom), left: Math.max(0, cr.left), right: Math.min(vw, cr.right) }; if (!inside(r, clip)) return false; const x = r.left + r.width / 2, y = r.top + r.height / 2; const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
  const controls = [...card.querySelectorAll('button, a[href], select, input, [role="button"]')].filter((e) => !e.disabled && !e.hidden && !e.closest('[hidden]') && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length);
  const label = (e) => `${e.id ? '#' + e.id : e.localName}${(e.textContent || e.getAttribute('aria-label') || '').trim() ? ` "${(e.textContent || e.getAttribute('aria-label')).trim().replace(/\s+/g, ' ').slice(0, 28)}"` : ''}`;
  if (closer) {
    for (const where of ['top', 'bottom']) {
      for (const s of scrollers) s.scrollTop = where === 'top' ? 0 : s.scrollHeight;
      if (!visibleAndHit(closer)) hits.push({ kind: 'closer-lost', detail: `${label(closer)} is not on the screen with the sheet scrolled to its ${where}: a person has to scroll to leave` });
    }
    for (const s of scrollers) s.scrollTop = 0;
  } else if (opts.closer) hits.push({ kind: 'no-closer', detail: `${name} has no ${opts.closer}` });
  for (const c of controls) {
    c.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (!visibleAndHit(c)) { const r = c.getBoundingClientRect(); hits.push({ kind: 'unreachable', detail: `${label(c)} in ${name} cannot be scrolled to where a finger reaches it (at ${Math.round(r.top)}..${Math.round(r.bottom)}, the screen is ${vh} tall)` }); }
  }
  for (const s of scrollers) s.scrollTop = 0;
  return { hits, controls: controls.length, scrolls: scrollers.length, card: { top: Math.round(cr.top), bottom: Math.round(cr.bottom) } };
};
