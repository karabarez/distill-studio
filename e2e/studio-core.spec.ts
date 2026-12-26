import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { computeTimeline } from '@/engine/motion';
import { STYLE_PACKS } from '@/engine/themes';
import { expect, frameNumber, mockStoryboardApi, openStudio, stage, stageSize, test } from './fixtures/helpers';

test.beforeEach(async ({ page }) => {
  await mockStoryboardApi(page);
  await openStudio(page);
});

test('opens with a full-size stage and the starter project', async ({ page }) => {
  await expect(stage(page)).toHaveCount(1);
  expect(await stageSize(page)).toEqual([1920, 1080]);
  const starter = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
  await expect(page.getByTestId('project-title')).toHaveValue(starter.title);
});

test('loads the starter project for every category', async ({ page }) => {
  for (const blueprint of Object.values(CATEGORY_BLUEPRINTS)) {
    const starter = blueprint.createStarterProject();
    await page.getByTestId('open-category').click();
    await page.getByTestId(`category-${blueprint.id}`).click();
    await expect(page.getByTestId('project-title')).toHaveValue(starter.title);
    await expect(page.getByTestId('beat-pill')).toHaveText(
      starter.beats.map((b, i) => `${i + 1}. ${b.chapter.slice(0, 16)}`)
    );
    await expect(page.getByTestId('beat-script')).toHaveValue(starter.beats[0].script);
  }
});

test('repaints the stage for every style pack', async ({ page }) => {
  await page.getByTestId('tab-ai-export').click();
  for (const pack of Object.values(STYLE_PACKS)) {
    await page.getByTestId(`style-${pack.id}`).click();
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(pack.bg.slice(i, i + 2), 16));
    await expect(stage(page)).toHaveCSS('background-color', `rgb(${r}, ${g}, ${b})`);
  }
});

test('toggles stepped motion and paper grain', async ({ page }) => {
  const twos = page.getByTestId('toggle-twos');
  await expect(twos).toHaveAttribute('aria-pressed', 'true');
  await twos.click();
  await expect(twos).toHaveAttribute('aria-pressed', 'false');

  const grain = page.locator('#distill-paper-grain');
  await expect(grain).toHaveCount(1);
  await page.getByTestId('toggle-grain').click();
  await expect(grain).toHaveCount(0);
  await page.getByTestId('toggle-grain').click();
  await expect(grain).toHaveCount(1);
});

test('applies the transition picked for a beat', async ({ page }) => {
  const { beats, fps } = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
  const beatTwo = computeTimeline(beats, fps).spans[1];
  await page.getByTestId('beat-pill').nth(1).click();
  await page.getByTestId('scrubber').fill(String(beatTwo.startFrame + 5));
  const outgoing = page.getByTestId('stage-outgoing');
  const incoming = page.getByTestId('stage-incoming');

  await page.getByTestId('beat-transition').selectOption({ label: 'In: Zoom Through' });
  await expect(outgoing).toHaveAttribute('style', /transform: scale\(1\.\d+\)/);

  await page.getByTestId('beat-transition').selectOption({ label: 'In: Editorial Wipe' });
  // Both layers are cut at the same point: what one hides on the right, the other shows.
  await expect(incoming).toHaveAttribute('style', /clip-path: inset\(/);
  await expect(outgoing).toHaveAttribute('style', /clip-path: inset\(/);
  const cut = async (layer: typeof incoming) =>
    (await layer.evaluate((el: HTMLElement) => el.style.clipPath)).match(/[\d.]+%/)![0];
  expect(parseFloat(await cut(outgoing)) + parseFloat(await cut(incoming))).toBeCloseTo(100, 0);

  await page.getByTestId('beat-transition').selectOption({ label: 'In: Hard Cut' });
  await expect(outgoing).toHaveCount(0);
});

test('plays and pauses', async ({ page }) => {
  const scrubber = page.getByTestId('scrubber');
  const play = page.getByTestId('play-toggle');
  expect(await frameNumber(scrubber)).toBe(0);

  await play.click();
  await page.waitForTimeout(500);
  await play.click();
  const pausedAt = await frameNumber(scrubber);
  expect(pausedAt).toBeGreaterThan(0);

  await page.waitForTimeout(300);
  expect(await frameNumber(scrubber)).toBe(pausedAt);
});

test('keeps every header control on screen at laptop widths', async ({ page }) => {
  await page.getByTestId('project-title').fill('A very long video title that would fill the header by itself');
  const header = page.locator('header');
  for (const width of [1024, 1280, 1366, 1440, 1500, 1535, 1536, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const boxes = await header.locator('button:visible, input').evaluateAll((els) =>
      els.map((el) => {
        const { left, right } = el.getBoundingClientRect();
        return { left, right };
      })
    );
    expect(boxes.length, `${width}px`).toBeGreaterThanOrEqual(6);
    expect(boxes[0].right - boxes[0].left, `${width}px, title`).toBeGreaterThan(150);
    boxes.forEach((box, i) => {
      expect(box.left, `${width}px, control ${i}`).toBeGreaterThanOrEqual(i ? boxes[i - 1].right : 0);
      expect(box.right, `${width}px, control ${i}`).toBeLessThanOrEqual(width);
    });
  }
});

test('shows the clicked beat, past its transition', async ({ page }) => {
  const { beats } = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
  for (const index of [1, beats.length - 1, 0]) {
    await page.getByTestId('beat-pill').nth(index).click();
    await expect(stage(page)).toContainText(beats[index].chapter);
    await expect(page.getByTestId('stage-outgoing')).toHaveCount(0);
    await expect(page.getByTestId('stage-incoming')).toHaveCSS('opacity', index ? '1' : /0\.8|0\.9|1/);
  }
});
