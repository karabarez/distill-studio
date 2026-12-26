import { expect, test } from '@playwright/test';

test.skip(!process.env.LIVE_E2E, 'Set LIVE_E2E=1 to run live network smoke tests');

test('narrates with real Edge-TTS', async ({ request }) => {
  const res = await request.post('/api/tts', {
    data: { text: 'Hello from the live smoke test.', provider: 'edge' },
    timeout: 50_000,
  });
  const json = await res.json();
  expect(res.status(), json.error).toBe(200);
  expect(json.audioDataUrl).toMatch(/^data:audio\/mpeg;base64,[A-Za-z0-9+/=]{1000,}$/);
  expect(json.durationMs).toBeGreaterThan(1000);
  expect(json.words.length).toBeGreaterThanOrEqual(6);
});

test('reports free AI status', async ({ request }) => {
  const res = await request.get('/api/ai/storyboard');
  expect(res.status()).toBe(200);
  const status = await res.json();
  expect(status).toMatchObject({
    freeAiAvailable: expect.any(Boolean),
    remaining: expect.any(Number),
    limit: expect.any(Number),
  });
  expect([null, 'Groq', 'OpenRouter']).toContain(status.providerLabel);
});

test('never sends server secrets to the browser', async ({ page, baseURL }) => {
  const bodies: Promise<{ url: string; text: string }>[] = [];
  page.on('response', (res) => {
    if (!res.url().startsWith(baseURL!)) return;
    bodies.push(
      res.text().then(
        (text) => ({ url: res.url(), text }),
        () => ({ url: res.url(), text: '' }) // Redirects and empty replies have no body
      )
    );
  });
  await page.goto('/', { waitUntil: 'networkidle' });
  const sources = [{ url: 'page HTML', text: await page.content() }, ...(await Promise.all(bodies))];
  expect(sources.length).toBeGreaterThan(3);

  const names = ['GROQ_API_KEY', 'OPENROUTER_API_KEY'];
  const forbidden = [
    ...names,
    // Real values, when this machine has them
    ...names.flatMap((name) => process.env[name] || []),
  ];
  const keyFormats = /\bgsk_[A-Za-z0-9]{20,}|\bsk-or-v1-[a-f0-9]{20,}/;
  // Reports only where a leak is, never the value itself.
  const leaks = sources
    .filter(({ text }) => forbidden.some((s) => text.includes(s)) || keyFormats.test(text))
    .map(({ url }) => url);
  expect(leaks).toEqual([]);
});
