import { describe, expect, it, vi } from 'vitest';
import { audioArgs, resolveFfmpeg } from '../../../workers/ffmpeg.mjs';

const resolve = (works: string[], env = {}, bundled: string | null = '/npm/ffmpeg') =>
  resolveFfmpeg({
    env: env as NodeJS.ProcessEnv,
    runnable: (bin: string) => works.includes(bin),
    loadBundled: async () => bundled,
  });

describe('resolveFfmpeg', () => {
  it('prefers FFMPEG_PATH, then PATH, then Homebrew, then the npm copy', async () => {
    const env = { FFMPEG_PATH: '/mine' };
    const order = ['/mine', 'ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/npm/ffmpeg'];
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (let i = 0; i < order.length; i++) {
      expect(await resolve(order.slice(i), env)).toBe(order[i]);
    }
  });

  it('explains what to do when there is no FFmpeg', async () => {
    await expect(resolve([], {}, null)).rejects.toThrow(/npm install ffmpeg-static.*FFMPEG_PATH/);
    await expect(resolve([], {}, '/npm/ffmpeg')).rejects.toThrow('FFmpeg was not found');
  });
});

describe('audioArgs', () => {
  it('delays, trims, and mixes every clip into one AAC track', () => {
    const { inputs, output } = audioArgs(
      [
        { file: 'voice.mp3', atMs: 0, volume: 1, maxMs: 2500 },
        { file: 'tick.wav', atMs: 1234.4, volume: 0.42 },
      ],
      5.5
    );
    expect(inputs).toEqual(['-i', 'voice.mp3', '-i', 'tick.wav']);
    const filter = output[output.indexOf('-filter_complex') + 1];
    expect(filter).toContain('[1:a]atrim=0:2.500,');
    expect(filter).toContain('volume=0.42,adelay=1234:all=1[a1]');
    expect(filter).toContain('[a0][a1]amix=inputs=2:normalize=0:dropout_transition=0');
    expect(filter).toContain('apad,atrim=0:5.500[audio]');
    expect(output.join(' ')).toContain('-c:a aac -b:a 192k -ar 48000 -ac 2');
  });

  it('exports without an audio track when nothing makes a sound', () => {
    expect(audioArgs([], 5)).toEqual({ inputs: [], output: ['-an'] });
  });
});
