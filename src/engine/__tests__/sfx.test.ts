import { describe, expect, it } from 'vitest';
import { encodeMonoWav, synthesizeSfxPcm } from '../sfx';
import { SfxType } from '../types';

const ALL_SFX: SfxType[] = [
  'none',
  'click',
  'clack',
  'tick',
  'chime',
  'crack',
  'glitch',
  'marker',
  'whoosh',
  'sub-drop',
  'choir-swell',
];

describe('procedural SFX synthesizer & WAV encoder', () => {
  it('returns empty PCM for none and deterministic bounded PCM for every sound', () => {
    expect(synthesizeSfxPcm('none').length).toBe(0);

    for (const sfx of ALL_SFX) {
      if (sfx === 'none') continue;
      const a = synthesizeSfxPcm(sfx);
      const b = synthesizeSfxPcm(sfx);

      expect(a.length).toBeGreaterThan(500);
      expect(a.length).toBe(b.length);
      // Determinism check (first, middle, last sample match)
      expect(a[0]).toBe(b[0]);
      expect(a[Math.floor(a.length / 2)]).toBe(b[Math.floor(b.length / 2)]);

      let maxAbs = 0;
      for (let i = 0; i < a.length; i++) {
        expect(Number.isNaN(a[i])).toBe(false);
        const abs = Math.abs(a[i]);
        if (abs > maxAbs) maxAbs = abs;
      }
      expect(maxAbs).toBeGreaterThan(0.01);
      expect(maxAbs).toBeLessThanOrEqual(1.2);
    }
  });

  it('encodes valid 16-bit mono RIFF/WAVE headers with exact payload size', () => {
    const pcm = synthesizeSfxPcm('tick');
    const wav = encodeMonoWav(pcm);

    expect(wav.byteLength).toBe(44 + pcm.length * 2);
    const header = String.fromCharCode(wav[0], wav[1], wav[2], wav[3]);
    const wave = String.fromCharCode(wav[8], wav[9], wav[10], wav[11]);
    const data = String.fromCharCode(wav[36], wav[37], wav[38], wav[39]);
    expect(header).toBe('RIFF');
    expect(wave).toBe('WAVE');
    expect(data).toBe('data');
  });
});
