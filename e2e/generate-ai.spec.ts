import { expect, mockStoryboard, mockStoryboardApi, openStudio, test } from './fixtures/helpers';
import type { Page } from '@playwright/test';
import { LANGUAGES } from '@/engine/languages';

const TOPIC = 'Why one canal controls world trade';
const PILLS = mockStoryboard.beats.map((b, i) => `${i + 1}. ${b.chapter.slice(0, 16)}`);

async function setBrand(page: Page, name: string) {
  await page.getByTestId('tab-ai-export').click();
  await page.getByTestId('brand-name-left').fill(name);
}

async function expectMockProject(page: Page, brand: string) {
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByTestId('project-title')).toHaveValue(mockStoryboard.title);
  await expect(page.getByTestId('beat-pill')).toHaveText(PILLS);
  await expect(page.locator('#distill-stage-root')).toContainText(brand);
}

test('generates with Instant AI and keeps the brand kit', async ({ page }) => {
  const requests = await mockStoryboardApi(page);
  await openStudio(page);
  await setBrand(page, 'Harborlight');

  await page.getByTestId('open-generate').click();
  await expect(page.getByTestId('free-quota')).toContainText('3/3');
  await expect(page.getByTestId('generate-submit')).toBeDisabled();
  await page.locator('#generate-topic').fill(TOPIC);
  await page.getByTestId('length-explainer').click();
  await page.getByTestId('with-voices').uncheck();
  await page.getByTestId('generate-submit').click();

  await expectMockProject(page, 'Harborlight');
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({ topic: TOPIC, length: 'explainer', provider: 'free' });

  await page.getByTestId('open-generate').click();
  await expect(page.getByTestId('free-quota')).toContainText('2/3');
});

test('falls back to ChatGPT / Claude when the free quota runs out', async ({
  page,
  context,
  problems,
}) => {
  problems.allow(/status of 429/);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const requests = await mockStoryboardApi(page, { quotaExceeded: true });
  await openStudio(page);
  await setBrand(page, 'Harborlight');

  await page.getByTestId('open-generate').click();
  await page.locator('#generate-topic').fill(TOPIC);
  await page.getByTestId('with-voices').uncheck();
  await page.getByTestId('generate-submit').click();
  await expect(page.getByTestId('free-notice')).toBeVisible();
  await expect(page.getByTestId('generate-submit')).toBeDisabled();
  expect(requests).toHaveLength(1);

  await page.getByTestId('switch-to-chat').click();
  await page.getByTestId('copy-prompt').click();
  await expect(page.getByTestId('copy-prompt')).toContainText('Copied');
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain('exactly 6 beats');
  expect(prompt).toContain(TOPIC);

  const reply = page.locator('#generate-reply');
  const json = JSON.stringify(mockStoryboard, null, 2);
  await reply.fill(json.slice(0, 400));
  await page.getByTestId('generate-submit').click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('cut off');

  await reply.fill(`Here is your storyboard:\n\`\`\`json\n${json}\n\`\`\``);
  await page.getByTestId('generate-submit').click();
  await expectMockProject(page, 'Harborlight');
  expect(requests).toHaveLength(1);
});

test('gives a pasted reply the shape of the chosen length', async ({ page }) => {
  await mockStoryboardApi(page);
  const reply = JSON.stringify({ ...mockStoryboard, beats: mockStoryboard.beats.slice(0, 2) });
  await openStudio(page);
  for (const [length, size] of [
    ['explainer', '1920×1080'],
    ['short', '1080×1920'],
  ]) {
    await page.getByTestId('open-generate').click();
    await page.getByTestId(`length-${length}`).click();
    await page.getByTestId('generate-mode-chat').click();
    await page.locator('#generate-reply').fill(reply);
    await page.getByTestId('with-voices').uncheck();
    await page.getByTestId('generate-submit').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('beat-pill')).toHaveCount(2);
    await expect(page.getByText(size)).toBeVisible();
  }
});

test('switches the language of the prompt, examples, and voice', async ({ page }) => {
  const requests = await mockStoryboardApi(page);
  await openStudio(page);
  const voice = page.getByTestId('edge-voice');
  const examples = page.getByTestId('example-topic');

  await page.getByTestId('open-generate').click();
  for (const { id, exampleTopics } of Object.values(LANGUAGES)) {
    await page.getByTestId(`language-${id}`).click();
    await expect(page.getByTestId(`language-${id}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(examples).toHaveText(exampleTopics);
  }

  await page.getByTestId('language-es').click();
  await examples.last().click();
  await expect(page.locator('#generate-topic')).toHaveValue(LANGUAGES.es.exampleTopics[2]);
  await page.getByTestId('with-voices').uncheck();
  await page.getByTestId('generate-submit').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(requests[0]).toMatchObject({ language: 'es', category: 'psychology' });

  await page.getByTestId('tab-ai-export').click();
  await expect(voice).toHaveValue(LANGUAGES.es.defaultVoice);
  await expect(voice.locator('optgroup')).toHaveCount(Object.keys(LANGUAGES).length);

  // Clicking the language that is already on keeps the voice the user chose.
  await voice.selectOption('es-ES-ElviraNeural');
  await page.getByTestId('open-generate').click();
  await page.getByTestId('language-es').click();
  await page.keyboard.press('Escape');
  await expect(voice).toHaveValue('es-ES-ElviraNeural');

  await page.getByTestId('voice-engine').selectOption('kokoro');
  await page.getByTestId('open-generate').click();
  await page.getByTestId('with-voices').check();
  await expect(page.getByTestId('voice-language-warning')).toContainText('English only');
});
