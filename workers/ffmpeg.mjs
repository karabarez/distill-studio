import { spawnSync } from 'node:child_process';

const isRunnable = (bin) =>
  spawnSync(bin, ['-version'], { stdio: 'ignore', timeout: 15_000 }).status === 0;

const bundled = async () => {
  try {
    return (await import('ffmpeg-static')).default;
  } catch {
    return null; // Optional dependency: its download may have been skipped
  }
};

/**
 * Finds an FFmpeg that runs: FFMPEG_PATH, then PATH and the Homebrew folders (which apps started
 * outside a terminal don't have on PATH), then the copy that npm installed.
 */
export async function resolveFfmpeg({
  env = process.env,
  runnable = isRunnable,
  loadBundled = bundled,
} = {}) {
  if (env.FFMPEG_PATH && !runnable(env.FFMPEG_PATH)) {
    console.warn(`FFMPEG_PATH is set to "${env.FFMPEG_PATH}", which does not run. Trying others.`);
  }
  for (const bin of [
    env.FFMPEG_PATH,
    'ffmpeg',
    '/opt/homebrew/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
  ]) {
    if (bin && runnable(bin)) return bin;
  }
  const bin = await loadBundled();
  if (bin && runnable(bin)) return bin;
  throw new Error(
    'FFmpeg was not found. Run `npm install ffmpeg-static`, or install FFmpeg (`brew install ffmpeg` on a Mac), or set FFMPEG_PATH to its location.'
  );
}

/**
 * Input and filter arguments that mix clips into one 48 kHz stereo track of exactly `totalSec`.
 * Input 0 is the video. Each clip is { file, atMs, volume, maxMs? }.
 */
export function audioArgs(clips, totalSec) {
  if (clips.length === 0) return { inputs: [], output: ['-an'] };
  const chains = clips.map(({ atMs, volume, maxMs }, i) => {
    const trim = maxMs ? `atrim=0:${(maxMs / 1000).toFixed(3)},` : '';
    return `[${i + 1}:a]${trim}aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${volume},adelay=${Math.round(atMs)}:all=1[a${i}]`;
  });
  const labels = clips.map((_, i) => `[a${i}]`).join('');
  // The limiter only acts where a loud word and a sound effect would add up to distortion.
  const mix = `${labels}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95:level=disabled:latency=1,apad,atrim=0:${totalSec.toFixed(3)}[audio]`;
  return {
    inputs: clips.flatMap(({ file }) => ['-i', file]),
    output: [
      '-filter_complex', [...chains, mix].join(';'),
      '-map', '0:v', '-map', '[audio]',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    ],
  };
}
