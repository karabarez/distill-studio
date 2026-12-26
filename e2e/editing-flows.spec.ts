import {
  expect,
  mockStoryboardApi,
  mockTtsApi,
  openStudio,
  retentionScore,
  stageSize,
  test,
} from './fixtures/helpers';

const SCRIPT =
  'Cargo ships cross enormous oceans every week, yet almost nobody notices them until something breaks. A single blocked canal can empty shelves across three continents, because factories keep very little spare inventory anymore.';

test.beforeEach(async ({ page }) => {
  await mockStoryboardApi(page);
  await openStudio(page);
});

test('builds a video from a blank project', async ({ page }) => {
  const pills = page.getByTestId('beat-pill');
  const deleteBeat = page.getByTestId('delete-beat');

  await test.step('start blank', async () => {
    await page.getByTestId('start-blank').click();
    await expect(pills).toHaveCount(1);
    await expect(page.getByTestId('beat-script')).toHaveValue('');
    await expect(deleteBeat).toHaveCount(0);
  });

  await test.step('add and edit a beat', async () => {
    await page.getByTestId('add-beat').click();
    await expect(pills).toHaveCount(2);
    await page.getByTestId('beat-chapter').fill('Fragile Trade');
    await page.getByTestId('beat-script').fill(SCRIPT);
    await expect(pills.nth(1)).toHaveText('2. Fragile Trade');
    await expect(page.getByTestId('word-pill')).toHaveText(SCRIPT.split(' ').slice(0, 36));
  });

  await test.step('bind a callout to a word', async () => {
    await page.getByTestId('word-pill').filter({ hasText: /^enormous$/ }).click();
    await expect(page.getByTestId('action-chip')).toHaveText([/@enormous \(tick\)/]);
  });

  await test.step('auto-fix pacing', async () => {
    const before = await retentionScore(page);
    expect(before).toBeLessThan(100);
    await page.getByTestId('auto-fix').click();
    await expect(page.getByTestId('auto-fix')).toHaveCount(0);
    expect(await retentionScore(page)).toBeGreaterThan(before);
  });

  await test.step('delete the beat', async () => {
    await deleteBeat.click();
    await expect(pills).toHaveCount(1);
    await expect(deleteBeat).toHaveCount(0);
  });
});

test('undoes Start Blank', async ({ page }) => {
  const title = await page.getByTestId('project-title').inputValue();
  await page.getByTestId('start-blank').click();
  await expect(page.getByTestId('project-title')).not.toHaveValue(title);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('project-title')).toHaveValue(title);
});

test('restores the aspect ratio that Start Blank replaced', async ({ page }) => {
  const vertical = page.getByRole('button', { name: '9:16 Short' });
  const wide = page.getByRole('button', { name: '16:9 YouTube' });
  for (const [before, after, size] of [
    [vertical, wide, [1080, 1920]],
    [wide, vertical, [1920, 1080]],
  ] as const) {
    await before.click();
    await page.getByTestId('start-blank').click();
    await after.click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => stageSize(page)).toEqual(size);
  }
});

test('turns pasted evidence into visuals', async ({ page }) => {
  const visualData = page.getByTestId('visual-data');
  const apply = async (tab: string, field: string, value: string) => {
    await page.getByTestId('open-evidence').click();
    await page.getByTestId(`evidence-tab-${tab}`).click();
    await page.getByTestId(field).fill(value);
    await page.getByTestId('evidence-apply').click();
  };

  await apply('article', 'evidence-quote', 'Container rates tripled in a month.');
  await expect(page.getByTestId('primitive-ArticleHighlight')).toHaveAttribute('aria-pressed', 'true');
  await expect(visualData).toHaveValue(/Container rates tripled/);

  await apply('csv', 'evidence-csv', 'Suez, 26\nAfrica, 36');
  await expect(page.getByTestId('primitive-LiveChart')).toHaveAttribute('aria-pressed', 'true');
  await expect(visualData).toHaveValue(/"Africa"[\s\S]*36/);

  await apply('map', 'evidence-route', 'Singapore -> Suez -> London');
  await expect(page.getByTestId('primitive-VectorMap')).toHaveAttribute('aria-pressed', 'true');
  await expect(visualData).toHaveValue(/singapore[\s\S]*suez[\s\S]*london/i);
});

test('keeps new visual data after the JSON box loses focus', async ({ page }) => {
  const visualData = page.getByTestId('visual-data');
  // The same visual type twice: the box must not write the first data back over the second.
  for (const csv of ['First, 1\nTwo, 2', 'Second, 8\nTwo, 9']) {
    await page.getByTestId('open-evidence').click();
    await page.getByTestId('evidence-tab-csv').click();
    await page.getByTestId('evidence-csv').fill(csv);
    await page.getByTestId('evidence-apply').click();
  }
  await visualData.focus();
  await visualData.blur();
  await page.getByTestId('beat-pill').nth(1).click();
  await page.getByTestId('beat-pill').nth(0).click();
  await expect(visualData).toHaveValue(/"Second"/);
});

test('keeps edits, but not audio, after a refresh', async ({ page }) => {
  const saved = () => page.evaluate(() => localStorage.getItem('distill-studio:autosave:v1'));
  await mockTtsApi(page);
  expect(await saved()).toBeNull();
  await page.reload();
  await expect(page.getByTestId('status-message')).toHaveCount(0);

  await page.getByTestId('project-title').fill('Survives a refresh');
  await page.getByTestId('beat-chapter').fill('Kept');
  await page.getByRole('button', { name: '9:16 Short' }).click();
  await expect.poll(saved).toContain('Survives a refresh');
  await page.reload();
  await expect(page.getByTestId('project-title')).toHaveValue('Survives a refresh');
  await expect(page.getByTestId('beat-pill').first()).toHaveText('1. Kept');
  await expect.poll(() => stageSize(page)).toEqual([1080, 1920]);
  await expect(page.getByTestId('status-message')).toHaveCount(0);

  await page.getByTestId('voice-beat').click();
  await expect(page.getByTestId('voice-beat')).toHaveText('Re-Gen Voice');
  await page.reload(); // At once: leaving the page saves without waiting
  await expect(page.getByTestId('status-message')).toContainText('click Generate All Voices to reload audio');
  await expect(page.getByTestId('voice-beat')).toHaveText('Generate Voice');
  expect(await saved()).not.toContain('data:audio');
});

test('starts normally when the saved session is damaged', async ({ page }) => {
  const title = await page.getByTestId('project-title').inputValue();
  await page.evaluate(() =>
    localStorage.setItem('distill-studio:autosave:v1', '{"project":{"beats":[{}]}}')
  );
  await page.reload();
  await expect(page.getByTestId('project-title')).toHaveValue(title);
});
