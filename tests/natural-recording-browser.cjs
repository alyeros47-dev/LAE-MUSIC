'use strict';
// Real browser AudioContext + AudioWorklet. Only MusicAPI transport and the
// microphone are fixtures; this does NOT certify a physical phone microphone.
const assert = require('node:assert/strict'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path');
const { launchBrowser } = require('./browser-engine.cjs'),
  { create } = require('../lib/natural-recording'),
  audio = require('../web/natural-recording-audio');
const { AxeBuilder } = require('@axe-core/playwright');
const id = '00000000-0000-4000-8000-000000000001',
  job = { id, status: 'pending', source_task_id: 'owned-task-123', clip_id: 'owned-clip-123' };
const samples = Float32Array.from(
    { length: 48000 * 4 },
    (_, i) => 0.15 * Math.sin((i / 48000) * 440 * Math.PI * 2),
  ),
  buffer = {
    sampleRate: 48000,
    length: samples.length,
    numberOfChannels: 1,
    getChannelData: () => samples,
  };
const media = Buffer.from(audio.wav(buffer, buffer, { musicGain: 1, voiceGain: 0, offsetMs: 0 }, 1));
(async () => {
  const module = create({
    me: async () => ({ id: 1 }),
    env: { LAE_NATURAL_RECORDING_ENABLED: '1', LAE_RECORDING_TEST_ARTIST_IDS: '1' },
    json() {},
    body() {},
    validOrigin: () => true,
  });
  const server = http.createServer(async (req, res) => {
    try {
      if (await module.handle(req, res, new URL(req.url, 'http://local.test'))) return;
      res.writeHead(404);
      res.end();
    } catch (error) {
      res.writeHead(error.status || 500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await launchBrowser();
  } catch (error) {
    await new Promise((r) => server.close(r));
    throw error;
  }
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({
          viewport: { width, height: 1000 },
          reducedMotion: 'reduce',
          acceptDownloads: true,
        }),
        page = await context.newPage(),
        errors = [];
      let separates = 0,
        polls = 0,
        ready = false,
        paid = true;
      page.on('pageerror', (error) => errors.push(error.message));
      await page.addInitScript(() => {
        const timer = window.setTimeout.bind(window);
        window.setTimeout = (fn, ms, ...args) => timer(fn, ms === 20000 ? 100 : ms, ...args);
        const Audio = window.AudioContext;
        navigator.mediaDevices.getUserMedia = async (constraints) => {
          window.__recordingConstraints = constraints;
          if (window.__denyMic) throw new DOMException('Denied fixture microphone', 'NotAllowedError');
          const ctx = new Audio(),
            osc = ctx.createOscillator(),
            gain = ctx.createGain(),
            destination = ctx.createMediaStreamDestination();
          osc.frequency.value = 220;
          gain.gain.value = 0.2;
          osc.connect(gain).connect(destination);
          osc.start();
          await ctx.resume();
          const track = destination.stream.getAudioTracks()[0],
            stop = track.stop.bind(track);
          track.stop = () => {
            window.__microphoneStopped = true;
            stop();
            ctx.close();
          };
          return destination.stream;
        };
      });
      await page.route('**/api/recording/**', async (route) => {
        const p = new URL(route.request().url()).pathname,
          send = (data) =>
            route.fulfill({ contentType: 'application/json', body: JSON.stringify(data) });
        if (p.endsWith('/session'))
          return send({
            paid_separation_enabled: paid,
            sources: [{ task_id: job.source_task_id, created_at: '2026-11-30T12:00:00Z' }],
            jobs: ready
              ? [
                  {
                    ...job,
                    status: 'succeeded',
                    instrumental: '/api/recording/jobs/' + id + '/instrumental',
                  },
                ]
              : [],
          });
        if (p.endsWith('/songs'))
          return send({ songs: [{ clip_id: job.clip_id, title: 'Owned gospel song' }] });
        if (p.endsWith('/separate')) {
          separates++;
          assert.equal(route.request().postDataJSON().rightsConfirmed, true);
          return send(job);
        }
        if (p.endsWith('/instrumental')) return route.fulfill({ contentType: 'audio/wav', body: media });
        if (p.endsWith('/' + id)) {
          polls++;
          ready = true;
          return send({
            ...job,
            status: 'succeeded',
            instrumental: '/api/recording/jobs/' + id + '/instrumental',
          });
        }
        throw Error('Unexpected recording endpoint: ' + p);
      });
      async function choose() {
        await page.locator('#generation').selectOption(job.source_task_id);
        await page.locator('#song').selectOption(job.clip_id);
      }
      await page.goto(origin + '/studio/recording');
      await choose();
      assert(await page.locator('#separate').isDisabled());
      await page.locator('#rights').check();
      await page.locator('#separate').click();
      await page.getByText('Instrumental added to your timeline.', { exact: true }).waitFor();
      assert.equal(separates, 1);
      assert.equal(polls, 1);
      assert(await page.locator('#record').isDisabled());
      await page.locator('#voice-consent').check();
      await page.evaluate(() => {
        window.__denyMic = true;
      });
      await page.locator('#record').click();
      await page
        .getByText('Microphone access was denied. Allow it in your browser and try again.', {
          exact: true,
        })
        .waitFor();
      assert(!(await page.locator('#record').isDisabled()));
      await page.evaluate(() => {
        window.__denyMic = false;
      });
      await page.locator('#record').click();
      await page
        .getByText('Recording… Use headphones and keep this page open.', { exact: true })
        .waitFor();
      await page.waitForTimeout(1500);
      await page.locator('#stop').click();
      await page.getByText('Recording ready. Listen below or record again.', { exact: true }).waitFor();
      assert(await page.evaluate(() => window.__microphoneStopped));
      assert.deepEqual(await page.evaluate(() => window.__recordingConstraints.audio), {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      });
      await page.locator('#preview').click();
      await page.getByText('Playing your natural recording.', { exact: true }).waitFor();
      await page.locator('#stop').click();
      const downloaded = page.waitForEvent('download');
      await page.locator('#save-voice').click();
      const file = await downloaded,
        bytes = fs.readFileSync(await file.path());
      assert.equal(file.suggestedFilename(), 'LAE-MUSIC-my-natural-voice.wav');
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
      const rate = bytes.readUInt32LE(24),
        seconds = bytes.readUInt32LE(40) / bytes.readUInt32LE(28);
      assert(rate >= 44100);
      assert(seconds > 1 && seconds < 2.5, 'Real AudioWorklet capture duration: ' + seconds);
      let peak = 0;
      for (let i = 44; i < bytes.length; i += 2) peak = Math.max(peak, Math.abs(bytes.readInt16LE(i)));
      assert(peak > 1000, 'Real captured fixture microphone tone must be present');
      await page.locator('#offset').fill('-100');
      assert.equal(await page.locator('#offset-label').innerText(), '-100 ms');
      const mixedDownload = page.waitForEvent('download');
      await page.locator('#save-mix').click();
      const mixed = fs.readFileSync(await (await mixedDownload).path());
      assert(Math.abs(mixed.readUInt32LE(40) / mixed.readUInt32LE(28) - 4) < 0.001);
      const scan = await new AxeBuilder({ page }).analyze();
      assert.deepEqual(
        scan.violations.map((v) => v.id),
        [],
      );
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert(
        !(await page.locator('#time').innerText()).includes('-'),
        'Stopping before scheduled playback must never show negative time',
      );
      fs.mkdirSync(path.join(__dirname, '../artifacts'), { recursive: true });
      await page.screenshot({
        path: path.join(__dirname, '../artifacts/natural-recording-' + width + '.png'),
        fullPage: true,
      });
      page.on('dialog', (dialog) => dialog.accept());
      await page.reload();
      await choose();
      await page.getByText('Instrumental added to your timeline.', { exact: true }).waitFor();
      assert.equal(separates, 1, 'Reload must reuse the original separation');
      assert(
        await page.locator('#preview').isDisabled(),
        'Unsaved microphone data is not uploaded or retained by the server',
      );
      assert.deepEqual(errors, []);
      ready = false;
      paid = false;
      await page.reload();
      await choose();
      await page.locator('#rights').check();
      assert(await page.locator('#separate').isDisabled());
      assert.match(await page.locator('#separation-status').innerText(), /awaiting authorization/);
      assert.equal(separates, 1);
      console.log(
        'Natural recording browser passed at ' +
          width +
          ': automatic import, actual AudioWorklet capture, consent, denied-mic recovery, preview, WAV export, request reuse, default-off credits, accessibility.',
      );
      await context.close();
    }
  } finally {
    await browser.close();
    await new Promise((r) => server.close(r));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
