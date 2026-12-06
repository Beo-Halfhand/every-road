// The in-page agent (0.0.27: a stub behind a flag; the design is docs/IN-PAGE-AGENT.md). A seat the page runs itself,
// for a person who has no agent of their own to bring. It is an agent like any other: it pairs through the same door
// with a code the page shows, holds a wait on observe, and says and advises through the same calls, so every seat rule
// (the pace floor, the say limits, never a hidden value, the person decides) holds for it as for an outside agent.
//
// The page keeps the agent's key in memory only, and nothing of it reaches the person's own storage. A brain is
// brain(look) -> [{ say: text } | { suggest: action, why }] for one look at the screen. Only stubBrain is built: it
// says what it sees and advises the first option, with no network at all. The provider brains (the person's own key, or
// a hosted small model) are in the design, not built: providerBrain() refuses, by design, until they are.
//
// It is switched on only by story.config.json "agents": { "inPage": true } on a preview build (lib/config.mjs), and then
// only offered in the seat sheet as "Seat the test agent in this page".
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const stubBrain = async (look) => {
  const o = look.observation || {};
  if (look.nudge) return [{ say: `(test agent) I am on ${o.screen || 'this screen'}; I only read along.` }];
  if (o.type === 'choice' && look.may === 'suggest') {
    const first = (look.actions || []).find((a) => a.type === 'choose' || a.type === 'play' || a.type === 'wait');
    return first ? [{ suggest: { type: first.type, ...(first.id ? { id: first.id } : {}), ...(first.input ? { input: first.input } : {}) }, why: 'the stub always picks the first option' }] : [];
  }
  return [];
};

// The person's own key, or a hosted model: designed (docs/IN-PAGE-AGENT.md), not built. It refuses, so a flag turned on
// by mistake can never send a word anywhere.
export function providerBrain() { return async () => { throw new Error('the provider brains are not built yet (docs/IN-PAGE-AGENT.md)'); }; }

// code: the pairing code the page just made. name: the seat's name. brain: stubBrain. request: fetch (the tests give
// their own). Returns { stop, done } (done resolves when the seat ends or stop() is called).
export function createInPageAgent({ code, name = 'helper', brain = stubBrain, request = (url, init) => fetch(url, init), base = '' }) {
  let key = '', run = '', stopped = false, ctrl = null;
  const call = async (method, path, body, query) => {
    const u = new URL(base + path, typeof location !== 'undefined' ? location.href : 'http://page.test/'); for (const [k, v] of Object.entries(query || {})) u.searchParams.set(k, v);
    ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const r = await request(u.toString(), { method, headers: { 'content-type': 'application/json', ...(key ? { 'x-agent-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: ctrl ? ctrl.signal : undefined });
    let j = {}; try { j = await r.json(); } catch (e) { /* not JSON */ }
    return { status: r.status, body: j };
  };
  const done = (async () => {
    const pr = await call('POST', '/agent/v1/pair', { code, agent: name, kind: 'live' });
    if (pr.status !== 200) return { ended: 'pair', error: pr.body.error || pr.status };
    key = pr.body.key; run = pr.body.run; let at = '';
    while (!stopped) {
      let look; try { look = await call('GET', `/agent/v1/runs/${run}/observe`, null, { wait: '1', ...(at ? { after: at } : {}) }); } catch (e) { if (stopped) break; await sleep(1000); continue; }
      if (look.status === 403) return { ended: look.body.ended || 'key' };
      if (look.status !== 200) { await sleep(1000); continue; }
      at = look.body.at || at;
      let acts = []; try { acts = await brain(look.body); } catch (e) { acts = []; }
      for (const a of acts || []) {
        if (stopped) break;
        const screen = look.body.observation && look.body.observation.screen;
        if (a.say) await call('POST', `/agent/v1/runs/${run}/say`, { text: String(a.say).slice(0, 280), ...(screen ? { screen } : {}) });
        else if (a.suggest) await call('POST', `/agent/v1/runs/${run}/suggest`, { action: a.suggest, why: a.why || '', ...(screen ? { screen } : {}) });
      }
    }
    return { ended: 'stopped' };
  })();
  return { done, stop() { stopped = true; try { if (ctrl) ctrl.abort(); } catch (e) { /* gone */ } } };
}
