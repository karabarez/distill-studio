/**
 * Turns an uploaded video or audio file into a short mono WAV, entirely in the browser.
 */
export const MAX_SAMPLE_SECONDS = 30;
const GOOD_SAMPLE_SECONDS = 6;
/** 30s of mono 16-bit audio at this rate is 2.6 MB, under Vercel's 4.5 MB request limit. */
const SAMPLE_RATE = 44100;
/** Decoding holds the whole file in memory. */
const MAX_SOURCE_BYTES = 300 * 1024 * 1024;

export interface VoiceSample {
  wavBlob: Blob;
  durationSec: number;
  /** Object URL for playback. Revoke it when done. */
  previewUrl: string;
  warning?: string;
}

/** Averages every channel into one and keeps the first `maxSeconds`. */
export function downmixAndTrimMono(
  channels: Float32Array[],
  sampleRate: number,
  maxSeconds = MAX_SAMPLE_SECONDS
): Float32Array {
  const available = Math.max(0, ...channels.map((c) => c.length));
  const mono = new Float32Array(Math.min(available, Math.floor(sampleRate * maxSeconds)));
  for (const channel of channels) {
    const end = Math.min(mono.length, channel.length);
    for (let i = 0; i < end; i++) mono[i] += channel[i] / channels.length;
  }
  return mono;
}

/** Encodes samples in the -1..1 range as a 16-bit mono PCM WAV file. */
export function encodePcmWav(samples: Float32Array, sampleRate: number): Uint8Array<ArrayBuffer> {
  const dataSize = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(s * 32767), true);
  }
  return new Uint8Array(buf);
}

/** Extracts a voice sample from any video or audio file the browser can decode. */
export async function extractVoiceSampleWav(
  file: File,
  maxSeconds = MAX_SAMPLE_SECONDS
): Promise<VoiceSample> {
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('That file is over 300 MB. Trim it to a short clip and try again.');
  }
  const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('Could not read audio from that file. Try an MP4, MP3, WAV, or M4A with sound.');
  } finally {
    void ctx.close();
  }

  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) =>
    decoded.getChannelData(i)
  );
  const mono = downmixAndTrimMono(channels, decoded.sampleRate, maxSeconds);
  if (mono.length === 0) throw new Error('That file has no audio in it.');

  const wavBlob = new Blob([encodePcmWav(mono, decoded.sampleRate)], { type: 'audio/wav' });
  const durationSec = mono.length / decoded.sampleRate;
  return {
    wavBlob,
    durationSec,
    previewUrl: URL.createObjectURL(wavBlob),
    ...(durationSec < GOOD_SAMPLE_SECONDS
      ? { warning: 'This clip is short. Cloning quality improves with 10–30s of clean speech.' }
      : {}),
  };
}
