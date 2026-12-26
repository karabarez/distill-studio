import { afterEach, describe, expect, it, vi } from 'vitest';
import { downmixAndTrimMono, encodePcmWav, extractVoiceSampleWav } from '../audioExtract';

describe('downmixAndTrimMono', () => {
  it('averages stereo into mono', () => {
    const mono = downmixAndTrimMono(
      [new Float32Array([1, 0.5, -1]), new Float32Array([0, 0.5, 1])],
      24000
    );
    expect(Array.from(mono)).toEqual([0.5, 0.5, 0]);
  });

  it('keeps the first 30 seconds by default', () => {
    const rate = 100;
    const samples = Float32Array.from({ length: rate * 45 }, (_, i) => (i < rate * 30 ? 0.25 : 1));
    const mono = downmixAndTrimMono([samples], rate);
    expect(mono).toHaveLength(rate * 30);
    expect(mono.every((s) => s === 0.25)).toBe(true);
    expect(downmixAndTrimMono([samples], rate, 2)).toHaveLength(rate * 2);
  });

  it('returns nothing for empty input', () => {
    expect(downmixAndTrimMono([], 24000)).toHaveLength(0);
    expect(downmixAndTrimMono([new Float32Array(0)], 24000)).toHaveLength(0);
  });
});

describe('encodePcmWav', () => {
  it('writes a valid mono 16-bit WAV header with the exact byte length', () => {
    const wav = encodePcmWav(new Float32Array(1000), 44100);
    const view = new DataView(wav.buffer);
    const tag = (off: number) => String.fromCharCode(...wav.slice(off, off + 4));
    expect(wav.byteLength).toBe(44 + 1000 * 2);
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(view.getUint32(4, true)).toBe(wav.byteLength - 8);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint32(28, true)).toBe(88200);
    expect(view.getUint32(40, true)).toBe(2000);
  });

  it('clamps samples that are out of range', () => {
    const view = new DataView(encodePcmWav(new Float32Array([2, -2, 0]), 8000).buffer);
    expect([44, 46, 48].map((off) => view.getInt16(off, true))).toEqual([32767, -32767, 0]);
  });
});

describe('extractVoiceSampleWav', () => {
  afterEach(() => vi.unstubAllGlobals());

  const close = vi.fn(async () => {});
  const stubDecoder = (seconds: number | null, channels = 2) =>
    vi.stubGlobal(
      'AudioContext',
      class {
        sampleRate: number;
        constructor(options: { sampleRate: number }) {
          this.sampleRate = options.sampleRate;
        }
        close = close;
        decodeAudioData = async () => {
          if (seconds === null) throw new Error('EncodingError');
          return {
            sampleRate: this.sampleRate,
            numberOfChannels: channels,
            getChannelData: () => new Float32Array(seconds * this.sampleRate),
          };
        };
      }
    );
  const file = new File(['media'], 'voice.mp4', { type: 'video/mp4' });

  it('returns a trimmed WAV with a preview', async () => {
    stubDecoder(40);
    const sample = await extractVoiceSampleWav(file);
    expect(sample.durationSec).toBe(30);
    expect(sample.warning).toBeUndefined();
    expect(sample.wavBlob.type).toBe('audio/wav');
    expect(sample.wavBlob.size).toBe(44 + 30 * 44100 * 2);
    expect(sample.previewUrl).toMatch(/^blob:/);
    URL.revokeObjectURL(sample.previewUrl);
  });

  it('warns about clips under 6 seconds', async () => {
    stubDecoder(5);
    const sample = await extractVoiceSampleWav(file);
    expect(sample.warning).toMatch(/10–30s/);
    URL.revokeObjectURL(sample.previewUrl);
  });

  it('explains files it cannot use, and always closes the decoder', async () => {
    close.mockClear();
    stubDecoder(null);
    await expect(extractVoiceSampleWav(file)).rejects.toThrow(/Could not read audio/);
    stubDecoder(0);
    await expect(extractVoiceSampleWav(file)).rejects.toThrow(/no audio/);
    expect(close).toHaveBeenCalledTimes(2);

    const huge = Object.defineProperty(new File([], 'huge.mp4'), 'size', { value: 301 * 1024 ** 2 });
    await expect(extractVoiceSampleWav(huge)).rejects.toThrow(/300 MB/);
  });
});
