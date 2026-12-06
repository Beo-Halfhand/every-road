// The story's Worker. Static files (the game, the choice map, What changed, the agent page) are served straight from
// dist/; /sound/ reaches this script so that byte ranges are answered with 206 (phones' audio players ask for them),
// and on a preview build /agent/v1/ reaches the together seat's door (worker/agents.js), and /agent/mcp the same door
// as MCP tools over Streamable HTTP (worker/mcp-http.js). A story's own entry
// (build/worker-entry.mjs, written by every-road deploy) passes the story's data in and names the held-run class.
import { rangeResponse } from './range.js';
import { agentRoute, mcpRoute, heldRunClass } from './agents.js';

export function createWorker(data = { config: {}, chapters: [], build: { preview: false } }) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/sound/') && (request.method === 'GET' || request.method === 'HEAD')) {
        // The asset is fetched whole (no Range, no conditional headers), then cut here if a range was asked for.
        return rangeResponse(request, await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' })));
      }
      if (url.pathname.startsWith('/agent/v1/') || url.pathname === '/agent/v1') return agentRoute(request, env, url, data);
      if (url.pathname === '/agent/mcp' || url.pathname === '/agent/mcp/') return mcpRoute(request, env, url, data);
      { const c = url.pathname.match(/^\/agent\/mcp\/c\/([^/]{1,80})\/?$/); if (c) return mcpRoute(request, env, url, data, c[1]); }   // a connector link (0.0.29)   // the door's tools over MCP (worker/mcp-http.js)
      return env.ASSETS.fetch(request);
    },
  };
}
export { heldRunClass };
export default createWorker();
