import type { Page } from '@playwright/test';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { computeTimeline } from '@/engine/motion';
import { encodeMonoWav, synthesizeSfxPcm } from '@/engine/sfx';
import { expect, makeMockProject, mockStoryboardApi, openStudio, stage, stageSize, test } from './fixtures/helpers';

const project = makeMockProject();
const { spans } = computeTimeline(project.beats, project.fps);

/** Loads /render the way workers/render_mp4.mjs does: the viewport is exactly one video frame. */
async function openRender(page: Page, aspect: '16:9' | '9:16') {
  await page.setViewportSize(
    aspect === '9:16' ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }
  );
  await page.goto('/render');
  await page.waitForFunction(() => window.__DISTILL_READY__ === true);
}
const load = (page: Page, aspect: '16:9' | '9:16') =>
  page.evaluate((payload) => window.__DISTILL_LOAD__!(payload), { project, aspect });
const seek = (page: Page, frame: number) =>
  page.evaluate((f) => window.__DISTILL_SEEK__!(f), frame);

/** Nothing but the stage may be visible, or it would end up in the exported video. */
async function expectOnlyTheStage(page: Page) {
  const box = await stage(page).boundingBox();
  const viewport = page.viewportSize()!;
  expect(box).toEqual({ x: 0, y: 0, ...viewport });
  const strays = await page.evaluate(() => {
    const root = document.querySelector('#distill-stage-root')!;
    const { scrollWidth, scrollHeight, clientWidth, clientHeight } = document.documentElement;
    const everything = (node: ParentNode): Element[] =>
      [...node.querySelectorAll('*')].flatMap((el) =>
        el.shadowRoot ? [el, ...everything(el.shadowRoot)] : [el]
      );
    return {
      scrolls: scrollWidth > clientWidth || scrollHeight > clientHeight,
      controls: document.querySelectorAll('header, button, input, textarea, select').length,
      overlays: everything(document.body)
        .filter((el) => !root.contains(el) && !el.contains(root))
        // Next's screen-reader announcer is a clipped 1px box that is never painted.
        .filter((el) => el.checkVisibility() && el.getBoundingClientRect().width > 1)
        .map((el) => el.outerHTML.slice(0, 120)),
    };
  });
  expect(strays).toEqual({ scrolls: false, controls: 0, overlays: [] });
}

test('renders the first 16:9 frame with nothing around it', async ({ page }) => {
  await openRender(page, '16:9');
  await load(page, '16:9');
  await seek(page, 0);
  await expect(stage(page)).toContainText('The Shortcut');
  expect(await stageSize(page)).toEqual([1920, 1080]);
  await expect(page.getByTestId('stage-outgoing')).toHaveCount(0);
  await expectOnlyTheStage(page);
});

test('renders both beats in the middle of a transition', async ({ page }) => {
  await openRender(page, '16:9');
  await load(page, '16:9');
  await seek(page, spans[1].startFrame + 5);
  await expect(page.getByTestId('stage-outgoing')).toContainText('193 KM');
  await expect(page.getByTestId('stage-incoming')).toContainText('ASIA TO EUROPE');
  for (const layer of ['stage-outgoing', 'stage-incoming']) {
    const opacity = await page.getByTestId(layer).evaluate((el) => Number(getComputedStyle(el).opacity));
    expect(opacity, layer).toBeGreaterThan(0);
  }
  await expectOnlyTheStage(page);

  await seek(page, spans[1].startFrame + 30);
  await expect(page.getByTestId('stage-outgoing')).toHaveCount(0);
});

test('renders vertical frames', async ({ page }) => {
  await openRender(page, '9:16');
  await load(page, '9:16');
  await seek(page, 45);
  await expect.poll(() => stageSize(page)).toEqual([1080, 1920]);
  await expect(page.getByTestId('safe-zone-overlay')).toHaveCount(0);
  await expectOnlyTheStage(page);
});

test('matches the studio preview frame for frame', async ({ page }) => {
  const starter = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
  const second = computeTimeline(starter.beats, starter.fps).spans[1].startFrame;
  const frames = [0, 40, second + 5, second + 60];
  const markup = () => stage(page).evaluate((el) => el.outerHTML);

  await mockStoryboardApi(page);
  await openStudio(page);
  const preview: string[] = [];
  for (const frame of frames) {
    await page.getByTestId('scrubber').fill(String(frame));
    preview.push(await markup());
  }
  expect(new Set(preview).size).toBe(frames.length);

  await openRender(page, '16:9');
  for (const [i, frame] of frames.entries()) {
    await seek(page, frame);
    await expect.poll(markup).toBe(preview[i]);
  }
});

test('returns the exact timeline and the sounds the exporter needs', async ({ page }) => {
  await openRender(page, '16:9');
  const plan = await load(page, '16:9');
  const { totalFrames, totalMs } = computeTimeline(project.beats, project.fps);
  expect(plan).toMatchObject({ totalFrames, totalMs });
  expect(plan.spans.map((s) => s.beatId)).toEqual(project.beats.map((b) => b.id));
  expect(plan.spans[0].actions).toHaveLength(1);
  const wav = await page.evaluate(() => window.__DISTILL_SFX_WAV__!('tick'));
  expect(Buffer.from(wav, 'base64')).toEqual(Buffer.from(encodeMonoWav(synthesizeSfxPcm('tick'))));
});

test('opens every starter with its first visual already showing', async ({ page }) => {
  await openRender(page, '16:9');
  for (const { createStarterProject } of Object.values(CATEGORY_BLUEPRINTS)) {
    const starter = createStarterProject();
    await page.evaluate((p) => {
      window.__DISTILL_LOAD__!({ project: p, aspect: '16:9' });
    }, starter);
    // The most visible text inside the visual, counting every parent's opacity.
    const opacity = await page.getByTestId('stage-incoming').evaluate((layer) => {
      const visible = (el: Element): number =>
        Number(getComputedStyle(el).opacity) * (el === layer ? 1 : visible(el.parentElement!));
      const leaves = [...layer.querySelectorAll('*')].filter((el) => !el.children.length);
      return Math.max(...leaves.filter((el) => el.textContent?.trim()).map(visible));
    });
    expect(opacity, starter.category).toBeGreaterThan(0.4);
  }
});

test('keeps 9:16 visuals left of the Shorts buttons at the widest camera move', async ({ page }) => {
  await openRender(page, '9:16');
  const base = makeMockProject();
  const starters = Object.values(CATEGORY_BLUEPRINTS).flatMap((c) => c.createStarterProject().beats);
  const visuals = new Map([...base.beats, ...starters].map((b) => [b.primitive, b]));
  expect(visuals.size).toBeGreaterThanOrEqual(9);
  for (const beat of visuals.values()) {
    for (const move of [{ x: 0, zoom: 1 }, { x: 18, zoom: 1.09 }, { x: 40, zoom: 1.2, rotate: 1 }, { x: -40, zoom: 1.2 }]) {
      const only = { ...beat, camera: [{ id: 'c', atMs: 0, y: 0, ...move }] };
      await page.evaluate((p) => {
        window.__DISTILL_LOAD__!({ project: p, aspect: '9:16' });
        window.__DISTILL_SEEK__!(75);
      }, { ...base, beats: [only] });
      const box = await page.getByTestId('stage-incoming').evaluate((layer) => {
        // The visual's own box: what is inside charts and maps is clipped by it.
        const { left, right } = layer.firstElementChild!.firstElementChild!.getBoundingClientRect();
        const text = [...layer.querySelectorAll('span, div, text')]
          .filter((el) => !el.children.length && el.textContent?.trim())
          .map((el) => el.getBoundingClientRect().right);
        return { left, right: Math.max(right, ...text) };
      });
      expect(box.right, `${beat.primitive} at zoom ${move.zoom}`).toBeLessThanOrEqual(946);
      expect(box.left, `${beat.primitive} at zoom ${move.zoom}`).toBeGreaterThanOrEqual(16);
    }
  }
});
