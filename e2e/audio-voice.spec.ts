import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import {
  expect,
  makeWav,
  mockCloneApi,
  mockStoryboardApi,
  mockTtsApi,
  openStudio,
  spokenWords,
  test,
} from './fixtures/helpers';

const { beats } = CATEGORY_BLUEPRINTS.psychology.createStarterProject();

test.beforeEach(async ({ page }) => {
  await mockStoryboardApi(page);
  await openStudio(page);
});

test('voices one beat, then all the rest', async ({ page }) => {
  const requests = await mockTtsApi(page);
  const voiceBeat = page.getByTestId('voice-beat');
  const voiceAll = page.getByTestId('voice-all');
  await expect(voiceBeat).toHaveText('Generate Voice');
  await expect(voiceAll).toContainText(`(${beats.length})`);

  await voiceBeat.click();
  await expect(voiceBeat).toHaveText('Re-Gen Voice');
  await expect(page.getByTestId('word-pill')).toHaveText(spokenWords(beats[0].script).slice(0, 36));
  await expect(voiceAll).toContainText(`(${beats.length - 1})`);

  await voiceAll.click();
  await expect(voiceAll).toHaveText('Re-Gen All Voices');
  expect(requests.map((r) => r.text)).toEqual(beats.map((b) => b.script));

  await page.getByTestId('beat-pill').last().click();
  await expect(voiceBeat).toHaveText('Re-Gen Voice');
});

test('needs a new voice after the script changes', async ({ page }) => {
  await mockTtsApi(page);
  await page.getByTestId('voice-beat').click();
  await expect(page.getByTestId('voice-beat')).toHaveText('Re-Gen Voice');
  await page.getByTestId('beat-script').fill('A different line.');
  await expect(page.getByTestId('voice-beat')).toHaveText('Generate Voice');
});

test('clones a voice only with consent, then narrates with it', async ({ page }) => {
  const samplePath = 'out/voice-samples/e2e.wav';
  const cloneRequests = await mockCloneApi(page, 'Test Voice', samplePath);
  const ttsRequests = await mockTtsApi(page);

  await page.getByTestId('voice-beat').click();
  await expect(page.getByTestId('voice-beat')).toHaveText('Re-Gen Voice');
  await page.getByTestId('tab-ai-export').click();
  await expect(page.getByTestId('voice-mismatch')).toHaveCount(0);
  await page.getByTestId('clone-file').setInputFiles({
    name: 'voice.wav',
    mimeType: 'audio/wav',
    buffer: makeWav(2),
  });
  const preview = page.getByTestId('clone-preview');
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((el: HTMLAudioElement) => el.duration)).toBeCloseTo(2, 1);
  await expect(page.getByText('2.0s clip ready')).toBeVisible();

  await page.getByTestId('clone-name').fill('Test Voice');
  await expect(page.getByTestId('clone-local')).toBeDisabled();
  await expect(page.getByTestId('clone-elevenlabs')).toBeDisabled();
  expect(cloneRequests).toHaveLength(0);

  await page.getByTestId('clone-consent').check();
  await page.getByTestId('clone-local').click();
  await expect(page.getByTestId('cloned-voice')).toContainText('Cloned Voice: Test Voice');
  await expect(page.getByTestId('voice-mismatch')).toBeVisible();
  expect(cloneRequests).toHaveLength(1);

  await page.getByTestId('tab-beats').click();
  await page.getByTestId('voice-beat').click();
  await expect(page.getByTestId('status-message')).toContainText('Voice ready');
  expect(ttsRequests[1]).toMatchObject({ provider: 'clone-local', samplePath });

  await page.getByTestId('tab-ai-export').click();
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('cloned-voice')).toHaveCount(0);
});

test('switches every beat of a voiced video to a new voice', async ({ page }) => {
  // Records what the stage plays, because headless Chromium has no sound output to check.
  await page.evaluate(() => {
    const w = window as unknown as { playing: HTMLAudioElement[] };
    w.playing = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLAudioElement) {
      w.playing.push(this);
      return play.call(this);
    };
  });
  const played = () =>
    page.evaluate(() =>
      (window as unknown as { playing: HTMLAudioElement[] }).playing.map((a) => ({
        src: a.src,
        paused: a.paused,
      }))
    );
  const requests = await mockTtsApi(page, 30); // Beat 1 outlasts the test, so its old audio can't just end
  const mismatch = page.getByTestId('voice-mismatch');
  const voiceAll = page.getByTestId('voice-all');
  await voiceAll.click();
  await expect(voiceAll).toHaveText('Re-Gen All Voices');

  // Start playing the old voice and leave it running.
  await page.getByTestId('play-toggle').click();
  await expect.poll(async () => (await played()).length).toBe(1);

  await page.getByTestId('tab-ai-export').click();
  await expect(mismatch).toHaveCount(0);
  await page.getByTestId('edge-voice').selectOption('en-GB-SoniaNeural');
  await expect(mismatch).toContainText(`${beats.length} of ${beats.length} beats`);

  requests.length = 0;
  await page.getByTestId('apply-voice').click();
  await expect(page.getByTestId('status-message')).toContainText(
    `Updated ${beats.length}/${beats.length} voices`
  );
  await expect(mismatch).toHaveCount(0);
  expect(requests.map((r) => [r.text, r.voice])).toEqual(
    beats.map((b) => [b.script, 'en-GB-SoniaNeural'])
  );

  await expect.poll(async () => (await played()).length).toBeGreaterThan(1);
  const [old, ...rest] = await played();
  expect(old.paused).toBe(true);
  expect(rest.at(-1)!.src).not.toBe(old.src);
});

test('shows progress, and replaces mixed voices from the Beats tab', async ({ page }) => {
  const requests = await mockTtsApi(page);
  await page.getByTestId('voice-beat').click();
  await expect(page.getByTestId('voice-all')).toHaveText(`Generate All Voices (${beats.length - 1})`);

  await page.getByTestId('tab-ai-export').click();
  await page.getByTestId('edge-voice').selectOption('en-US-AndrewNeural');
  await page.getByTestId('tab-beats').click();
  await expect(page.getByTestId('voice-all')).toHaveText('Re-Gen All Voices');

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/tts', async (route) => {
    await held;
    await route.fallback();
  });
  requests.length = 0;
  await page.getByTestId('voice-all').click();
  await expect(page.getByTestId('voice-all')).toHaveText(`Updating voice 1/${beats.length}...`);
  release();
  await expect(page.getByTestId('voice-all')).toHaveText('Re-Gen All Voices');
  expect(requests.map((r) => r.voice)).toEqual(beats.map(() => 'en-US-AndrewNeural'));
});

test('previews a voice without changing the video', async ({ page }) => {
  const requests = await mockTtsApi(page);
  await page.getByTestId('tab-ai-export').click();
  await page.getByTestId('edge-voice').selectOption('en-GB-RyanNeural');
  const preview = page.getByTestId('voice-preview');
  await preview.click();
  await expect(preview).toHaveText('Stop');
  expect(requests).toHaveLength(1);
  expect(requests[0].voice).toBe('en-GB-RyanNeural');
  await expect(preview).toHaveText('Preview'); // Ends by itself

  await page.getByTestId('tab-beats').click();
  await expect(page.getByTestId('voice-beat')).toHaveText('Generate Voice');
});

test('voices the other beats when one fails, then retries only that one', async ({ page, problems }) => {
  problems.allow(/status of 502/);
  const requests = await mockTtsApi(page);
  let failing = true;
  await page.route('**/api/tts', async (route) => {
    if (!failing || route.request().postDataJSON().text !== beats[1].script) return route.fallback();
    await route.fulfill({ status: 502, json: { error: 'The voice is overloaded.' } });
  });

  const retry = page.getByTestId('retry-failed');
  await page.getByTestId('voice-all').click();
  await expect(page.getByTestId('status-message')).toHaveText(
    `Generated ${beats.length - 1}/${beats.length} voices · 1 failed`
  );
  await expect(retry).toHaveText('Retry Failed (1)');
  await expect(page.getByTestId('voice-failure')).toHaveText('The voice is overloaded.');
  expect(requests.map((r) => r.text)).toEqual(beats.filter((_, i) => i !== 1).map((b) => b.script));

  failing = false;
  requests.length = 0;
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByTestId('voice-failure')).toHaveCount(0);
  await expect(page.getByTestId('voice-all')).toHaveText('Re-Gen All Voices');
  expect(requests.map((r) => r.text)).toEqual([beats[1].script]);
});
