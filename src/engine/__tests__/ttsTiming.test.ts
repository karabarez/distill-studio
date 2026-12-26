import { describe, expect, it } from 'vitest';
import { findWordOffsetMs } from '../motion';
import {
  cbrDurationMs,
  escapeXml,
  normalizeWordBoundaries,
  parseWordBoundaries,
  resolveSpeechTiming,
  unescapeXml,
} from '../ttsTiming';

const boundary = (text: string, startMs: number, durMs: number) => ({
  text,
  offsetTicks: startMs * 10_000,
  durationTicks: durMs * 10_000,
});

describe('XML escaping', () => {
  it('round-trips markup characters without double-decoding', () => {
    const text = `AT&T said "1 < 2" & it's > 0, literally &lt;`;
    expect(escapeXml(text)).not.toMatch(/[<>"']/);
    expect(unescapeXml(escapeXml(text))).toBe(text);
  });

  it('replaces control characters that are illegal in XML', () => {
    expect(escapeXml('a\u0000b\u000Bc\nd')).toBe('a b c\nd');
  });
});

describe('parseWordBoundaries', () => {
  it('keeps only WordBoundary entries', () => {
    const payload = JSON.stringify({
      Metadata: [
        { Type: 'WordBoundary', Data: { Offset: 1000000, Duration: 8375000, text: { Text: 'Hi' } } },
        { Type: 'SessionEnd', Data: { Offset: 20000000 } },
      ],
    });
    expect(parseWordBoundaries(payload)).toEqual([
      { text: 'Hi', offsetTicks: 1000000, durationTicks: 8375000 },
    ]);
  });

  it('returns nothing for malformed payloads', () => {
    for (const payload of ['', '{oops', 'null', '{}', '{"Metadata":{}}']) {
      expect(parseWordBoundaries(payload)).toEqual([]);
    }
  });
});

describe('normalizeWordBoundaries', () => {
  it('converts ticks to ms, decodes entities, and orders by time', () => {
    expect(
      normalizeWordBoundaries([boundary('said', 950, 275), boundary('AT&amp;T', 100, 838)])
    ).toEqual([
      { word: 'AT&T', startMs: 100, endMs: 938 },
      { word: 'said', startMs: 950, endMs: 1225 },
    ]);
  });

  it('splits grouped phrases so word cues can match each word', () => {
    const words = normalizeWordBoundaries([boundary('$3.5 million', 1000, 1100)]);
    expect(words).toEqual([
      { word: '$3.5', startMs: 1000, endMs: 1400 },
      { word: 'million', startMs: 1400, endMs: 2100 },
    ]);
    expect(findWordOffsetMs(words, 'million')).toBe(1400);
  });

  it('drops blank and invalid entries', () => {
    expect(
      normalizeWordBoundaries([boundary(' ', 0, 10), boundary('x', NaN, 10), boundary('y', 5, -1)])
    ).toEqual([]);
  });
});

describe('speech duration', () => {
  it('derives playback length from constant-bitrate audio size', () => {
    expect(cbrDurationMs(18000, 48)).toBe(3000);
  });

  it('uses real boundaries plus a short tail when available', () => {
    const timing = resolveSpeechTiming('Hello', [boundary('Hello', 100, 500)], 1500);
    expect(timing).toEqual({
      durationMs: 840,
      words: [{ word: 'Hello', startMs: 100, endMs: 600 }],
    });
  });

  it.each([900, 3000, 20000])('fits estimated words to %d ms of audio', (audioMs) => {
    const text = 'Captions must never break, even without boundaries.';
    const { durationMs, words } = resolveSpeechTiming(text, [], audioMs);
    expect(durationMs).toBe(audioMs);
    expect(words.map((w) => w.word)).toEqual(text.split(' '));
    words.forEach((w, i) => {
      expect(w.endMs).toBeGreaterThan(w.startMs);
      if (i > 0) expect(w.startMs).toBeGreaterThanOrEqual(words[i - 1].endMs);
    });
    const lastEnd = words[words.length - 1].endMs;
    expect(lastEnd).toBeLessThanOrEqual(audioMs);
    expect(lastEnd).toBeGreaterThan(audioMs * 0.85);
  });
});
