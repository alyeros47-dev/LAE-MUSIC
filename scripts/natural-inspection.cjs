'use strict';
// Private Cloud inspection only. No database, API keys, generation or finance handlers.
const http = require('node:http'),
  { create } = require('../lib/natural-recording');
const env = { LAE_NATURAL_RECORDING_ENABLED: '1', LAE_RECORDING_TEST_ARTIST_IDS: '1' };
for (const k of ['LAE_STEM_MODELS', 'LAE_STEM_PYTHON', 'LAE_STEM_PYTHONPATH']) env[k] = process.env[k];
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
  res.end(JSON.stringify(data));
}
const studio = create({
  env,
  json,
  me: async () => ({ id: 1 }),
  validOrigin: (req) => {
    const origin = req.headers.origin;
    return (
      req.headers['sec-fetch-site'] === 'same-origin' &&
      origin &&
      origin !== 'null' &&
      req.headers['x-studio-client'] === 'recording'
    );
  },
});
const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; media-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    );
    const url = new URL(req.url, 'http://inspection.invalid');
    if (url.pathname === '/') url.pathname = '/studio/recording';
    if (url.pathname === '/api/recording/session' && req.method === 'GET')
      return json(res, 200, {
        inspection: true,
        local_separation: !!env.LAE_STEM_MODELS,
        sources: [],
        jobs: [],
        paid_separation_enabled: false,
      });
    if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/recording/local/'))
      return json(res, 404, { error: 'Unavailable in this private inspection.' });
    if (!(await studio.handle(req, res, url))) json(res, 404, { error: 'Not found.' });
  } catch (e) {
    if (!res.headersSent)
      json(res, e.status || 500, {
        error: e.status ? e.message : 'The temporary session could not complete this request.',
      });
    else res.destroy();
  }
});
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
