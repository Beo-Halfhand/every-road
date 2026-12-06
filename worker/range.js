// Byte ranges for the recorded sound (/sound/*). Static assets on Workers answer a Range request with the whole
// file and a 200. The game does not mind (it fetches each bed whole and decodes it), but an <audio> element does:
// the audition page's players, and Safari on a phone above all, ask for a range and expect 206 back.
// Pure: takes the request and the asset's full response, returns the response to send. Files here are a few
// hundred kilobytes, so a range is cut from the whole file in memory.
//   bytes=a-b   bytes=a-   bytes=-n     -> 206 with Content-Range
//   past the end, or nonsense           -> 416 with Content-Range: bytes */length
//   no Range header, or several ranges  -> the whole file, 200, with Accept-Ranges: bytes
export async function rangeResponse(request, asset) {
  if (!asset.ok) return asset;
  const head = request.method === 'HEAD';
  const headers = new Headers(asset.headers); headers.set('accept-ranges', 'bytes'); headers.delete('content-encoding');
  const range = request.headers.get('range');
  if (!range || !/^bytes=/.test(range) || range.includes(',')) return new Response(head ? null : asset.body, { status: 200, headers });
  const buf = await asset.arrayBuffer(); const len = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let start = NaN, end = NaN;
  if (m && (m[1] !== '' || m[2] !== '')) {
    if (m[1] === '') { const n = Number(m[2]); start = Math.max(0, len - n); end = len - 1; if (n === 0) start = NaN; }   // the last n bytes
    else { start = Number(m[1]); end = m[2] === '' ? len - 1 : Math.min(Number(m[2]), len - 1); }
  }
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= len) {
    headers.set('content-range', `bytes */${len}`); headers.delete('content-length'); headers.delete('content-type');
    return new Response(null, { status: 416, headers });
  }
  headers.set('content-range', `bytes ${start}-${end}/${len}`); headers.set('content-length', String(end - start + 1));
  return new Response(head ? null : buf.slice(start, end + 1), { status: 206, headers });
}
