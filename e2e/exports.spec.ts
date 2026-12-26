import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { computeTimeline, formatDuration } from '@/engine/motion';
import { expect, mockStoryboardApi, openStudio, stageSize, test } from './fixtures/helpers';

const starter = CATEGORY_BLUEPRINTS.psychology.createStarterProject();

async function download(page: Page, testId: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testId).click()]);
  const path = await file.path();
  return { name: file.suggestedFilename(), path, content: await readFile(path) };
}

test.beforeEach(async ({ page }) => {
  await mockStoryboardApi(page);
  await openStudio(page);
});

test('previews a vertical short with a safe-zone overlay', async ({ page }) => {
  await page.getByTestId('tab-shorts').click();
  await page.getByTestId('preview-short').first().click();
  await expect.poll(() => stageSize(page)).toEqual([1080, 1920]);

  const overlay = page.getByTestId('safe-zone-overlay');
  await expect(overlay).toBeVisible();
  await page.getByTestId('toggle-safe-zone').click();
  await expect(overlay).toHaveCount(0);
  await page.getByTestId('toggle-safe-zone').click();
  await expect(overlay).toBeVisible();
});

test('downloads the thumbnail as a 1280x720 PNG', async ({ page }) => {
  await page.getByTestId('tab-thumbnail').click();
  const { name, content } = await download(page, 'download-thumbnail');
  expect(name).toBe(`${starter.id}-thumbnail.png`);
  expect(content.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  expect([content.readUInt32BE(16), content.readUInt32BE(20)]).toEqual([1280, 720]);
  expect(content.length).toBeGreaterThan(5000);
});

test('fits headlines beside the artwork and shows the real duration', async ({ page }) => {
  await page.getByTestId('tab-thumbnail').click();
  const { totalMs } = computeTimeline(starter.beats, starter.fps);
  await expect(page.getByTestId('feed-duration')).toHaveText(formatDuration(totalMs));

  const master = page.locator('svg[viewBox="0 0 1280 720"]').first();
  for (const [variant, limit] of [['Bold Left', 660], ['Split Evidence', 650]] as const) {
    await page.getByRole('button', { name: variant }).click();
    for (const headline of ['WWWWWWWWWW', 'INTERNATIONALIZATION', 'GO']) {
      await page.getByLabel(/Top Line/).fill(headline);
      await page.getByLabel(/Accent Word/).fill(headline);
      await page.getByLabel(/Bottom Line/).fill(`${headline} EXPLAINED`);
      const rights = await master.locator('> text').evaluateAll((els) =>
        (els as SVGTextElement[]).map((el) => el.getBBox().x + el.getBBox().width)
      );
      expect(rights).toHaveLength(3);
      expect(Math.max(...rights), `${variant}: ${headline}`).toBeLessThanOrEqual(limit);
    }
  }
});

test('downloads chapters and subtitles', async ({ page }) => {
  await page.getByTestId('tab-ai-export').click();
  const chapters = (await download(page, 'download-chapters')).content.toString();
  expect(chapters).toMatch(/^00:00 /);
  expect(chapters.split('\n')).toHaveLength(starter.beats.length);

  const srt = (await download(page, 'download-srt')).content.toString();
  expect(srt).toMatch(/^1\n00:00:00,\d{3} --> 00:00:\d{2},\d{3}\n/);
});

test('restores a project from its exported JSON', async ({ page }) => {
  await page.getByTestId('project-title').fill('My saved project');
  await page.getByTestId('tab-ai-export').click();
  const exported = await download(page, 'download-json');
  expect(JSON.parse(exported.content.toString())).toMatchObject({
    title: 'My saved project',
    beats: starter.beats.map((b) => ({ id: b.id, script: b.script })),
  });

  await page.getByTestId('tab-beats').click();
  await page.getByTestId('start-blank').click();
  await expect(page.getByTestId('beat-pill')).toHaveCount(1);

  await page.getByTestId('tab-ai-export').click();
  await page.getByTestId('import-json').setInputFiles(exported.path);
  await expect(page.getByTestId('project-title')).toHaveValue('My saved project');
  await page.getByTestId('tab-beats').click();
  await expect(page.getByTestId('beat-pill')).toHaveCount(starter.beats.length);
  await expect(page.getByTestId('beat-script')).toHaveValue(starter.beats[0].script);
});

test('offers MP4 export only where it works', async ({ page }) => {
  await page.getByTestId('tab-ai-export').click();
  // Set HOSTED_E2E=1 when BASE_URL is a hosted build.
  const hosted = Boolean(process.env.HOSTED_E2E);
  await expect(page.getByTestId('render-mp4')).toHaveCount(hosted ? 0 : 1);
  await expect(page.getByTestId('hosted-export-note')).toHaveCount(hosted ? 1 : 0);
  await expect(page.getByTestId('download-json')).toBeVisible();
  await expect(page.getByTestId('voice-engine').locator('option[value=openai]')).toHaveCount(0);
});

test('draws an imported SVG without running code hidden in it', async ({ page }) => {
  const attack = 'window.__hacked = 1';
  const svgCode = `<svg viewBox="0 0 9 9" onload="${attack}"><rect data-testid="shape" width="9" height="9"/>
    <script>${attack}</script><image href="x:" onerror="${attack}"/><img src=x onerror="${attack}">
    <foreignObject><img src=x onerror="${attack}"></foreignObject>
    <title><img src=x onerror="${attack}"></title><desc><style><img src=x onerror="${attack}"></style></desc>
    <path d='"><img src=x onerror="${attack}">'/><g/onload="${attack}"></g></svg><img src=x onerror="${attack}">`;
  const project = structuredClone(starter);
  Object.assign(project.beats[0], { primitive: 'CustomSVG', props: { svgCode } });
  await page.getByTestId('tab-ai-export').click();
  await page.getByTestId('import-json').setInputFiles({
    name: 'project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(page.getByTestId('shape')).toBeVisible();
  const drawing = page.locator('svg:has([data-testid=shape])');
  expect(await drawing.locator('img, script, foreignObject, [onload], [onerror]').count()).toBe(0);
  expect(await page.evaluate(() => '__hacked' in window)).toBe(false);
});
