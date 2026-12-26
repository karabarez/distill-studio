import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../tts/route';
import { jsonRequest, stubCleanEnv, stubFetch } from './helpers';

const { runWorker, toStream } = vi.hoisted(() => ({ runWorker: vi.fn(), toStream: vi.fn() }));

vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util');
  return { execFile: Object.assign(() => {}, { [promisify.custom]: runWorker }) };
});
vi.mock('msedge-tts', () => ({
  OUTPUT_FORMAT: { AUDIO_24KHZ_48KBITRATE_MONO_MP3: 'mp3' },
  MsEdgeTTS: class {
    setMetadata = async () => {};
    toStream = toStream;
    close = () => {};
  },
}));

const post = async (body: unknown) => {
  const res = await POST(jsonRequest(body));
  return { status: res.status, json: await res.json() };
};

describe('POST /api/tts', () => {
  let fetchMock: ReturnType<typeof stubFetch>;
  beforeEach(() => {
    vi.resetAllMocks();
    stubCleanEnv();
    fetchMock = stubFetch();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects empty text, unknown engines, and malformed bodies', async () => {
    expect(await post({ text: '  ' })).toMatchObject({ status: 400, json: { error: /empty/ } });
    expect((await post({ text: 'Hi', provider: 'zzz' })).status).toBe(400);
    expect((await post(undefined)).status).toBe(500);
  });

  it.each([
    ['elevenlabs', /ElevenLabs API key/],
    ['openai', /OpenAI API key/],
  ])('asks for a key when %s has none', async (provider, message) => {
    const { status, json } = await post({ text: 'Hi', provider });
    expect(status).toBe(400);
    expect(json.error).toMatch(message);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('turns ElevenLabs character timings into words', async () => {
    const characters = [...'Hi  big world'];
    fetchMock.mockResolvedValue(
      Response.json({
        audio_base64: 'QUJD',
        alignment: {
          characters,
          character_start_times_seconds: characters.map((_, i) => i / 10),
          character_end_times_seconds: characters.map((_, i) => (i + 1) / 10),
        },
      })
    );
    const { status, json } = await post({
      text: 'Hi  big world',
      provider: 'elevenlabs',
      elevenlabsKey: 'test-key',
      elevenlabsVoiceId: 'voice1',
    });
    expect(status).toBe(200);
    expect(json).toEqual({
      audioDataUrl: 'data:audio/mpeg;base64,QUJD',
      durationMs: 1300 + 260,
      words: [
        { word: 'Hi', startMs: 0, endMs: 200 },
        { word: 'big', startMs: 400, endMs: 700 },
        { word: 'world', startMs: 800, endMs: 1300 },
      ],
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/voice1/with-timestamps');
    expect(init.headers).toMatchObject({ 'xi-api-key': 'test-key' });
  });

  it('returns OpenAI audio with estimated words', async () => {
    fetchMock.mockResolvedValue(new Response('ABC'));
    const { status, json } = await post({ text: 'Hi there', provider: 'openai', openaiKey: 'k' });
    expect(status).toBe(200);
    expect(json.audioDataUrl).toBe('data:audio/mpeg;base64,QUJD');
    expect(json.words.map((w: { word: string }) => w.word)).toEqual(['Hi', 'there']);
  });

  it.each(['elevenlabs', 'openai'])('passes on %s errors', async (provider) => {
    fetchMock.mockResolvedValue(new Response('quota exceeded', { status: 429 }));
    const { status, json } = await post({
      text: 'Hi',
      provider,
      openaiKey: 'k',
      elevenlabsKey: 'k',
    });
    expect(status).toBe(429);
    expect(json.error).toMatch(/quota exceeded/);
  });

  it('estimates words when Edge-TTS sends no word boundaries', async () => {
    toStream.mockReturnValue({
      audioStream: Readable.from([Buffer.alloc(18000)]),
      metadataStream: Readable.from([]),
    });
    const { status, json } = await post({ text: 'Hello brave world' });
    expect(status).toBe(200);
    expect(json.durationMs).toBe(3000);
    expect(json.words.map((w: { word: string }) => w.word)).toEqual(['Hello', 'brave', 'world']);
    expect(json.words.at(-1).endMs).toBeLessThanOrEqual(3000);
  });

  it('passes on Edge-TTS errors with their status', async () => {
    expect((await post({ text: 'Hi', voice: 'not a voice' })).status).toBe(400);
  });

  describe('offline engines', () => {
    const result = { audioDataUrl: 'data:audio/wav;base64,QUJD', durationMs: 900, words: [] };
    let cwd: string;
    beforeEach(() => {
      cwd = mkdtempSync(path.join(os.tmpdir(), 'tts-route-'));
      mkdirSync(path.join(cwd, 'out', 'voice-samples'), { recursive: true });
      writeFileSync(path.join(cwd, 'out', 'voice-samples', 'me.wav'), 'x');
      writeFileSync(path.join(cwd, 'secret.wav'), 'x');
      vi.spyOn(process, 'cwd').mockReturnValue(cwd);
      runWorker.mockResolvedValue({ stdout: JSON.stringify(result), stderr: '' });
    });
    afterEach(() => rmSync(cwd, { recursive: true }));

    it('runs Kokoro through the Python worker', async () => {
      const { json } = await post({ text: '--help', provider: 'kokoro', voice: 'af_sky' });
      expect(json).toEqual(result);
      const [bin, args] = runWorker.mock.calls[0];
      expect(bin).toBe('python3');
      // Joined with "=" so text that starts with a dash is not read as an option.
      expect(args.slice(1)).toEqual(['--provider', 'kokoro', '--voice=af_sky', '--text=--help']);
    });

    it('gives the worker the full path of a saved voice sample', async () => {
      const samplePath = 'out/voice-samples/me.wav';
      const { status } = await post({ text: 'Hi', provider: 'clone-local', samplePath });
      expect(status).toBe(200);
      expect(runWorker.mock.calls[0][1]).toContain(`--sample=${path.join(cwd, samplePath)}`);
    });

    it.each(['../secret.wav', 'out/voice-samples/../../secret.wav', '/etc/passwd', undefined])(
      'refuses the sample path %s',
      async (samplePath) => {
        const { status } = await post({ text: 'Hi', provider: 'clone-local', samplePath });
        expect(status).toBe(400);
        expect(runWorker).not.toHaveBeenCalled();
      }
    );

    it.each(['kokoro', 'clone-local'])('blocks %s on Vercel', async (provider) => {
      vi.stubEnv('VERCEL', '1');
      const { status, json } = await post({ text: 'Hi', provider });
      expect(status).toBe(400);
      expect(json.error).toMatch(/local install/);
      expect(runWorker).not.toHaveBeenCalled();
    });

    it.each([
      [{ code: 'ENOENT' }, /needs Python/],
      [{ stderr: 'RuntimeError: Offline Kokoro-82M not installed. Run' }, /pip install kokoro/],
      [{ killed: true, stderr: '' }, /timed out/],
      [{ stderr: 'Traceback\nValueError: bad voice\n' }, /failed: ValueError: bad voice/],
    ])('explains worker failure %j', async (failure, message) => {
      runWorker.mockRejectedValue(Object.assign(new Error('Command failed'), failure));
      const { status, json } = await post({ text: 'Hi', provider: 'kokoro' });
      expect(status).toBe(500);
      expect(json.error).toMatch(message);
    });
  });
});
