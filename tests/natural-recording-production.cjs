// End-to-end acceptance using recorded audio through Chromium's file-backed input.
// All Studio code, DSP, model inference, downloads and browser audio paths are real.
const assert = require('node:assert/strict'),
  path = require('node:path'),
  fs = require('node:fs');
const { chromium } = require('playwright');
const dir = process.env.LAE_AUDIO_EVIDENCE;
if (!dir || !path.isAbsolute(dir))
  throw Error('Specify an absolute directory with example.mp3 and live-take.wav.');
const url = 'http://127.0.0.1:3000/studio/recording';
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.LAE_CHROMIUM_PATH,
    args: [
      '--no-sandbox',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--use-file-for-fake-audio-capture=' + path.join(dir, 'live-take.wav'),
    ],
  });
  try {
    for (const width of [393, 1440]) {
      const mobile = width < 500,
        ctx = await browser.newContext({
          viewport: { width, height: mobile ? 850 : 960 },
          hasTouch: mobile,
          isMobile: mobile,
          acceptDownloads: true,
        });
      const p = await ctx.newPage(),
        errors = [];
      p.on('pageerror', (e) => {
        console.error(e);
        errors.push(e.message);
      });
      p.on('response', (r) => {
        if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
      });
      await p.route('**/*', (r) =>
        new URL(r.request().url()).origin === new URL(url).origin ? r.continue() : r.abort(),
      );
      p.setDefaultTimeout(23000);
      const click = (id) => p.locator('#' + id).click(),
        snap = (label) =>
          p.screenshot({ path: path.join(dir, label + '-' + width + '.png'), fullPage: true });
      const save = async (id, file) => {
        const [d] = await Promise.all([p.waitForEvent('download'), click(id)]);
        const name = path.join(dir, file + '-' + width + '.wav');
        await d.saveAs(name);
        const data = fs.readFileSync(name);
        assert.equal(data.toString('ascii', 0, 4), 'RIFF');
        assert.equal(data.readUInt32LE(40), data.length - 44);
        let peak = 0,
          power = 0;
        for (let i = 44; i < data.length; i += 2) {
          const a = data.readInt16LE(i) / 32768;
          peak = Math.max(peak, Math.abs(a));
          power += a * a;
        }
        const seconds = (data.length - 44) / data.readUInt32LE(28);
        console.log(
          file,
          width,
          seconds.toFixed(2),
          'seconds, peak',
          peak.toFixed(4),
          'RMS',
          Math.sqrt((2 * power) / (data.length - 44)).toFixed(4),
        );
        assert(peak > 0.0001 && seconds > 1);
        return data;
      };
      await p.goto(url);
      await p.waitForLoadState('networkidle');
      await snap('start');
      assert.equal((await p.request.get(new URL('/api/recording/session', url).href)).status(), 200);
      const chooser = p.waitForEvent('filechooser');
      await click('pick-song');
      await (await chooser).setFiles(path.join(dir, 'example.mp3'));
      if (mobile) await click('full');
      await p.check('#rights');
      await click('separate');
      await p
        .locator('#stem-vocals-Play')
        .waitFor({ timeout: 90000 })
        .catch(async (e) => {
          console.log(await p.innerText('#separation-status'));
          throw e;
        });
      assert.equal(await p.locator('.stem').count(), mobile ? 6 : 2);
      await click('stem-vocals-Play');
      await p.locator('#stem-vocals-Play.playing').waitFor();
      await click('stop');
      for (const stem of mobile
        ? ['vocals', 'instrumental', 'bass', 'drums', 'other', 'piano']
        : ['vocals', 'instrumental'])
        await save('stem-' + stem + '-Save', stem);
      await p.check('#voice-consent');
      await click('record');
      await p.waitForFunction(() =>
        document.querySelector('#recording-status').textContent.includes('Recording…'),
      );
      await p.waitForTimeout(6500);
      await click('stop');
      await p.locator('#original:enabled').waitFor();
      await click('original');
      await p.waitForTimeout(500);
      await click('enhanced');
      await p.locator('#enhanced.playing').waitFor();
      await click('stop');
      const raw = await save('save-voice', 'original');
      for (const preset of ['natural', 'advanced', 'studio']) {
        await click(preset);
        if (preset === 'advanced') await p.locator('#pitch').fill('58');
        const processed = await save('save-enhanced', preset);
        assert.equal(raw.length, processed.length);
        assert(!raw.equals(processed));
      }
      await p.locator('#offset').fill('-75');
      await click('preview');
      await p.locator('#preview.playing').waitFor();
      await p.waitForTimeout(500);
      await click('stop');
      await snap('ready');
      const mixed = await save('save-mix', 'mix');
      assert.equal(mixed.readUInt16LE(22), 2);
      assert(
        Math.abs(
          mixed.readUInt32LE(40) / mixed.readUInt32LE(28) -
            ((await fs.promises.stat(path.join(dir, 'instrumental-' + width + '.wav'))).size - 44) /
              176400,
        ) < 0.001,
      );
      assert(raw.equals(await save('save-voice', 'after')), 'Original take stays unmodified');
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(errors, []);
      p.on('dialog', (d) => d.accept());
      await click('change');
      await click('demo');
      await p.locator('#listen:enabled').waitFor();
      await click('listen');
      await click('stop');
      await ctx.close();
      console.log('PASS', width);
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
