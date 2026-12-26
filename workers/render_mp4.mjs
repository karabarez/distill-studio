#!/usr/bin/env node
/**
 * DistillStudio — Pure MIT Deterministic Local MP4 Renderer
 * Captures every frame of /render with Playwright Chromium, mixes narration and sound effects,
 * and encodes an H.264 + AAC MP4 with FFmpeg. Zero Remotion commercial license restrictions.
 *
 * Usage (the studio must be running):
 *   node workers/render_mp4.mjs out/my-job.job.json     job: { project, aspect, beatIds, outputMp4 }
 *   node workers/render_mp4.mjs out/project.json        a project exported from the studio
 */

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { audioArgs, resolveFfmpeg } from './ffmpeg.mjs';

const BASE_URL = process.env.DISTILL_RENDER_URL || 'http://127.0.0.1:3000/render';

async function loadChromium() {
  try {
    return (await import('playwright')).chromium;
  } catch {
    throw new Error(
      'Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium'
    );
  }
}

async function readJob(jobFile) {
  const raw = JSON.parse(await fs.readFile(jobFile, 'utf-8'));
  const job = raw.project ? raw : { project: raw };
  return {
    project: job.project,
    aspect: job.aspect ?? job.project.aspect ?? '16:9',
    beatIds: job.beatIds,
    outputMp4: path.resolve(job.outputMp4 ?? jobFile.replace(/(\.job)?\.json$/i, '') + '.mp4'),
  };
}

/** Writes every narration and sound effect to `tempDir` and says where each one plays. */
async function collectClips(page, plan, tempDir) {
  const clips = [];
  for (const [i, span] of plan.spans.entries()) {
    if (!span.audioUrl) continue;
    const data = /^data:audio\/([\w.+-]+)[^,]*;base64,(.+)$/s.exec(span.audioUrl);
    if (!data) {
      throw new Error(`The narration of beat ${i + 1} can't be read. Generate its voice again.`);
    }
    const file = path.join(tempDir, `voice-${i}.${data[1] === 'mpeg' ? 'mp3' : 'wav'}`);
    await fs.writeFile(file, Buffer.from(data[2], 'base64'));
    // The player stops a voice when the next beat starts, so do the same here.
    clips.push({ file, atMs: span.startMs, volume: 1, maxMs: span.endMs - span.startMs });
  }

  const sfxFiles = new Map();
  const addSfx = async (type, atMs, volume) => {
    if (!type || type === 'none') return;
    if (!sfxFiles.has(type)) {
      const file = path.join(tempDir, `sfx-${sfxFiles.size}.wav`);
      const wav = await page.evaluate((t) => window.__DISTILL_SFX_WAV__(t), type);
      await fs.writeFile(file, Buffer.from(wav, 'base64'));
      sfxFiles.set(type, file);
    }
    clips.push({ file: sfxFiles.get(type), atMs, volume });
  };
  for (const span of plan.spans) {
    await addSfx(span.enterSfx, span.startMs, plan.sfxVolume.enter);
    for (const { sfx, atMs } of span.actions) await addSfx(sfx, atMs, plan.sfxVolume.action);
  }
  return clips;
}

function startEncoder(bin, { fps, clips, totalSec, outputMp4 }) {
  const audio = audioArgs(clips, totalSec);
  const child = spawn(
    bin,
    [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(fps), '-i', '-',
      ...audio.inputs,
      ...audio.output,
      // HD players expect limited-range BT.709. Converting by way of RGB (gbrp) matters: FFmpeg's
      // direct YUV conversion rounds colors down, which tints light backgrounds green.
      '-vf', 'format=gbrp,scale=out_range=limited:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p',
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:v', 'libx264', '-crf', '18', '-preset', 'medium',
      '-movflags', '+faststart',
      outputMp4,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'] }
  );
  let log = '';
  child.stderr.on('data', (chunk) => (log = (log + chunk).slice(-4000)));
  // Writing to an encoder that quit raises this too; `finished` reports the real reason.
  child.stdin.on('error', () => {});
  const finished = new Promise((resolve, reject) => {
    child.on('error', (err) => reject(new Error(`Could not start FFmpeg (${bin}): ${err.message}`)));
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`FFmpeg failed (${code}): ${log.trim()}`))
    );
  });
  finished.catch(() => {}); // Always awaited below, but it may fail before that
  return { child, finished };
}

/** Draws a frame, waits for any font or image it needs, and captures it. */
async function captureFrame(page, cdp, frame) {
  await page.evaluate(async (f) => {
    window.__DISTILL_SEEK__(f);
    document.body.getBoundingClientRect(); // Layout is what starts font downloads
    if (document.fonts.status !== 'loaded') await document.fonts.ready;
    const pending = [...document.images].filter((img) => !img.complete);
    await Promise.all(pending.map((img) => img.decode().catch(() => {})));
  }, frame);
  const { data } = await cdp.send('Page.captureScreenshot', {
    format: 'jpeg',
    quality: 94,
    optimizeForSpeed: true,
  });
  return Buffer.from(data, 'base64');
}

async function render(jobFile, cleanups) {
  const { project, aspect, beatIds, outputMp4 } = await readJob(jobFile);
  const fps = project.fps || 30;
  const [width, height] = aspect === '9:16' ? [1080, 1920] : [1920, 1080];
  const ffmpegBin = await resolveFfmpeg();
  const chromium = await loadChromium();

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'distill-render-'));
  cleanups.push(() => fs.rm(tempDir, { recursive: true, force: true }));
  const browser = await chromium.launch({ headless: true });
  cleanups.push(() => browser.close());

  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__DISTILL_READY__ === true);
  const plan = await page.evaluate((payload) => window.__DISTILL_LOAD__(payload), {
    project,
    aspect,
    beatIds,
  });
  const clips = await collectClips(page, plan, tempDir);
  const { totalFrames } = plan;

  await fs.mkdir(path.dirname(outputMp4), { recursive: true });
  console.log(
    `[DistillStudio] Rendering ${totalFrames} frames (${width}x${height} @ ${fps}fps, ${clips.length} audio clips) -> ${outputMp4}`
  );
  const { child, finished } = startEncoder(ffmpegBin, {
    fps,
    clips,
    totalSec: totalFrames / fps,
    outputMp4,
  });
  let complete = false;
  cleanups.push(async () => {
    if (complete) return;
    child.kill('SIGKILL');
    await fs.rm(outputMp4, { force: true }); // A partial MP4 won't play
  });

  const cdp = await page.context().newCDPSession(page);
  for (let f = 0; f < totalFrames; f++) {
    const jpeg = await Promise.race([captureFrame(page, cdp, f), finished]);
    if (!jpeg) throw new Error('FFmpeg stopped before the last frame.');
    if (!child.stdin.write(jpeg)) {
      // A broken pipe only says that FFmpeg quit; `finished` says why.
      await Promise.race([once(child.stdin, 'drain').catch(() => finished), finished]);
    }
    if (f % 30 === 0 || f === totalFrames - 1) {
      process.stdout.write(`\rRendered frame ${f + 1}/${totalFrames}`);
    }
  }
  child.stdin.end();
  await finished;
  complete = true;
  console.log(`\n[DistillStudio] Done: ${outputMp4}`);
}

const jobFile = process.argv[2];
const cleanups = [];
const stopped = new Promise((_, reject) => {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => reject(new Error('The render was stopped.')));
  }
});
try {
  if (!jobFile) throw new Error('Usage: node workers/render_mp4.mjs <job.json>');
  await Promise.race([render(jobFile, cleanups), stopped]);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup().catch(() => {});
}
process.exit();
