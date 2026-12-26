import { encodePcmWav } from './audioExtract';
import { SfxType } from './types';

const SR = 44100;

/** How loud sounds play next to narration at 1, in the player and in exports */
export const ENTER_SFX_VOLUME = 0.38;
export const ACTION_SFX_VOLUME = 0.42;

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

/**
 * Pure MIT procedural foley synthesizer.
 * Runs identically in the browser (Web Audio API on Vercel) and in Node.js (WAV -> FFmpeg locally).
 */
export function synthesizeSfxPcm(type: SfxType): Float32Array {
  if (type === 'none') return new Float32Array(0);

  if (type === 'click' || type === 'clack') {
    const freq = type === 'click' ? 1900 : 1180;
    const dur = type === 'click' ? 0.065 : 0.075;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const rand = seededRand(42);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const body =
        Math.sin(2 * Math.PI * (freq * (1 - 0.35 * (t / dur))) * t) * Math.exp(-t * 55);
      const snap =
        (rand() * 0.45 + Math.sin(2 * Math.PI * 4200 * t) * 0.55) * Math.exp(-t * 140);
      out[i] = 0.55 * body + 0.4 * snap;
    }
    return out;
  }

  if (type === 'tick') {
    const dur = 0.09;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.exp(-t * 42) * Math.min(1, t * 400);
      out[i] =
        0.65 *
        env *
        (0.7 * Math.sin(2 * Math.PI * 880 * t) + 0.3 * Math.sin(2 * Math.PI * 1760 * t));
    }
    return out;
  }

  if (type === 'chime') {
    const dur = 1.1;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const partials: [number, number, number][] = [
      [587.33, 0.55, 3.2],
      [880.0, 0.3, 4.5],
      [1479.98, 0.15, 6.2],
    ];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const atk = Math.min(1, t / 0.008);
      let s = 0;
      for (const [f, a, d] of partials) {
        s += a * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * d);
      }
      out[i] = 0.72 * atk * s;
    }
    return out;
  }

  if (type === 'marker') {
    // Tactile Vox-style felt highlighter sweep across paper
    const dur = 0.28;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const rand = seededRand(77);
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.sin(Math.PI * (t / dur)) ** 1.3;
      const noise = rand();
      lp1 += 0.28 * (noise - lp1);
      lp2 += 0.08 * (lp1 - lp2);
      const band = lp1 - lp2;
      out[i] = 0.85 * band * env;
    }
    return out;
  }

  if (type === 'whoosh') {
    const dur = 0.38;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const rand = seededRand(7);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const p = t / dur;
      const env = Math.sin(Math.PI * p) ** 1.8;
      const alpha = 0.04 + 0.22 * Math.sin(Math.PI * p);
      lp += alpha * (rand() - lp);
      out[i] = 0.55 * lp * env;
    }
    return out;
  }

  if (type === 'crack') {
    const dur = 0.36;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const rand = seededRand(99);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const b1 = Math.exp(-t * 90);
      const b2 = t > 0.055 ? Math.exp(-(t - 0.055) * 65) : 0;
      const shards =
        Math.sin(2 * Math.PI * 2450 * t) * 0.35 +
        Math.sin(2 * Math.PI * 3890 * t) * 0.25 +
        rand() * 0.55;
      const low = Math.sin(2 * Math.PI * 160 * t) * Math.exp(-t * 28) * 0.45;
      out[i] = 0.65 * shards * (b1 + 0.7 * b2) + low;
    }
    return out;
  }

  if (type === 'glitch') {
    const dur = 0.25;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const rand = seededRand(13);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const gate = Math.floor(t * 55) % 2 === 0 ? 1 : 0.15;
      const env = (1 - t / dur) * gate;
      out[i] =
        0.45 *
        env *
        (0.5 * Math.sin(2 * Math.PI * (420 + 900 * (Math.floor(i / 400) % 3)) * t) +
          0.35 * rand());
    }
    return out;
  }

  if (type === 'choir-swell') {
    const dur = 2.0;
    const n = Math.floor(SR * dur);
    const out = new Float32Array(n);
    const voices: [number, number][] = [
      [293.66, 0.35],
      [440.0, 0.28],
      [587.33, 0.22],
      [739.99, 0.16],
    ];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const env = Math.sin(Math.PI * (t / dur)) ** 1.4;
      let s = 0;
      for (const [f, a] of voices) s += a * Math.sin(2 * Math.PI * f * t);
      out[i] = 0.48 * env * s;
    }
    return out;
  }

  // sub-drop
  const dur = 0.6;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const freq = 115 * Math.exp(-t * 2.4) + 38;
    phase += (2 * Math.PI * freq) / SR;
    const env = Math.min(1, t / 0.012) * Math.exp(-t * 4.5);
    out[i] = 0.72 * Math.sin(phase) * env;
  }
  return out;
}

let sharedCtx: AudioContext | null = null;
const bufferCache = new Map<SfxType, AudioBuffer>();

export function playBrowserSfx(type: SfxType, volume = 0.45) {
  if (typeof window === 'undefined' || type === 'none') return;
  try {
    if (!sharedCtx) {
      sharedCtx = new AudioContext();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume();
    }
    let buf = bufferCache.get(type);
    if (!buf) {
      const pcm = synthesizeSfxPcm(type);
      buf = sharedCtx.createBuffer(1, pcm.length, SR);
      buf.getChannelData(0).set(pcm);
      bufferCache.set(type, buf);
    }
    const src = sharedCtx.createBufferSource();
    const gain = sharedCtx.createGain();
    gain.gain.value = volume;
    src.buffer = buf;
    src.connect(gain);
    gain.connect(sharedCtx.destination);
    src.start();
  } catch {
    // Ignore browser autoplay restrictions before user interaction
  }
}

export function encodeMonoWav(samples: Float32Array): Uint8Array {
  return encodePcmWav(samples.map((s) => Math.max(-0.98, Math.min(0.98, s))), SR);
}
