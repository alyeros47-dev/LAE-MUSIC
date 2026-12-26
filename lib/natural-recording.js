'use strict';
const crypto = require('node:crypto'),
  fs = require('node:fs'),
  path = require('node:path');
const { fail, transaction } = require('./transactions');
const { validateUrl, createMediaDownloader } = require('./media-download');
const { mediaHosts } = require('./studio-output');
const ID = /^[a-zA-Z0-9_-]{8,128}$/,
  UUID = /^[a-f0-9-]{36}$/;
const API = 'https://api.musicapi.ai/api/v1/sonic';
const UNCERTAIN =
  'Separation could not be confirmed. Do not submit it again. Contact support with this request number.';
function enabled(env) {
  return env.LAE_NATURAL_RECORDING_ENABLED === '1';
}
function permitted(env, id) {
  return String(env.LAE_RECORDING_TEST_ARTIST_IDS || '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => /^[1-9][0-9]*$/.test(x))
    .includes(String(id));
}
function provider({ env = process.env, fetcher = fetch } = {}) {
  async function request(endpoint, method = 'GET', payload) {
    const response = await fetcher(API + endpoint, {
      method,
      headers: { Authorization: 'Bearer ' + env.MUSICAPI_API_KEY, 'Content-Type': 'application/json' },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(45000),
    });
    const result = await response.json();
    if (!response.ok || (result.code && ![200, 102, 202].includes(Number(result.code))))
      throw fail(502, 'MusicAPI could not complete this request.');
    return result;
  }
  return {
    configured: () => !!env.MUSICAPI_API_KEY,
    separate: (clip) => request('/stems/basic', 'POST', { clip_id: clip }),
    status: (id) => request('/task/' + encodeURIComponent(id)),
  };
}
// Do not guess which result is instrumental: task-result schemas are not fully
// specified in the provider's stems documentation. Unknown shapes fail closed.
function instrumental(result, hosts) {
  const found = [];
  const add = (value) => {
    const url = typeof value === 'string' ? value : value?.audio_url || value?.url;
    if (url) found.push(validateUrl(url, hosts).href);
  };
  const data = result.data ?? result;
  for (const object of [result, data])
    if (object && !Array.isArray(object)) {
      add(object.instrumental_url);
      add(object.instrumental);
    }
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.stems)
      ? data.stems
      : Array.isArray(data?.songs)
        ? data.songs
        : [];
  for (const row of rows) {
    const label = [row.stem_type, row.type, row.name, row.title, row.metadata?.stem_type]
      .filter((x) => typeof x === 'string')
      .join(' ')
      .toLowerCase();
    if (
      /\b(instrumental|instrumentals|accompaniment)\b/.test(label) &&
      !/\b(vocals?|drums?|bass|guitar|piano)\b/.test(label.replace(/without vocals?/g, ''))
    )
      add(row);
  }
  const urls = [...new Set(found)];
  if (urls.length !== 1)
    throw fail(
      422,
      'MusicAPI did not identify one complete instrumental. This result needs review; no new separation was started.',
    );
  return urls[0];
}
function state(result) {
  if (['failed', 'timeout', 'forbidden', 'api_error'].includes(result.type)) return 'failed';
  const raw = String(
    result.status || result.state || result.data?.status || result.data?.state || '',
  ).toLowerCase();
  if (['failed', 'error', 'cancelled', 'canceled'].includes(raw)) return 'failed';
  if (['succeeded', 'completed', 'success'].includes(raw)) return 'succeeded';
  const rows = Array.isArray(result.data) ? result.data : [];
  if (rows.some((x) => ['failed', 'error'].includes(String(x.state || x.status).toLowerCase())))
    return 'failed';
  if (
    rows.length &&
    rows.every((x) =>
      ['succeeded', 'completed', 'success'].includes(String(x.state || x.status).toLowerCase()),
    )
  )
    return 'succeeded';
  return ['running', 'processing', 'in_progress'].includes(raw) ? 'running' : 'pending';
}
function visible(row) {
  return {
    id: row.id,
    status: row.status,
    source_task_id: row.source_task_id,
    clip_id: row.clip_id,
    message: row.message || undefined,
    instrumental:
      row.status === 'succeeded' ? '/api/recording/jobs/' + row.id + '/instrumental' : undefined,
  };
}
function create({
  pool,
  me,
  body,
  json,
  validOrigin,
  env = process.env,
  adapter = provider({ env }),
  clips = require('../musicapi-sonic').releaseProvider.clips,
  download,
  authorize,
} = {}) {
  const local = env.LAE_STEM_MODELS ? require('./natural-stems').createLocal(env, json) : null;
  const hosts = mediaHosts(env),
    get = download || createMediaDownloader({ hosts });
  const requireAccess =
    authorize ||
    async function (id) {
      await require('./artist-access').requirePackage(pool, id, env);
      await require('./creator-agreement').requireAcceptance(pool, id);
    };
  async function ownedSource(artist, task) {
    if (!ID.test(task || '') || task.startsWith('sonic-'))
      throw fail(400, 'Choose a completed Studio generation.');
    const q = await pool.query(
      "SELECT task_id FROM sonic_test_tasks WHERE creator_id=$1 AND task_id=$2 AND status='succeeded'",
      [artist, task],
    );
    if (!q.rowCount) throw fail(404, 'Completed Studio generation not found for this account.');
  }
  async function start(artist, input) {
    if (input.rightsConfirmed !== true)
      throw fail(400, 'Confirm that you may use this song and record your voice.');
    await ownedSource(artist, input.source_task_id);
    if (!ID.test(input.clip_id || '')) throw fail(400, 'Choose a song from your completed generation.');
    const old = await pool.query(
      'SELECT * FROM natural_recording_jobs WHERE artist_id=$1 AND source_task_id=$2 AND clip_id=$3',
      [artist, input.source_task_id, input.clip_id],
    );
    if (old.rowCount) return visible(old.rows[0]);
    if (env.LAE_STEM_SEPARATION_PAID_ENABLED !== '1')
      throw fail(403, 'Paid stem separation is awaiting authorization. No API credits have been used.');
    if (!adapter.configured()) throw fail(503, 'The existing MusicAPI connection is not configured.');
    await requireAccess(artist);
    const songs = await clips(input.source_task_id);
    if (!songs.some((song) => song.clip_id === input.clip_id))
      throw fail(404, 'This song does not belong to your generation.');
    // Commit a unique reservation BEFORE contacting the paid provider. An uncertain
    // response is never retried automatically, even after a server restart.
    const id = crypto.randomUUID();
    const claim = await pool.query(
      "INSERT INTO natural_recording_jobs(id,artist_id,source_task_id,clip_id,status) VALUES($1,$2,$3,$4,'submitting') ON CONFLICT(artist_id,source_task_id,clip_id) DO NOTHING RETURNING *",
      [id, artist, input.source_task_id, input.clip_id],
    );
    if (!claim.rowCount)
      return visible(
        (
          await pool.query(
            'SELECT * FROM natural_recording_jobs WHERE artist_id=$1 AND source_task_id=$2 AND clip_id=$3',
            [artist, input.source_task_id, input.clip_id],
          )
        ).rows[0],
      );
    let task;
    try {
      const result = await adapter.separate(input.clip_id);
      task = String(result.task_id || result.data?.task_id || '');
      if (!ID.test(task)) throw Error('Missing task reference');
    } catch {
      await pool.query(
        "UPDATE natural_recording_jobs SET status='verification_required',message=$2,updated_at=NOW() WHERE id=$1",
        [id, UNCERTAIN],
      );
      return visible({ ...claim.rows[0], status: 'verification_required', message: UNCERTAIN });
    }
    // If this write fails, the reservation stays submitting and cannot re-charge.
    const updated = await pool.query(
      "UPDATE natural_recording_jobs SET provider_task_id=$2,status='pending',updated_at=NOW() WHERE id=$1 RETURNING *",
      [id, task],
    );
    return visible(updated.rows[0]);
  }
  async function poll(artist, id) {
    return transaction(pool, async (db) => {
      const q = await db.query(
        'SELECT * FROM natural_recording_jobs WHERE id=$1 AND artist_id=$2 FOR UPDATE',
        [id, artist],
      );
      if (!q.rowCount) throw fail(404, 'Separation request not found for this account.');
      const row = q.rows[0];
      if (row.status === 'submitting') {
        if (Date.now() - new Date(row.created_at).getTime() > 60000) {
          await db.query(
            "UPDATE natural_recording_jobs SET status='verification_required',message=$2,updated_at=NOW() WHERE id=$1",
            [id, UNCERTAIN],
          );
          return visible({ ...row, status: 'verification_required', message: UNCERTAIN });
        }
        return visible(row);
      }
      if (
        !['pending', 'running'].includes(row.status) ||
        new Date(row.next_poll_at).getTime() > Date.now()
      )
        return visible(row);
      if (!adapter.configured()) throw fail(503, 'The existing MusicAPI connection is not configured.');
      let result;
      try {
        result = await adapter.status(row.provider_task_id);
      } catch {
        await db.query(
          "UPDATE natural_recording_jobs SET next_poll_at=NOW()+INTERVAL '20 seconds' WHERE id=$1",
          [id],
        );
        return {
          ...visible(row),
          message:
            'Status is temporarily unavailable. Check again shortly; do not start another request.',
        };
      }
      let status = state(result),
        url = null,
        message = null;
      if (status === 'succeeded')
        try {
          url = instrumental(result, hosts);
        } catch {
          status = 'verification_required';
          message = 'The instrumental result needs review. No extra separation was started.';
        }
      if (status === 'failed')
        message = 'MusicAPI could not separate this song. Contact support with this request number.';
      const updated = await db.query(
        "UPDATE natural_recording_jobs SET status=$2,instrumental_url=$3,message=$4,next_poll_at=NOW()+INTERVAL '20 seconds',updated_at=NOW() WHERE id=$1 RETURNING *",
        [id, status, url, message],
      );
      return visible(updated.rows[0]);
    });
  }
  async function handle(req, res, url) {
    const p = url.pathname,
      assets = {
        '/web/natural-recording-process.js': ['natural-recording-process.js', 'application/javascript'],
        '/web/natural-recording-demo.js': ['natural-recording-demo.js', 'application/javascript'],
        '/studio/recording': ['natural-recording.html', 'text/html; charset=utf-8'],
        '/web/natural-recording.css': ['natural-recording.css', 'text/css'],
        '/web/natural-recording.js': ['natural-recording.js', 'application/javascript'],
        '/web/natural-recording-audio.js': ['natural-recording-audio.js', 'application/javascript'],
        '/web/natural-recording-worklet.js': ['natural-recording-worklet.js', 'application/javascript'],
      };
    if (!assets[p] && !p.startsWith('/api/recording/')) return false;
    if (!enabled(env)) throw fail(404, 'Not found');
    const user = await me(req);
    if (!user) throw fail(401, 'Sign in to your artist account first.');
    if (!permitted(env, user.id)) throw fail(404, 'Not found');
    if (assets[p]) {
      if (!['GET', 'HEAD'].includes(req.method)) throw fail(405, 'Method not allowed');
      res.writeHead(200, {
        'Content-Type': assets[p][1],
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(
        req.method === 'HEAD'
          ? undefined
          : fs.readFileSync(path.join(__dirname, '../web', assets[p][0])),
      );
      return true;
    }

    if (!['GET', 'POST'].includes(req.method)) throw fail(405, 'Method not allowed');
    if (req.method === 'POST' && !validOrigin(req)) throw fail(403, 'Invalid request origin');
    if (local && p.startsWith('/api/recording/local/')) return local(req, res, url, user.id);
    if (!pool) throw fail(503, 'The Studio database is unavailable.');
    if (p === '/api/recording/session' && req.method === 'GET') {
      const sources = await pool.query(
        "SELECT task_id,created_at FROM sonic_test_tasks WHERE creator_id=$1 AND status='succeeded' ORDER BY created_at DESC LIMIT 30",
        [user.id],
      );
      const jobs = await pool.query(
        'SELECT * FROM natural_recording_jobs WHERE artist_id=$1 ORDER BY created_at DESC LIMIT 30',
        [user.id],
      );
      json(res, 200, {
        local_separation: !!local,
        paid_separation_enabled: env.LAE_STEM_SEPARATION_PAID_ENABLED === '1' && adapter.configured(),
        sources: sources.rows,
        jobs: jobs.rows.map(visible),
      });
      return true;
    }
    if (p === '/api/recording/songs' && req.method === 'GET') {
      const task = url.searchParams.get('task');
      await ownedSource(user.id, task);
      json(res, 200, {
        songs: (await clips(task)).map((x) => ({ clip_id: x.clip_id, title: x.title })),
      });
      return true;
    }
    if (p === '/api/recording/separate' && req.method === 'POST') {
      json(res, 202, await start(user.id, await body(req, 3000)));
      return true;
    }
    const match = p.match(/^\/api\/recording\/jobs\/([a-f0-9-]{36})(\/instrumental)?$/);
    if (match && UUID.test(match[1]) && req.method === 'GET') {
      if (!match[2]) {
        json(res, 200, await poll(user.id, match[1]));
        return true;
      }
      const q = await pool.query(
        "SELECT instrumental_url FROM natural_recording_jobs WHERE id=$1 AND artist_id=$2 AND status='succeeded'",
        [match[1], user.id],
      );
      if (!q.rowCount) throw fail(404, 'The instrumental is not ready for this account.');
      const media = await get(q.rows[0].instrumental_url, 'audio');
      res.writeHead(200, {
        'Content-Type': media.mime,
        'Content-Length': media.bytes.length,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(media.bytes);
      return true;
    }
    throw fail(404, 'Recording request not found.');
  }
  return { handle, start, poll };
}
module.exports = { create, provider, instrumental, state, enabled, permitted };
