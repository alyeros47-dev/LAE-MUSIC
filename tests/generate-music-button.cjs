'use strict';
// Only local inspection fixtures. No provider access, account or credit mutations.
const assert = require('node:assert/strict');
const { createServer } = require('../scripts/creator-inspection-server.cjs');
const { launchBrowser } = require('./browser-engine.cjs');

(async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await launchBrowser();
  try {
    for (const width of [393, 1440]) {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        hasTouch: width < 500,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      let count = 0,
        reads = 0,
        submits = 0,
        state = 'pending',
        configured = true,
        offline = false, statusReads=0;
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.route('**/*', async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const json = (data) => route.fulfill({ json: data });
        if (url.pathname === '/api/artist/studio-allowance') {
          reads++;
          if (offline) return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
          return json({
            active: true,
            remaining_generations: count,
            prepaid: { available: 25 * count },
          });
        }
        if (url.pathname === '/api/platform/capabilities') {
          const data = await (await route.fetch()).json();
          return json({ ...data, music_provider_configured: configured });
        }
        if (url.pathname === '/api/artist/studio-history')
          return json({
            generations: [
              { generation_reference: 'fixture-1', status: 'pending', funding_source: 'recorded' },
            ],
          });
        if (url.pathname === '/api/music/sonic/status') {
          if(++statusReads===1)return route.fulfill({status:503,json:{error:'Temporary outage'}});
          return json({ status: state, task_id: url.searchParams.get('id') });
        }
        if (url.pathname === '/api/music/sonic/create') {
          submits++;
          count = 0;
          state = 'pending';
          return json({ task_id: 'fixture-2', status: 'pending', inspection_simulation: true });
        }
        if (url.pathname === '/api/voice/profile') return json({ hasVoice: true, status: 'ready' });
        return route.continue();
      });
      await page.goto(origin + '/studio?tab=music');
      const form = page.locator('#studio-form'),
        submit = form.locator('button[type=submit]'),
        rights = form.locator('[name=rights]');
      const buttonState = async (label) =>
        console.log(
          width,
          label,
          await page.locator('#studio-music-balance').textContent(),
          (await submit.isDisabled()) ? 'disabled' : 'enabled',
          reads,
          'reads',
          submits,
          'posts',
        );
      await page.getByText(/Checking again automatically/).waitFor();
      await page.getByText('Queued with the music provider.').waitFor({timeout:15000});
      assert.equal(submits,0);
      await form.locator('[name=title]').fill('One More Chance');
      await form.locator('[name=lyrics]').fill('Thank you for one more chance, I sing a song of hope.');
      await form.locator('[name=style]').fill('Gospel praise with warm keys');
      await page.selectOption('#studio-voice-choice', 'persona');
      await page.selectOption('#studio-persona', 'saved');
      await rights.check();
      await buttonState('Queued');
      assert(await submit.isDisabled());
      await page.waitForLoadState('networkidle');
      const retry = page.getByRole('button', { name: 'Check music balance' });
      const hint = page.locator('#music-generation-availability');
      assert.match(await hint.innerText(), /25 available/);
      if (width === 393 && process.env.LAE_BUTTON_PREVIEW) {
        await submit.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: process.env.LAE_BUTTON_PREVIEW });
      }
      count = 1;
      state = 'failed';
      await page.click('#generation-refresh');
      await page.getByText(/Generation failed/).waitFor();
      await page.waitForLoadState('networkidle');
      assert.equal(await page.locator('#studio-history article small').first().textContent(),'failed');
      await buttonState('Returned last credit');
      assert(
        await submit.isEnabled(),
        'A released generation must reactivate Generate without losing the draft',
      );
      assert.equal(await form.locator('[name=title]').inputValue(), 'One More Chance');
      assert(await rights.isChecked());
      assert.equal(await page.inputValue('#studio-persona'), 'saved');
      assert.equal(submits, 0);
      // Consent is still required. An enabled button must not create a song by itself.
      await rights.uncheck();
      await submit.click();
      assert.equal(submits, 0);
      await rights.check();
      await submit.click();
      await page.waitForFunction(() =>
        document.querySelector('#studio-music-balance').innerText.startsWith('0 credits'),
      );
      assert.equal(submits, 1);
      assert(await submit.isDisabled());
      state = 'succeeded';
      await page.click('#generation-refresh');
      await page.getByText('Your music is ready.').waitFor();
      await page.waitForLoadState('networkidle');
      assert(await submit.isDisabled());
      offline = true;
      await retry.click();
      await page.getByText(/Could not verify your music balance/).waitFor();
      assert(await submit.isDisabled());
      count = 1;
      offline = false;
      if (width === 393) {
        await rights.uncheck();
        await rights.check();
      } else await retry.click();
      await page.waitForSelector('#studio-form button[type=submit]:enabled');
      assert.equal(submits, 1, 'Refreshing the balance must never POST another song');
      configured = false;
      await page.reload();
      await page.getByText('Music generation is temporarily unavailable.').waitFor();
      assert(await submit.isDisabled());
      assert(await retry.isHidden());
      assert.deepEqual(errors, []);
      await context.close();
      console.log('Consent, reservation, completed, retry and provider-off checks passed', width);
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
