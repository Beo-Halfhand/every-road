// Particles on a canvas over the background art (dust, embers, snow, motes): fx:particles-low / -mid / -high / -gold.
// Off unless a story asks for them.
const MODES = {
  off:  { n: 0,   speed: 0,  size: [0, 0],     alpha: [0, 0],      col: '230,215,190', vy: 0,   haze: 0 },
  low:  { n: 34,  speed: 7,  size: [0.6, 1.7], alpha: [0.10, 0.36], col: '236,220,190', vy: -2,  haze: 0 },
  mid:  { n: 110, speed: 16, size: [0.8, 2.6], alpha: [0.12, 0.42], col: '216,206,190', vy: 7,   haze: 0.16 },
  high: { n: 230, speed: 46, size: [1.0, 4.6], alpha: [0.14, 0.55], col: '208,198,184', vy: 26,  haze: 0.42 },
  gold: { n: 64,  speed: 9,  size: [0.8, 2.3], alpha: [0.25, 0.80], col: '255,206,112', vy: -11, haze: 0 },
};

export function createParticles(canvas, reduced) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, parts = [], mode = MODES.off, haze = 0, raf = 0, last = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduced) drawStill();
  }
  function spawn(fromTop) {
    const m = mode;
    return {
      x: rnd(0, W), y: fromTop ? rnd(-H * 0.4, H * 0.2) : rnd(0, H),
      r: rnd(m.size[0], m.size[1]), a: rnd(m.alpha[0], m.alpha[1]),
      vx: rnd(-1, 1) * m.speed, vy: m.vy + rnd(-0.5, 0.5) * m.speed, ph: rnd(0, 6.28),
    };
  }
  function setMode(name) {
    const next = MODES[name] || MODES.off;
    const burst = next === MODES.high;
    mode = next;
    const scale = Math.min(1.6, Math.max(0.6, (W * H) / (420 * 420)));
    const n = Math.round(next.n * scale);
    if (burst) parts = [];
    while (parts.length > n) parts.pop();
    while (parts.length < n) parts.push(spawn(burst));
    for (const p of parts) { p.vx = rnd(-1, 1) * next.speed; p.vy = next.vy + rnd(-0.5, 0.5) * next.speed; p.a = rnd(next.alpha[0], next.alpha[1]); p.r = rnd(next.size[0], next.size[1]); }
    if (reduced) { haze = next.haze; drawStill(); } else if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }
  function paint() {
    ctx.clearRect(0, 0, W, H);
    if (haze > 0.004) { ctx.fillStyle = `rgba(${mode.col},${haze.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    for (const p of parts) {
      ctx.beginPath();
      ctx.fillStyle = `rgba(${mode.col},${p.a.toFixed(3)})`;
      ctx.arc(p.x, p.y, p.r, 0, 6.2832);
      ctx.fill();
    }
  }
  function drawStill() { paint(); }
  function frame(ts) {
    raf = 0;
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
    haze += (mode.haze - haze) * Math.min(1, dt * 0.9);
    for (const p of parts) {
      p.ph += dt;
      p.x += (p.vx + Math.sin(p.ph) * 4) * dt; p.y += p.vy * dt;
      if (p.x < -6) p.x = W + 6; else if (p.x > W + 6) p.x = -6;
      if (p.y < -6) p.y = H + 6; else if (p.y > H + 6) p.y = -6;
    }
    paint();
    if ((parts.length || haze > 0.004) && !document.hidden) raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !reduced && !raf) { last = 0; raf = requestAnimationFrame(frame); } });
  window.addEventListener('resize', resize);
  resize();
  return { setMode, resize };
}
