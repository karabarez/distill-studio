import { Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { synthesizeEdgeTts } from '@/lib/edgeTts';

const { setMetadata, toStream, close } = vi.hoisted(() => ({
  setMetadata: vi.fn(),
  toStream: vi.fn(),
  close: vi.fn(),
}));

vi.mock('msedge-tts', () => ({
  OUTPUT_FORMAT: { AUDIO_24KHZ_48KBITRATE_MONO_MP3: 'audio-24khz-48kbitrate-mono-mp3' },
  MsEdgeTTS: class {
    setMetadata = setMetadata;
    toStream = toStream;
    close = close;
  },
}));

const VOICE = 'en-US-AndrewNeural';
const audioOnly = () => ({
  audioStream: Readable.from([Buffer.alloc(9000), Buffer.alloc(9000)]),
  metadataStream: Readable.from([]),
});
const dropped = () => ({
  audioStream: new Readable({
    read() {
      this.destroy(new Error('Stream closed'));
    },
  }),
  metadataStream: null,
});
const handshakeError = (statusCode: number) =>
  Object.assign(new Error('Edge TTS WebSocket error'), { cause: { statusCode } });

describe('synthesizeEdgeTts', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setMetadata.mockResolvedValue(undefined);
  });

  it('falls back to estimated words when the service sends no boundaries', async () => {
    toStream.mockImplementation(audioOnly);
    const result = await synthesizeEdgeTts('Rock & roll forever', VOICE);
    expect(toStream).toHaveBeenCalledWith('Rock &amp; roll forever');
    expect(result.audio).toHaveLength(18000);
    expect(result.durationMs).toBe(3000);
    expect(result.words.map((w) => w.word)).toEqual(['Rock', '&', 'roll', 'forever']);
  });

  it('retries dropped connections and closes every socket', async () => {
    toStream.mockImplementationOnce(dropped).mockImplementation(audioOnly);
    await expect(synthesizeEdgeTts('Hello', VOICE)).resolves.toMatchObject({ durationMs: 3000 });
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('gives up after six failed attempts and suggests another voice', async () => {
    toStream.mockImplementation(dropped);
    await expect(synthesizeEdgeTts('Hello', VOICE)).rejects.toMatchObject({
      status: 502,
      message: expect.stringContaining('pick another Edge voice'),
    });
    expect(toStream).toHaveBeenCalledTimes(6);
  });

  it.each([
    [429, 429],
    [403, 503],
  ])('explains an HTTP %d block without retrying', async (upstream, status) => {
    setMetadata.mockRejectedValue(handshakeError(upstream));
    await expect(synthesizeEdgeTts('Hello', VOICE)).rejects.toMatchObject({
      status,
      message: expect.stringMatching(/rate-limiting.*ElevenLabs or OpenAI.*locally/),
    });
    expect(setMetadata).toHaveBeenCalledTimes(1);
  });

  it('rejects unusable input before connecting', async () => {
    await expect(synthesizeEdgeTts('Hello', 'x"/><evil')).rejects.toMatchObject({ status: 400 });
    await expect(synthesizeEdgeTts('...', VOICE)).rejects.toMatchObject({ status: 400 });
    expect(setMetadata).not.toHaveBeenCalled();
  });
});
