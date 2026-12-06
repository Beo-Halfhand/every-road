// The kids edition's Worker: the story's files, and nothing else. Sound files reach this script so a byte range is
// answered with 206 (a phone's audio player asks for one); every other request is a file from dist/. There is no
// route to an agent here and none of the seat's code: a kids build cannot be reached by one (docs/KIDS.md).
import { rangeResponse } from './range.js';

export function createFilesWorker() {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/sound/') && (request.method === 'GET' || request.method === 'HEAD')) {
        return rangeResponse(request, await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' })));
      }
      return env.ASSETS.fetch(request);
    },
  };
}
export default createFilesWorker();
