import { expect, Locator, Page, test as base } from '@playwright/test';
import { encodePcmWav } from '@/engine/audioExtract';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { parseAndNormalizeStoryboard } from '@/engine/storyboard';
import { DistillProject } from '@/engine/types';
import mockStoryboard from './mockStoryboard.json';

export { expect, mockStoryboard };

const STATUS_PATH = '/api/ai/storyboard';

/** A valid mono PCM WAV with a quiet tone, built in memory. */
export function makeWav(seconds = 2, hz = 220): Buffer {
  const sampleRate = 8000;
  const samples = Float32Array.from(
    { length: seconds * sampleRate },
    (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / sampleRate)
  );
  return Buffer.from(encodePcmWav(samples, sampleRate));
}

/** The project the API would return for the mock storyboard, with the server's default brand. */
export function makeMockProject(): DistillProject {
  return parseAndNormalizeStoryboard(JSON.stringify(mockStoryboard), {
    length: 'explainer',
    category: 'history',
    stylePack: 'documentary-slate',
    brand: CATEGORY_BLUEPRINTS.history.createStarterProject().brand,
  });
}

interface Problems {
  /** Accepts an error the test causes on purpose, such as Chrome logging a mocked 429. */
  allow: (pattern: RegExp) => void;
}

/**
 * Every test fails on uncaught page errors, console errors, or any request that is not mocked:
 * other sites are never contacted, and neither is this app's own API.
 */
export const test = base.extend<{ problems: Problems }>({
  problems: [
    async ({ page, baseURL }, use) => {
      const found: string[] = [];
      const allowed: RegExp[] = [];
      page.on('pageerror', (err) => found.push(`pageerror: ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') found.push(`console.error: ${msg.text()}`);
      });

      const appHost = new URL(baseURL!).host;
      await page.route(
        (url) => /^https?:$/.test(url.protocol) && url.host !== appHost,
        async (route) => {
          const { hostname } = new URL(route.request().url());
          if (!/^fonts\.(googleapis|gstatic)\.com$/.test(hostname)) {
            found.push(`unexpected external request: ${route.request().url()}`);
          }
          await route.fulfill({ status: 200, contentType: 'text/css', body: '' });
        }
      );
      await page.route('**/api/**', async (route) => {
        found.push(`unmocked API call: ${route.request().method()} ${route.request().url()}`);
        await route.fulfill({ status: 501, json: { error: 'Not mocked in this test.' } });
      });

      await use({ allow: (pattern) => allowed.push(pattern) });
      expect(found.filter((text) => !allowed.some((pattern) => pattern.test(text)))).toEqual([]);
    },
    { auto: true },
  ],
});

/** Mocks quota checks and free generation. Returns the bodies of the generation requests. */
export async function mockStoryboardApi(
  page: Page,
  { quotaExceeded = false }: { quotaExceeded?: boolean } = {}
) {
  const requests: Record<string, unknown>[] = [];
  const limit = 3;
  let remaining = limit;
  await page.route(`**${STATUS_PATH}`, async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: { freeAiAvailable: true, providerLabel: 'Groq', remaining, limit },
      });
      return;
    }
    requests.push(route.request().postDataJSON());
    if (quotaExceeded) {
      remaining = 0;
      await route.fulfill({
        status: 429,
        json: { error: 'Used up.', code: 'FREE_QUOTA_EXCEEDED', remaining, limit },
      });
      return;
    }
    remaining--;
    await route.fulfill({ json: { project: makeMockProject(), remaining, limit } });
  });
  return requests;
}

/** The words the mocked voice service reports for a script: no punctuation, evenly spaced. */
export const spokenWords = (script: string) =>
  script.split(/\s+/).map((word) => word.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);

/** Mocks narration with a short WAV, different every time. Returns the request bodies. */
export async function mockTtsApi(page: Page, seconds = 2) {
  const requests: Record<string, unknown>[] = [];
  let hz = 200;
  await page.route('**/api/tts', async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const wav = makeWav(seconds, hz++);
    const spoken = spokenWords(body.text);
    const step = (seconds * 950) / spoken.length;
    await route.fulfill({
      json: {
        audioDataUrl: `data:audio/wav;base64,${wav.toString('base64')}`,
        durationMs: seconds * 1000,
        words: spoken.map((word, i) => ({
          word,
          startMs: Math.round(i * step),
          endMs: Math.round((i + 0.9) * step),
        })),
      },
    });
  });
  return requests;
}

/** Mocks local voice cloning. Returns the raw multipart bodies. */
export async function mockCloneApi(page: Page, voiceName: string, samplePath: string) {
  const requests: string[] = [];
  await page.route('**/api/tts/clone', async (route) => {
    requests.push(route.request().postDataBuffer()?.toString('latin1') ?? '');
    await route.fulfill({
      json: { provider: 'clone-local', sampleId: 'e2e', samplePath, voiceName },
    });
  });
  return requests;
}

/** Opens the studio and waits until React has taken over the page. */
export async function openStudio(page: Page) {
  // The studio checks the free quota as soon as it is interactive.
  const interactive = page.waitForResponse((res) => new URL(res.url()).pathname === STATUS_PATH);
  await page.goto('/');
  await interactive;
  await expect(stage(page)).toBeVisible();
}

export const stage = (page: Page) => page.locator('#distill-stage-root');

/** The stage's layout size, before the preview scales it down. */
export const stageSize = (page: Page) =>
  stage(page).evaluate((el: HTMLElement) => [el.offsetWidth, el.offsetHeight]);

export const frameNumber = async (scrubber: Locator) => Number(await scrubber.inputValue());

export const retentionScore = async (page: Page) =>
  parseInt(await page.getByTestId('retention-score').innerText(), 10);
