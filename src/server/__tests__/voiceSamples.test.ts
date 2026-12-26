import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveVoiceSample, saveVoiceSample } from '../voiceSamples';

describe('voice samples', () => {
  let cwd: string;
  beforeEach(() => {
    cwd = mkdtempSync(path.join(os.tmpdir(), 'voice-samples-'));
  });
  afterEach(() => rmSync(cwd, { recursive: true }));

  it('saves under a safe name and resolves it again', async () => {
    const { sampleId, samplePath } = await saveVoiceSample('../../My Voice!', new Uint8Array([7]), cwd);
    expect(sampleId).toMatch(/^my-voice-[0-9a-f]{8}$/);
    const resolved = resolveVoiceSample(samplePath, cwd);
    expect(resolved).toBe(path.join(cwd, 'out', 'voice-samples', `${sampleId}.wav`));
    expect(readFileSync(resolved!)).toEqual(Buffer.from([7]));
  });

  it('refuses anything outside the samples folder', async () => {
    await saveVoiceSample('ok', new Uint8Array([7]), cwd);
    writeFileSync(path.join(cwd, 'secret.wav'), 'x');
    for (const bad of [
      '',
      'out/voice-samples',
      'out/voice-samples/../../secret.wav',
      path.join(cwd, 'secret.wav'),
      'out/voice-samples-evil/a.wav',
      'out/voice-samples/missing.wav',
    ]) {
      expect(resolveVoiceSample(bad, cwd)).toBeNull();
    }
  });
});
