'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  fs = require('node:fs'),
  { Pool } = require('pg');
const { create } = require('../lib/natural-recording');
test('natural recording jobs: isolated real PostgreSQL, simulated MusicAPI, no paid credits', async (t) => {
  const target = require('./ci-database.cjs').ciDatabase(),
    control = new Pool({ connectionString: target.href }),
    schema = 'natural_' + crypto.randomBytes(5).toString('hex');
  await control.query('CREATE SCHEMA ' + schema);
  const pool = new Pool({ connectionString: target.href, options: '-c search_path=' + schema, max: 15 });
  const env = {
    LAE_NATURAL_RECORDING_ENABLED: '1',
    LAE_RECORDING_TEST_ARTIST_IDS: '1,2',
    LAE_STEM_SEPARATION_PAID_ENABLED: '1',
  };
  let calls = 0,
    statusCalls = 0,
    failPost = false,
    response = {
      status: 'succeeded',
      data: [{ title: 'Owned song Instrumental', audio_url: 'https://cdn1.suno.ai/stem.mp3' }],
    },
    authorize = true;
  const adapter = {
    configured: () => true,
    separate: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      if (failPost) throw Error('fixture uncertain transport');
      return { task_id: 'provider-task-' + calls };
    },
    status: async () => {
      statusCalls++;
      return response;
    },
  };
  const instance = create({
    pool,
    env,
    adapter,
    clips: async () => [{ clip_id: 'owned-clip-123', title: 'Owned song' }],
    authorize: async () => {
      if (!authorize) throw Object.assign(Error('Package required'), { status: 402 });
    },
  });
  const input = { source_task_id: 'owned-task-123', clip_id: 'owned-clip-123', rightsConfirmed: true };
  try {
    await pool.query(
      'CREATE TABLE creators(id BIGINT PRIMARY KEY); INSERT INTO creators VALUES(1),(2); CREATE TABLE sonic_test_tasks(task_id TEXT PRIMARY KEY,creator_id BIGINT,status TEXT);',
    );
    await pool.query(
      fs.readFileSync(require.resolve('../migrations/051-natural-recording.sql'), 'utf8'),
    );
    await pool.query(
      "INSERT INTO sonic_test_tasks VALUES('owned-task-123',1,'succeeded'),('owned-task-456',1,'succeeded'),('owned-task-789',1,'succeeded'),('owned-task-999',1,'succeeded')",
    );
    await t.test(
      'consent, paid gate, source ownership and existing artist access are enforced before a paid call',
      async () => {
        await assert.rejects(
          instance.start(1, { ...input, rightsConfirmed: false }),
          (e) => e.status === 400,
        );
        await assert.rejects(instance.start(2, input), (e) => e.status === 404);
        env.LAE_STEM_SEPARATION_PAID_ENABLED = '0';
        await assert.rejects(instance.start(1, input), (e) => e.status === 403);
        env.LAE_STEM_SEPARATION_PAID_ENABLED = '1';
        authorize = false;
        await assert.rejects(instance.start(1, input), (e) => e.status === 402);
        authorize = true;
        await assert.rejects(
          instance.start(1, { ...input, clip_id: 'someone-elses-clip' }),
          (e) => e.status === 404,
        );
        assert.equal(calls, 0);
      },
    );
    let job;
    await t.test(
      'concurrent submissions and reloads create one durable job and one provider request',
      async () => {
        const results = await Promise.all(Array.from({ length: 10 }, () => instance.start(1, input)));
        job = results[0];
        assert(results.every((r) => r.id === job.id));
        assert.equal(calls, 1);
        const again = await instance.start(1, input);
        assert.equal(again.id, job.id);
        assert.equal(calls, 1);
        const row = (await pool.query('SELECT * FROM natural_recording_jobs WHERE id=$1', [job.id]))
          .rows[0];
        assert(row.rights_accepted_at);
        assert.equal(row.consent_version, 'natural-recording-v1');
      },
    );
    await t.test(
      'status polling is owned, serialized and imports only the trusted instrumental',
      async () => {
        await assert.rejects(instance.poll(2, job.id), (e) => e.status === 404);
        const results = await Promise.all(Array.from({ length: 6 }, () => instance.poll(1, job.id)));
        assert.equal(statusCalls, 1);
        assert(results.every((r) => r.status === 'succeeded'));
        assert.equal(results[0].instrumental, '/api/recording/jobs/' + job.id + '/instrumental');
        assert(!JSON.stringify(results).includes('cdn1.suno.ai'));
      },
    );
    await t.test(
      'uncertain POST response never causes an automatic paid retry, including a new service instance',
      async () => {
        failPost = true;
        const uncertain = await instance.start(1, { ...input, source_task_id: 'owned-task-456' });
        assert.equal(uncertain.status, 'verification_required');
        const before = calls;
        const restarted = create({
          pool,
          env,
          adapter,
          authorize: async () => {},
          clips: async () => [],
        });
        assert.equal(
          (await restarted.start(1, { ...input, source_task_id: 'owned-task-456' })).id,
          uncertain.id,
        );
        assert.equal(calls, before);
        failPost = false;
      },
    );
    await t.test(
      'unknown or untrusted stem results require review; failed jobs cannot re-charge',
      async () => {
        response = {
          status: 'succeeded',
          data: [{ title: 'Unknown', audio_url: 'https://cdn1.suno.ai/unknown.mp3' }],
        };
        const ambiguous = await instance.start(1, { ...input, source_task_id: 'owned-task-789' });
        assert.equal((await instance.poll(1, ambiguous.id)).status, 'verification_required');
        response = { status: 'failed' };
        const failed = await instance.start(1, { ...input, source_task_id: 'owned-task-999' });
        assert.equal((await instance.poll(1, failed.id)).status, 'failed');
        const count = calls;
        await instance.start(1, { ...input, source_task_id: 'owned-task-999' });
        assert.equal(calls, count);
      },
    );
    await t.test(
      'unfinished reservations after a process crash cannot be submitted or charged again',
      async () => {
        const reserved = crypto.randomUUID();
        await pool.query("INSERT INTO sonic_test_tasks VALUES('crashed-task-123',1,'succeeded')");
        await pool.query(
          "INSERT INTO natural_recording_jobs(id,artist_id,source_task_id,clip_id,status,created_at) VALUES($1,1,'crashed-task-123','owned-clip-123','submitting',NOW()-INTERVAL '2 minutes')",
          [reserved],
        );
        const before = calls;
        assert.equal(
          (await instance.start(1, { ...input, source_task_id: 'crashed-task-123' })).id,
          reserved,
        );
        assert.equal((await instance.poll(1, reserved)).status, 'verification_required');
        assert.equal(calls, before);
      },
    );
    await t.test(
      'pending and temporarily unavailable status checks are cooled down without paid retries',
      async () => {
        const pending = crypto.randomUUID();
        await pool.query(
          "INSERT INTO natural_recording_jobs(id,artist_id,source_task_id,clip_id,status,provider_task_id) VALUES($1,1,'pending-task-123','owned-clip-123','pending','pending-provider-123')",
          [pending],
        );
        response = { status: 'running' };
        const before = statusCalls;
        await Promise.all(Array.from({ length: 6 }, () => instance.poll(1, pending)));
        assert.equal(statusCalls, before + 1);
        await pool.query(
          "UPDATE natural_recording_jobs SET next_poll_at=NOW()-INTERVAL '1 second' WHERE id=$1",
          [pending],
        );
        let failedChecks = 0;
        const unavailable = create({
          pool,
          env,
          adapter: {
            configured: () => true,
            status: async () => {
              failedChecks++;
              throw Error('fixture unavailable');
            },
          },
        });
        const result = await unavailable.poll(1, pending);
        assert.equal(result.status, 'running');
        assert.match(result.message, /temporarily unavailable/);
        await unavailable.poll(1, pending);
        assert.equal(failedChecks, 1);
      },
    );
    await t.test(
      'new routes are isolated, authenticated, internal-only and protect instrumental files',
      async () => {
        function route({ env: config = env, user = { id: 1 }, valid = true } = {}) {
          return create({
            pool,
            env: config,
            adapter,
            me: async () => user,
            validOrigin: () => valid,
            body: async (req) => req.input,
            json: (res, code, data) => {
              res.code = code;
              res.data = data;
            },
            download: async () => ({ bytes: Buffer.from('fixture-mp3'), mime: 'audio/mpeg' }),
          });
        }
        const res = () => ({
            writeHead(code, h) {
              this.code = code;
              this.headers = h;
            },
            end(data) {
              this.bytes = data;
            },
          }),
          req = { method: 'GET' };
        assert.equal(await route().handle(req, res(), new URL('https://lae.test/studio')), false);
        for (const [config, user, code] of [
          [{}, { id: 1 }, 404],
          [env, null, 401],
          [env, { id: 3 }, 404],
        ])
          await assert.rejects(
            route({ env: config, user }).handle(
              req,
              res(),
              new URL('https://lae.test/studio/recording'),
            ),
            (e) => e.status === code,
          );
        const page = res();
        await route().handle(req, page, new URL('https://lae.test/studio/recording'));
        assert.equal(page.code, 200);
        assert(String(page.bytes).includes('Record your natural voice'));
        const media = res();
        await route().handle(
          req,
          media,
          new URL('https://lae.test/api/recording/jobs/' + job.id + '/instrumental'),
        );
        assert.equal(String(media.bytes), 'fixture-mp3');
        assert.equal(media.headers['Cache-Control'], 'private, no-store');
        await assert.rejects(
          route({ user: { id: 2 } }).handle(
            req,
            res(),
            new URL('https://lae.test/api/recording/jobs/' + job.id + '/instrumental'),
          ),
          (e) => e.status === 404,
        );
        await assert.rejects(
          route({ valid: false }).handle(
            { method: 'POST', input },
            res(),
            new URL('https://lae.test/api/recording/separate'),
          ),
          (e) => e.status === 403,
        );
      },
    );
  } finally {
    await pool.end();
    await control.query('DROP SCHEMA ' + schema + ' CASCADE');
    await control.end();
  }
});
