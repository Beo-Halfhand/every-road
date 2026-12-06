// A machine-readable description of the read API, for builders and agents.
export function openapi(origin = '', note = '') {
  const run = { name: 'run', in: 'path', required: true, schema: { type: 'string' }, description: 'Run id (r_…). In the browser, "local" is the run on this device.' };
  const ch = { name: 'ch', in: 'path', required: true, schema: { type: 'string', example: 'ch1' } };
  const get = (summary, params = [], extra = {}) => ({ get: { summary, parameters: params, responses: { 200: { description: 'OK' }, 404: { description: 'Not found' }, ...extra } } });
  return {
    openapi: '3.1.0',
    info: { title: 'Every Road read API', version: 'v1', description: `Read-only. Player view only: hidden values open per chapter, after it is finished, in its recap. ${note}`.trim() },
    servers: origin ? [{ url: origin }] : [],
    paths: {
      '/api/v1': get('What this is, versions, routes'),
      '/api/v1/content': get('Chapters, their content hashes, scenes and choice points'),
      '/api/v1/content/{ch}/graph': get('Every choice point and option of a chapter, and which point follows which', [ch]),
      '/api/v1/runs': get('Runs on this device, newest first', [{ name: 'limit', in: 'query', schema: { type: 'integer', maximum: 50 } }, { name: 'after', in: 'query', schema: { type: 'string' } }]),
      '/api/v1/runs/{run}': get("A run's header", [run]),
      '/api/v1/runs/{run}/events': get("The player's view of the log: questions, picks, the lines shown after each", [run, { name: 'since', in: 'query', schema: { type: 'integer' } }]),
      '/api/v1/runs/{run}/view': get('What the player looked at on the way', [run]),
      '/api/v1/runs/{run}/chapters/{ch}/recap': get("A finished chapter's recap: its end-card sentences and its hidden values", [run, ch], { 409: { description: 'Chapter not finished: its hidden values stay hidden' } }),
      '/api/v1/stats/choices': get('How many runs on this device took each option (finished chapters only)'),
      '/api/v1/openapi.json': get('This description'),
    },
  };
}
