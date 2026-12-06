// Every tap answers (the kids edition, docs/KIDS.md K7). A child taps everything, so everything they tap answers at
// once, with a sound and a small motion, and nothing is a dead tap:
//   a button, a card, a choice, a switch   a small squash-and-hop, and its own sound; a soft "pop" where it had none
//   a character on the picture             a wiggle and its own sound (engine/ui/stickers.js)
//   the picture, the words, the title,     a little burst of stars where the finger landed, and a bell note (one of
//   any bare place                         eight, by how far across the screen it was)
// With reduced motion every motion is a soft glow instead (nothing moves), and the sound is the same.
// The sounds never nag and never run on their own (K8): each is the answer to one tap, and the end of the book has
// one small celebration that plays once and is still.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
// What a child would call "a thing to press".
export const TAPPABLE = 'button, a[href], [role="button"], .choice, .cast-card, .cast-slot, .sheet-btn, .linkbtn';

export function createKidsTouch({ app, audio, reduced }) {
  const layer = el('div', 'sparks'); layer.setAttribute('aria-hidden', 'true'); layer.id = 'sparks'; app.append(layer);
  let answered = 0;
  const later = (fn, ms) => setTimeout(fn, ms);

  // A small motion on the thing tapped (a glow, where motion is reduced).
  function pop(e) {
    if (!e || !e.classList) return;
    const cls = reduced ? 'tap-glow' : 'tap-pop';
    e.classList.remove('tap-pop', 'tap-glow'); void e.offsetWidth; e.classList.add(cls);
    later(() => e.classList.remove(cls), 520);
  }
  // Stars where a finger landed.
  function sparkle(x, y, n = 8) {
    if (reduced) {   // one ring that fades: light, not movement
      const r = el('i', 'spark ring'); r.style.left = `${x}px`; r.style.top = `${y}px`; layer.append(r); later(() => r.remove(), 700); return;
    }
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.5, d = 26 + Math.random() * 34;
      const s = el('i', 'spark', i % 3 === 0 ? '✦' : '★'); s.style.left = `${x}px`; s.style.top = `${y}px`;
      s.style.setProperty('--dx', `${Math.round(Math.cos(a) * d)}px`); s.style.setProperty('--dy', `${Math.round(Math.sin(a) * d) - 10}px`); s.style.setProperty('--s', (0.7 + Math.random() * 0.7).toFixed(2));
      layer.append(s); later(() => s.remove(), 900);
    }
  }
  // A note by how far across the screen the finger landed: eight, on a happy scale.
  const noteAt = (x) => Math.max(0, Math.min(7, Math.floor((x / Math.max(1, window.innerWidth)) * 8)));

  // A tap is a pointer that goes down and up in about the same place, quickly. Pointer events, not "click": on an iPad
  // (and in WebKit) a tap on plain text, the title or the picture makes no click at all, and would be a dead tap.
  function answer(t, x, y, key = false) {
    if (!(t instanceof Element)) return;
    const hit = t.closest(TAPPABLE);
    if (key && hit) { const r = hit.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }   // a key press: from the middle of the thing
    const before = audio.asked();
    answered++;
    if (t.closest('.sticker')) return;   // a character answers for itself (a wiggle, its sound)
    if (hit) {
      if (!(hit.matches('.cast-card') && !reduced)) pop(hit);   // (a card wiggles for itself)
      // Its own handler (the click that follows) may make a sound of its own; if it did not, a soft pop.
      later(() => { if (audio.asked() === before) audio.play(hit.matches('.kback, .cast-back') ? 'boop' : 'pop'); }, 45);
      return;
    }
    sparkle(x, y);   // at once
    pop(t.closest('.para, .ask, .end-title, .gate-title, .cast-title, .recap li'));
    later(() => { if (audio.asked() === before) audio.play('twinkle', { note: noteAt(x) }); }, 45);
  }
  let down = null;
  window.addEventListener('pointerdown', (ev) => { if (ev.isPrimary !== false) down = { x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId }; }, true);
  window.addEventListener('pointerup', (ev) => {
    const d = down; down = null; if (!d || d.id !== ev.pointerId) return;
    if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 12 || performance.now() - d.t > 700) return;   // a drag or a long press is not a tap
    answer(ev.target, ev.clientX, ev.clientY);
  }, true);
  window.addEventListener('pointercancel', () => { down = null; }, true);
  window.addEventListener('click', (ev) => { if (ev.detail === 0) answer(ev.target, ev.clientX, ev.clientY, true); }, true);   // a key press (and a programmatic click)

  // The end of the book: a handful of stars come down and a few bells ring, once. Then everything is still.
  function celebrate() {
    audio.play('tada');
    if (reduced) { pop(document.getElementById('endTitle')); return; }
    const W = window.innerWidth;
    for (let i = 0; i < 22; i++) {
      const s = el('i', 'spark fall', i % 2 ? '✦' : '★'); s.style.left = `${Math.round(Math.random() * W)}px`; s.style.top = '-24px';
      s.style.setProperty('--dy', `${Math.round(window.innerHeight * (0.5 + Math.random() * 0.45))}px`); s.style.setProperty('--dx', `${Math.round(Math.random() * 80 - 40)}px`); s.style.setProperty('--s', (0.8 + Math.random() * 0.9).toFixed(2));
      s.style.animationDelay = `${Math.round(Math.random() * 800)}ms`;
      layer.append(s); later(() => s.remove(), 2800);
    }
  }
  return { pop, sparkle, celebrate, answered: () => answered, layer };
}
