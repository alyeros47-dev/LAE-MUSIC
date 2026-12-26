'use strict';
// Local CPU inference is opt-in and isolated from payments and the provider client.
const crypto = require('node:crypto'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawn } = require('node:child_process'),
  { fail } = require('./transactions');
const frame = 44100 * 4,
  ttl = 30 * 60 * 1000,
  chunkLimit = 2 * 1024 * 1024;
function createLocal(env, json) {
  const root = env.LAE_STEM_MODELS;
  const jobs = new Map();
  function dispose(id) {
    const job = jobs.get(id);
    if (!job) return;
    jobs.delete(id);
    job.child?.kill();
    fs.rmSync(job.dir, { recursive: true, force: true });
  }
  const timer = setInterval(() => {
    for (const [id, j] of jobs) if (Date.now() - j.last > ttl) dispose(id);
  }, 60000);
  timer.unref();
  function launch(job) {
    job.state = 'running';
    const child = (job.child = spawn(
      env.LAE_STEM_PYTHON || 'python3',
      [
        '-B',
        path.join(__dirname, '../scripts/natural-stems/separate.py'),
        path.resolve(root),
        job.dir,
        job.mode,
      ],
      {
        env: {
          PATH: process.env.PATH,
          PYTHONPATH: env.LAE_STEM_PYTHONPATH || '',
          OPENBLAS_NUM_THREADS: '1',
          OMP_NUM_THREADS: '2',
        },
        timeout: 12 * 60 * 1000,
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    ));
    child.stdout.on('data', (buf) => {
      const n = Number(String(buf).trim().split(/\s+/).pop());
      if (n > job.progress && n < 100) job.progress = n;
    });
    child.on('error', () => {
      job.state = 'failed';
    });
    child.once('close', (code) => {
      job.child = null;
      fs.rmSync(path.join(job.dir, 'in.pcm'), { force: true });
      job.state = code === 0 ? 'ready' : 'failed';
      job.last = Date.now();
    });
  }
  return async function handle(req, res, url, owner) {
    if (!root) throw fail(404, 'Local separation is unavailable.');
    const action = url.pathname.slice('/api/recording/local/'.length);
    const id = req.headers['x-studio-job'];
    const post = req.method === 'POST';
    const reply = (data) => {
      json(res, 200, data);
      return true;
    };
    if (post && action === 'start') {
      const mode = req.headers['x-studio-mode'],
        size = Number(req.headers['x-studio-size']);
      if (
        !['basic', 'full'].includes(mode) ||
        !Number.isInteger(size) ||
        size < frame ||
        size > frame * 240 ||
        size % 4 ||
        req.headers['x-studio-rights'] !== 'confirmed'
      )
        throw fail(400, 'Confirm permission and choose a song between one second and four minutes.');
      if (
        jobs.size >= 8 ||
        [...jobs.values()].some(
          (j) => j.state === 'running' || (j.state === 'uploading' && Date.now() - j.last < 60000),
        )
      )
        throw fail(409, 'Another song is being separated. Please wait and try again.');
      const key = crypto.randomBytes(24).toString('hex'),
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lae-stems-'));
      jobs.set(key, {
        owner,
        dir,
        mode,
        size,
        state: 'uploading',
        bytes: 0,
        progress: 0,
        last: Date.now(),
        tracks:
          mode === 'basic'
            ? ['instrumental', 'vocals']
            : ['instrumental', 'vocals', 'bass', 'drums', 'piano', 'other'],
      });
      return reply({ key });
    }
    const job = jobs.get(id);
    if (!job || job.owner !== owner)
      throw fail(404, 'This temporary separation has expired. Please select your song again.');
    job.last = Date.now();
    if (post && action === 'discard') {
      dispose(id);
      return reply({ ok: true });
    }
    if (post && action === 'chunk') {
      const offset = Number(req.headers['x-studio-offset']);
      if (offset !== job.bytes || job.state !== 'uploading' || job.writing)
        throw fail(409, 'Audio chunk out of sequence.');
      job.writing = true;
      try {
        const chunks = [];
        let n = 0;
        for await (const c of req) {
          n += c.length;
          if (n > chunkLimit || n + offset > job.size) throw fail(413, 'Oversized audio chunk.');
          chunks.push(c);
        }
        if (!n || !jobs.has(id)) throw fail(400, 'Interrupted upload.');
        fs.appendFileSync(path.join(job.dir, 'in.pcm'), Buffer.concat(chunks), { mode: 0o600 });
        job.bytes += n;
        if (job.bytes === job.size) {
          if ([...jobs.values()].some((j) => j.state === 'running')) {
            dispose(id);
            throw fail(409, 'Worker busy. Please try again.');
          }
          launch(job);
        }
        return reply({ bytes: job.bytes });
      } finally {
        job.writing = false;
      }
    }
    if (!post && action === 'status')
      return reply({
        state: job.state,
        progress: job.progress,
        tracks: job.state === 'ready' ? job.tracks : [],
      });
    if (!post && job.state === 'ready' && job.tracks.includes(action)) {
      const filename = path.join(job.dir, action + '.wav');
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': fs.statSync(filename).size,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      const input = fs.createReadStream(filename);
      res.once('close', () => input.destroy());
      input.on('error', () => res.destroy());
      input.pipe(res);
      return true;
    }
    throw fail(404, 'Stem not available.');
  };
}
module.exports = { createLocal };
