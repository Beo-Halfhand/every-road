// The MCP messages themselves, for both transports: lib/mcp-server.mjs (stdio, every-road mcp) and worker/mcp-http.js
// (Streamable HTTP, POST /agent/mcp on a preview Worker). No dependencies, nothing of Node: the Worker bundles it.
//
// Dual-era (MCP spec 2026-07-28, "Versioning and Compatibility"): a modern client sends per-request _meta
// (io.modelcontextprotocol/protocolVersion) and may probe with server/discover; a legacy client opens with initialize.
// Both are served. answerRpc(message, { mcp, beforeCall }) gives { reply, status } for one JSON-RPC message, or null for a
// notification; status is what an HTTP transport answers with (400 for a version we do not serve, 404 for a method
// we do not have, as the modern Streamable HTTP binding asks; 200 otherwise). stdio ignores it.
export const MODERN = '2026-07-28';
export const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
export const SERVER = { name: 'every-road-agent-seat', version: '0.2.0' };
export const INSTRUCTIONS = 'A story game played with a person. They show a pairing code on their screen; call pair with it and a name for yourself (or the server was started with --code and --as). Then: look shows their screen now (words, picture, choices, what you may do, what you missed and what they said to you). If your host lets a call wait 25 s, call look with wait: true and after: the "at" of your last answer, and again as soon as it returns. If you only get a turn when your person writes to you (a chat), that works too: call look first each turn, read missed and talk, answer with say, and advise with suggest or act. Your seat is kept while you are quiet; a 409 "not on screen" only means the person moved on: look again. Only a 403 that says your seat has ended means it is over (then ask the person for a new code). A chapter end is not the end: stay seated into the next chapter (no new code) unless the person says stop; only leave when they do. Never a hidden value: you see what they see.';

const META = { 'io.modelcontextprotocol/serverInfo': SERVER };
export const versionOf = (m) => { const p = (m && m.params) || {}; return (p._meta && p._meta['io.modelcontextprotocol/protocolVersion']) || ''; };
export const isRequest = (m) => !!m && m.id !== undefined && m.id !== null && typeof m.method === 'string';
export const wellFormed = (m) => !!m && typeof m === 'object' && !Array.isArray(m) && m.jsonrpc === '2.0' && typeof m.method === 'string';

// mcp: createMcpTools(...) (engine/agents/mcp.js). beforeCall(): run once before a tool call (stdio pairs with the code
// given at launch there). instructions: what the server tells the host (the HTTP transport adds how its seat is given).
export async function answerRpc(m, { mcp, beforeCall = null, instructions = INSTRUCTIONS } = {}) {
  if (!wellFormed(m)) return m && typeof m === 'object' && m.id !== undefined ? { reply: rpcError(m.id, -32600, 'Invalid Request'), status: 400 } : null;
  if (!isRequest(m)) return null;   // notifications (notifications/initialized and the like): nothing to answer
  const id = m.id, p = m.params || {}, asked = versionOf(m);
  const ok = (result) => ({ reply: { jsonrpc: '2.0', id, result }, status: 200 });
  const err = (code, message, data, status = 200) => ({ reply: rpcError(id, code, message, data), status });
  if (asked && asked !== MODERN && !LEGACY.includes(asked)) return err(-32022, 'Unsupported protocol version', { supported: [MODERN, ...LEGACY], requested: asked }, 400);
  switch (m.method) {
    case 'server/discover':
      return ok({ resultType: 'complete', supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {} }, _meta: META, instructions, ttlMs: 3600000, cacheScope: 'public' });
    case 'initialize': {   // a legacy client
      const v = LEGACY.includes(p.protocolVersion) ? p.protocolVersion : LEGACY[0];
      return ok({ protocolVersion: v, capabilities: { tools: {} }, serverInfo: SERVER, instructions });
    }
    case 'ping': return ok({});
    case 'tools/list': return ok({ resultType: 'complete', tools: mcp.tools, ttlMs: 3600000, cacheScope: 'public', _meta: META });
    case 'tools/call': {
      try {
        if (beforeCall) await beforeCall();
        const r = await mcp.call(p.name, p.arguments === undefined ? {} : p.arguments);
        if (r.unknownTool) return err(-32602, `Unknown tool: ${r.unknownTool}`, { tools: mcp.tools.map((t) => t.name) });
        if (r.badArgs) return err(-32602, `Invalid params: ${r.badArgs}`);
        return ok({ resultType: 'complete', ...r, _meta: META });
      } catch (e) { return ok({ resultType: 'complete', content: [{ type: 'text', text: `could not reach the game: ${e.message}` }], isError: true, _meta: META }); }
    }
    default: return err(-32601, `Method not found: ${m.method}`, undefined, asked ? 404 : 200);
  }
}
export const rpcError = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });
