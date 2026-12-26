import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodePcmWav } from '@/engine/audioExtract';
import { POST } from '../tts/clone/route';
import { CROSS_ORIGIN, stubCleanEnv, stubFetch } from './helpers';

const WAV = encodePcmWav(new Float32Array(100), 24000);
const VALID = { name: 'My Voice', mode: 'local-clone', consent: 'true' };

const post = async (
  fields: Record<string, string>,
  file: BlobPart | null = WAV,
  headers: Record<string, string> = {}
) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  if (file !== null) form.append('file', new File([file], 'voice.wav', { type: 'audio/wav' }));
  const res = await POST(
    new NextRequest('http://localhost/api/tts/clone', { method: 'POST', body: form, headers })
  );
  return { status: res.status, json: await res.json() };
};

describe('POST /api/tts/clone', () => {
  let fetchMock: ReturnType<typeof stubFetch>;
  let cwd: string;
  beforeEach(() => {
    stubCleanEnv();
    fetchMock = stubFetch();
    cwd = mkdtempSync(path.join(os.tmpdir(), 'clone-route-'));
    vi.spyOn(process, 'cwd').mockReturnValue(cwd);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    rmSync(cwd, { recursive: true });
  });

  it.each([
    ['consent is missing', { ...VALID, consent: '' }, WAV, /permission/],
    ['consent is refused', { ...VALID, consent: 'false' }, WAV, /permission/],
    ['there is no file', VALID, null, /Add a voice sample/],
    ['the file is not a WAV', VALID, 'plain text', /must be a WAV/],
    ['the file is over 15 MB', VALID, new Uint8Array(15 * 1024 * 1024 + 1), /15 MB/],
    ['the name is blank', { ...VALID, name: ' ' }, WAV, /Name this voice/],
    ['the mode is unknown', { ...VALID, mode: 'zzz' }, WAV, /Unknown clone mode/],
    ['ElevenLabs has no key', { ...VALID, mode: 'elevenlabs' }, WAV, /ElevenLabs API key/],
  ])('returns 400 when %s', async (_, fields, file, message) => {
    const { status, json } = await post(fields, file);
    expect(status).toBe(400);
    expect(json.error).toMatch(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses requests from other websites', async () => {
    expect((await post(VALID, WAV, CROSS_ORIGIN)).status).toBe(403);
  });

  it('uses the server ElevenLabs key on a local install only', async () => {
    const fields = { ...VALID, mode: 'elevenlabs' };
    vi.stubEnv('ELEVENLABS_API_KEY', 'server-key');
    fetchMock.mockImplementation(async () => Response.json({ voice_id: 'v1' }));
    expect((await post(fields)).status).toBe(200);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ 'xi-api-key': 'server-key' });

    vi.stubEnv('VERCEL', '1');
    const { status, json } = await post(fields);
    expect(status).toBe(400);
    expect(json.error).toMatch(/ElevenLabs API key/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('turns away oversized uploads by their declared length', async () => {
    const { status } = await post(VALID, WAV, { 'content-length': String(20 * 1024 * 1024) });
    expect(status).toBe(400);
  });

  it('saves a local clone and returns its relative path', async () => {
    const { status, json } = await post(VALID);
    expect(status).toBe(200);
    expect(json).toMatchObject({ provider: 'clone-local', voiceName: 'My Voice' });
    expect(json.samplePath).toBe(path.join('out', 'voice-samples', `${json.sampleId}.wav`));
    expect(new Uint8Array(readFileSync(path.join(cwd, json.samplePath)))).toEqual(WAV);
  });

  it.each([
    ['VERCEL', '1'],
    ['NEXT_PUBLIC_RUNTIME_MODE', 'vercel'],
  ])('blocks local clones when %s=%s', async (name, value) => {
    vi.stubEnv(name, value);
    const { status, json } = await post(VALID);
    expect(status).toBe(400);
    expect(json.error).toMatch(/ElevenLabs Instant Clone/);
  });

  it('clones with ElevenLabs', async () => {
    vi.stubEnv('VERCEL', '1');
    fetchMock.mockResolvedValue(Response.json({ voice_id: 'v123', requires_verification: false }));
    const { status, json } = await post({ ...VALID, mode: 'elevenlabs', elevenlabsKey: 'test-key' });
    expect(status).toBe(200);
    expect(json).toEqual({ provider: 'elevenlabs', voiceId: 'v123', voiceName: 'My Voice' });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.elevenlabs.io/v1/voices/add');
    expect(init.headers).toEqual({ 'xi-api-key': 'test-key' });
    const sent = init.body as FormData;
    expect(sent.get('name')).toBe('My Voice');
    expect(sent.get('remove_background_noise')).toBe('true');
    expect((sent.get('files') as File).size).toBe(WAV.length);
  });

  it('warns when ElevenLabs wants the voice verified', async () => {
    fetchMock.mockResolvedValue(Response.json({ voice_id: 'v1', requires_verification: true }));
    const { json } = await post({ ...VALID, mode: 'elevenlabs', elevenlabsKey: 'k' });
    expect(json.warning).toMatch(/Verify this voice/);
  });

  it('explains ElevenLabs failures and timeouts', async () => {
    const fields = { ...VALID, mode: 'elevenlabs', elevenlabsKey: 'k' };
    fetchMock.mockResolvedValueOnce(
      Response.json({ detail: { message: 'Voice limit reached' } }, { status: 400 })
    );
    expect(await post(fields)).toMatchObject({
      status: 502,
      json: { error: expect.stringMatching(/Voice limit reached/) },
    });
    fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
    expect((await post(fields)).status).toBe(504);
  });
});
