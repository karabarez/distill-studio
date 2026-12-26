import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import {
  cbrDurationMs,
  escapeXml,
  parseWordBoundaries,
  resolveSpeechTiming,
  SpeechTiming,
  WordBoundary,
} from '@/engine/ttsTiming';

const BITRATE_KBPS = 48;
const MAX_ATTEMPTS = 6;
const RETRY_DELAY_MS = 250;
/** No new attempt starts after this long, so slow failures cannot stack up. */
const RETRY_BUDGET_MS = 30_000;
const VOICE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]+)+Neural$/;

const ALTERNATIVES =
  'switch Voice Engine to ElevenLabs or OpenAI (BYO key) in AI / Export settings, or run DistillStudio locally with `npm run dev`';

export class EdgeTtsError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'EdgeTtsError';
  }
}

/** HTTP status of a rejected WebSocket handshake, if that is what failed. */
function handshakeStatus(err: unknown): number | undefined {
  const cause = err instanceof Error ? (err.cause as { statusCode?: unknown } | undefined) : undefined;
  return typeof cause?.statusCode === 'number' ? cause.statusCode : undefined;
}

const isBlocked = (status: number | undefined) => status === 403 || status === 429;

function toEdgeTtsError(err: unknown, voice: string): EdgeTtsError {
  const status = handshakeStatus(err);
  if (isBlocked(status)) {
    return new EdgeTtsError(
      `Microsoft Edge-TTS is rate-limiting or blocking this server's IP (HTTP ${status}). This is common on shared serverless IPs. Try again in a few minutes, ${ALTERNATIVES}.`,
      status === 429 ? 429 : 503
    );
  }
  const detail = err instanceof Error ? err.message : String(err);
  return new EdgeTtsError(
    `Edge-TTS could not synthesize this narration with "${voice}". Microsoft sometimes overloads individual voices, so retry or pick another Edge voice in AI / Export settings. If every voice fails, check your connection, ${ALTERNATIVES}. (${detail})`,
    502
  );
}

async function synthesizeOnce(text: string, voice: string) {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 10_000, synthesisTimeoutMs: 20_000 });
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: true,
    });
    const { audioStream, metadataStream } = tts.toStream(escapeXml(text));

    const boundaries: WordBoundary[] = [];
    metadataStream?.on('data', (chunk: Buffer) => {
      boundaries.push(...parseWordBoundaries(chunk.toString()));
    });

    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) chunks.push(chunk);
    const audio = Buffer.concat(chunks);
    if (audio.length === 0) throw new Error('The service returned no audio.');
    return { audio, boundaries };
  } finally {
    tts.close();
  }
}

/** Free Microsoft Edge neural TTS in pure Node: no API key and no Python. */
export async function synthesizeEdgeTts(
  text: string,
  voice: string
): Promise<SpeechTiming & { audio: Buffer }> {
  if (!VOICE_PATTERN.test(voice)) {
    throw new EdgeTtsError(
      `"${voice}" is not a valid Edge-TTS voice. Use a name like en-US-AndrewNeural.`,
      400
    );
  }
  if (!/[\p{L}\p{N}]/u.test(text)) {
    throw new EdgeTtsError('Narration needs at least one letter or number to speak.', 400);
  }

  const startedAt = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      const { audio, boundaries } = await synthesizeOnce(text, voice);
      const audioMs = cbrDurationMs(audio.length, BITRATE_KBPS);
      return { audio, ...resolveSpeechTiming(text, boundaries, audioMs) };
    } catch (err) {
      // The service resets valid requests when a voice is overloaded, so retry unless blocked.
      const outOfRetries =
        attempt >= MAX_ATTEMPTS || Date.now() - startedAt > RETRY_BUDGET_MS;
      if (outOfRetries || isBlocked(handshakeStatus(err))) {
        throw toEdgeTtsError(err, voice);
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}
