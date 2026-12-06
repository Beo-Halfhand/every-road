// The preview's old address, kept as a redirect (2026-11-15): the preview moved to every-road-preview. Every path and
// query goes to the same place at the new address, with a permanent redirect, so old links (and ?dev=1) still work.
const TO = 'https://every-road-preview.halfhand.workers.dev';
export default {
  fetch(request) {
    const u = new URL(request.url);
    return Response.redirect(`${TO}${u.pathname}${u.search}${u.hash}`, 301);
  },
};
