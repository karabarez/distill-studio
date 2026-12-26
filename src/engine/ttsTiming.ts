import { estimateWordTimestamps } from './motion';
import { WordTimestamp } from './types';

/** Edge-TTS reports offsets and durations in 100-nanosecond ticks. */
const TICKS_PER_MS = 10_000;
/** Breathing room kept after the last spoken word. */
const TAIL_MS = 240;

export interface WordBoundary {
  text: string;
  offsetTicks: number;
  durationTicks: number;
}

export interface SpeechTiming {
  durationMs: number;
  words: WordTimestamp[];
}

export function escapeXml(text: string): string {
  return text
    // Control characters are illegal in XML 1.0 and make the service drop the request.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function unescapeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&(?:apos|#39);/g, "'")
    .replace(/&amp;/g, '&');
}

/** Extracts WordBoundary events from one Edge-TTS `audio.metadata` payload. */
export function parseWordBoundaries(payload: string): WordBoundary[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return [];
  }
  const entries = (parsed as { Metadata?: unknown } | null)?.Metadata;
  if (!Array.isArray(entries)) return [];

  return entries
    .filter((entry) => entry?.Type === 'WordBoundary')
    .map((entry) => ({
      text: String(entry.Data?.text?.Text ?? ''),
      offsetTicks: Number(entry.Data?.Offset),
      durationTicks: Number(entry.Data?.Duration),
    }));
}

/**
 * Converts raw boundaries into ordered, single-word millisecond timestamps.
 * The service groups some phrases into one event ("$3.5 million"); those are split,
 * with time shared by length, so word cues can match each word.
 */
export function normalizeWordBoundaries(boundaries: WordBoundary[]): WordTimestamp[] {
  const words: WordTimestamp[] = [];
  const ordered = boundaries
    .filter(
      (b) =>
        Number.isFinite(b.offsetTicks) &&
        Number.isFinite(b.durationTicks) &&
        b.offsetTicks >= 0 &&
        b.durationTicks >= 0
    )
    .sort((a, b) => a.offsetTicks - b.offsetTicks);

  for (const boundary of ordered) {
    const tokens = unescapeXml(boundary.text).split(/\s+/).filter(Boolean);
    const totalChars = tokens.reduce((sum, token) => sum + token.length, 0);
    const startMs = boundary.offsetTicks / TICKS_PER_MS;
    const spanMs = boundary.durationTicks / TICKS_PER_MS;

    let charsBefore = 0;
    for (const word of tokens) {
      const from = startMs + (charsBefore / totalChars) * spanMs;
      charsBefore += word.length;
      const to = startMs + (charsBefore / totalChars) * spanMs;
      words.push({ word, startMs: Math.round(from), endMs: Math.round(to) });
    }
  }
  return words;
}

/** Playback length of a headerless constant-bitrate MP3 stream. */
export function cbrDurationMs(byteLength: number, bitrateKbps: number): number {
  return Math.round((byteLength * 8) / bitrateKbps);
}

/** Estimated word timestamps, stretched or squeezed to fit audio of a known length. */
export function estimateWordsForAudio(text: string, audioMs: number): WordTimestamp[] {
  const { words } = estimateWordTimestamps(text);
  if (words.length === 0 || audioMs <= 0) return words;

  const scale = audioMs / (words[words.length - 1].endMs + TAIL_MS);
  return words.map((w) => ({
    word: w.word,
    startMs: Math.round(w.startMs * scale),
    endMs: Math.round(w.endMs * scale),
  }));
}

/** Real word timings when the service sent them, otherwise estimates fitted to the audio. */
export function resolveSpeechTiming(
  text: string,
  boundaries: WordBoundary[],
  audioMs: number
): SpeechTiming {
  const words = normalizeWordBoundaries(boundaries);
  if (words.length === 0) {
    return { durationMs: audioMs, words: estimateWordsForAudio(text, audioMs) };
  }
  // The audio ends in most of a second of silence; trim it so beats stay tightly paced.
  return { durationMs: words[words.length - 1].endMs + TAIL_MS, words };
}
