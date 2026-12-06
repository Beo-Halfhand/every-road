// The choice map: one run drawn as a branching map. It reads only the read API: the chapter's graph, and the run's
// events (the player's view). The API handlers answer in the browser, from the run on this device, so nothing
// leaves it. It shows choices and sentences only, never a hidden value.
import data from 'every-road:data';
import graphs from 'every-road:graphs';
import { createApi } from '../api/handlers.js';
import { localRepo } from '../api/repo-local.js';
import { browserStore } from '../ports/store.js';
import { openChapters } from './locks.js';
import { mapCopy } from './copy.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const q = new URLSearchParams(location.search);
const want = q.get('run') || 'local';
// Shown inside the game's own page (while an agent is seated the map opens over the story, so the seat stays up): its
// own ways back to the game are hidden; the game's sheet has the way back.
if (q.get('embed') === '1') document.documentElement.classList.add('embedded');
const chId = q.get('ch') || 'ch1';
const isLocal = true;   // this version reads only the run on this device
const slotParam = q.get('slot'); const slot = slotParam === 'dev' ? 'dev' : slotParam ? Number(slotParam) : null;
let repo = null; try { repo = localRepo({ data, storage: browserStore, idsHash: want === 'ids' ? location.hash : '', slot }); } catch (e) { repo = localRepo({ data, storage: browserStore, idsHash: want === 'ids' ? location.hash : '' }); }
const api = createApi({ repo, data, graphs });
const TITLE = data.config.title || 'Story';
const runId = want === 'ids' ? 'local' : want;

function status(t, warn) { const s = $('mapStatus'); s.textContent = t; s.classList.toggle('warn', !!warn); }

function draw(graph, events) {
  const byPoint = new Map(events.filter((e) => e.ch === graph.chapter).map((e) => [e.point, e]));
  const map = $('map'); map.textContent = '';
  const columns = [];   // points grouped by column (two alternatives can share one: at the sign / staying put)
  for (const p of [...graph.points].sort((a, b) => a.order - b.order)) {
    const col = columns.find((c) => c.id === p.column);
    if (col) col.points.push(p); else columns.push({ id: p.column, scene: p.scene, points: [p] });
  }
  for (const sc of graph.scenes) {
    const cols = columns.filter((c) => c.scene === sc.id); if (!cols.length) continue;
    const sec = el('section', 'map-scene');
    sec.append(el('h2', '', `Scene ${graph.scenes.indexOf(sc) + 1} · ${sc.title}`));
    for (const col of cols) {
      const reached = col.points.find((p) => byPoint.has(p.id));
      for (const p of reached ? [reached] : col.points.slice(0, 1)) {
        const ev = byPoint.get(p.id);
        const row = el('div', `map-row kind-${p.kind}${ev ? '' : ' off'}`);
        row.append(el('div', 'map-q', p.title));
        const opts = el('div', 'map-opts');
        for (const o of p.options) {
          const taken = ev && ev.id === o.id;
          const label = taken ? ev.label : o.labels[0];
          const b = el('button', `map-opt${taken ? ' taken' : ''}${taken && ev.by === 'timer' ? ' waited' : ''}`, label);
          b.type = 'button'; b.dataset.point = p.id; b.dataset.id = o.id; if (taken) b.dataset.seq = String(ev.seq);
          b.addEventListener('click', () => detail(p, o, ev, taken));
          opts.append(b);
        }
        if (!ev) opts.append(el('span', 'map-off', reached === undefined && col.points.length > 1 ? 'Not reached on this run' : 'Not asked on this run'));
        row.append(opts); sec.append(row);
      }
    }
    map.append(sec);
  }
  requestAnimationFrame(line);
}

// The line through every lit pick, in the order they were made.
function line() {
  const svg = $('mapPath'), wrap = $('mapWrap'); svg.textContent = '';
  const box = wrap.getBoundingClientRect();
  const pts = [...document.querySelectorAll('.map-opt.taken')].sort((a, b) => a.dataset.seq - b.dataset.seq).map((b) => {
    const r = b.getBoundingClientRect(); return [r.left - box.left + r.width / 2, r.top - box.top + r.height / 2];
  });
  if (pts.length < 2) return;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const my = (y0 + y1) / 2; d += ` C${x0.toFixed(1)} ${my.toFixed(1)} ${x1.toFixed(1)} ${my.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`; }
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', d); svg.append(path);
}
window.addEventListener('resize', () => requestAnimationFrame(line));

function detail(p, o, ev, taken) {
  const d = $('detail'); d.textContent = '';
  const close = el('button', 'close', 'Close'); close.type = 'button'; close.addEventListener('click', () => { d.hidden = true; });
  d.append(close, el('p', 'q', taken ? ev.ask : (p.asks[0] || p.title)));
  if (taken) {
    d.append(el('p', 'a', ev.by === 'timer' ? `${ev.label} (the countdown ran out)` : ev.label));
    for (const n of ev.consequence) d.append(el('p', 'n', n));
  } else d.append(el('p', 'a', `${o.labels[0]}: not picked on this run.`));
  d.hidden = false;
}

const chNo = (id) => id.slice(2);

// The way back to the game: "Continue to Chapter N+1" when this chapter is finished and the next one exists
// and is still ahead of the run; "Back to the story" always. Both go to this device's run (a shared run's page only
// links back to the game). The map itself stays view-only.
function foot(all, reached) {
  const back = new URLSearchParams(); if (slot === 'dev') back.set('dev', '1'); else if (slot) back.set('slot', String(slot));
  const link = (go) => { const p = new URLSearchParams(back); if (want === 'local') p.set('go', go); const s = p.toString(); return `../${s ? `?${s}` : ''}`; };
  $('mapBack').href = link('story');
  const i = all.findIndex((c) => c.id === chId), next = all[i + 1];
  const here = reached.find((c) => c.id === chId), there = next && reached.find((c) => c.id === next.id);
  const more = want === 'local' && i >= 0 && !!next && !!(here && here.finished) && !(there && there.finished);
  $('mapNext').hidden = !more; if (more) { $('mapNext').textContent = `Continue to Chapter ${chNo(next.id)}`; $('mapNext').href = link('next'); }
  $('mapFoot').hidden = false;
}

async function main() {
  const list = await api({ path: '/api/v1/content' });
  const all = list.status === 200 ? list.body.chapters : [{ id: chId, title: '' }];
  const r = await api({ path: `/api/v1/runs/${encodeURIComponent(runId)}/events` });
  const head = r.status === 200 ? await api({ path: `/api/v1/runs/${encodeURIComponent(runId)}` }) : { status: 404 };
  const reached = head.status === 200 ? head.body.run.chapters : [];
  const open = openChapters(all, reached);
  // One tab per built chapter; the link keeps whichever run this page is showing. A locked one is not a link.
  if (all.length > 1) {
    const nav = $('mapChapters'); nav.textContent = '';
    all.forEach((c, i) => {
      const name = `Chapter ${chNo(c.id)}: ${c.title}`;
      if (!open.has(c.id)) { const s = el('span', 'locked', name); s.append(el('small', '', `Unlocks after Chapter ${chNo(all[i - 1].id)}`)); s.setAttribute('aria-disabled', 'true'); nav.append(s); return; }
      const a = el('a', '', name); const p = new URLSearchParams(location.search); p.set('ch', c.id);
      a.href = `?${p.toString()}${location.hash}`; if (c.id === chId) a.setAttribute('aria-current', 'page'); nav.append(a);
    });
  }
  foot(all, reached);
  const k = all.findIndex((c) => c.id === chId);
  if (k > 0 && !open.has(chId)) {   // locked: the title, and nothing of the chapter's path or choices
    $('mapTitle').textContent = `Chapter ${chNo(chId)}: ${all[k].title}`;
    document.title = `${TITLE}: choice map · Chapter ${chNo(chId)}`;
    $('mapLede').hidden = true; $('mapWrap').hidden = true;
    const box = el('p', 'map-locked', `Unlocks after Chapter ${chNo(all[k - 1].id)}.`); $('mapWrap').before(box);
    status(`${isLocal ? 'Your run has' : 'This run has'} not finished Chapter ${chNo(all[k - 1].id)} yet.`);
    return;
  }
  const g = await api({ path: `/api/v1/content/${chId}/graph` });
  if (g.status !== 200) { status('The choice graph is not available.', true); return; }
  const graph = g.body.graph;
  $('mapTitle').textContent = `Chapter ${chNo(chId)}: ${graph.title}`;
  document.title = `${TITLE}: choice map · Chapter ${chNo(chId)}`;
  if (r.status !== 200) {
    draw(graph, []);
    status(isLocal ? 'No run on this device yet. Play, and the map fills in as you go.' : 'That run is not shared, or the link is wrong.', true);
    return;
  }
  draw(graph, r.body.events);
  if (want === 'local') {   // "Copy my map": the run's choices in words, for comparing with someone else's
    const all2 = {}; for (const c of all) { const gg = await api({ path: `/api/v1/content/${c.id}/graph` }); if (gg.status === 200 && open.has(c.id)) all2[c.id] = gg.body.graph; }
    const copy = mapCopy({ game: data.config.game, title: TITLE, chapters: all.filter((c) => all2[c.id]), events: r.body.events, graphs: all2, reached });
    const btn = $('mapCopy'); btn.hidden = false;
    btn.addEventListener('click', async () => {
      const text = JSON.stringify(copy, null, 1);
      let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {}
      if (!ok) { const t = $('mapCopyText'); t.value = text; t.hidden = false; t.select(); }
      $('mapCopyNote').textContent = ok ? 'Copied: your choices, in words. Paste them next to someone else\'s to see where you parted.' : 'Select the text below and copy it.';
    });
  }
  const ch = reached.find((c) => c.id === chId) || null;
  const asked = new Set(graph.points.map((p) => p.id));
  const n = r.body.events.filter((e) => e.ch === chId && asked.has(e.point)).length;   // things looked at are not picks
  // What was looked at along the way (the player's own words for it, from the same view the Journal uses).
  const view = await api({ path: `/api/v1/runs/${encodeURIComponent(runId)}/view` });
  const seen = view.status === 200 ? (view.body.noticed || []).filter((x) => x.ch === chId) : [];
  if (seen.length) { const ul = $('noticedList'); ul.textContent = ''; for (const x of seen) { const li = el('li'); li.append(el('span', 'got', x.line)); ul.append(li); } $('noticed').hidden = false; }
  status(n || ch ? `${isLocal ? 'Your run, read from this device' : 'A shared run'}: ${n} picks${ch && ch.finished ? ', chapter finished' : ', still in progress'}.` : `${isLocal ? 'Your run has' : 'This run has'} not reached this chapter yet.`, !(n || ch));
  if (ch && ch.finished) {
    const rc = await api({ path: `/api/v1/runs/${encodeURIComponent(runId)}/chapters/${chId}/recap` });
    if (rc.status === 200) {
      const list = $('endingList'); list.textContent = '';
      // Sentences only on our own pages, even though a finished chapter's numbers are open in the API.
      for (const s of rc.body.recap.sentences) { const li = el('li'); li.append(el('span', 'did', s.label), el('span', 'got', s.text)); list.append(li); }
      $('ending').hidden = !rc.body.recap.sentences.length;
    }
  }
}
main().catch(() => status('Something went wrong drawing the map.', true));
