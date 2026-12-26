import { describe, expect, it } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '../categories';
import { ProjectBeat, TransitionType } from '../types';
import {
  AUTO_TRANSITION_CYCLE,
  clamp,
  computeTimeline,
  cueWord,
  easeInOutCubic,
  easeOutCubic,
  easeOutExpo,
  estimateWordTimestamps,
  findWordOffsetMs,
  formatDuration,
  generateSrtSubtitles,
  generateYouTubeChapters,
  interpolate,
  normWord,
  quantizePrimitiveFrame,
  resolveBeatTransition,
  resolveMotionStyle,
  spring,
} from '../motion';

describe('motion math primitives', () => {
  it('clamps values within bounds', () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(4, 0, 10)).toBe(4);
  });

  it('interpolates with clamping, extending, and easing', () => {
    expect(interpolate(5, [0, 10], [100, 200])).toBe(150);
    expect(interpolate(-5, [0, 10], [100, 200])).toBe(100);
    expect(interpolate(15, [0, 10], [100, 200])).toBe(200);
    expect(
      interpolate(15, [0, 10], [100, 200], { extrapolateRight: 'extend' })
    ).toBe(250);
    expect(interpolate(5, [5, 5], [10, 99])).toBe(99);
    expect(interpolate(5, [0, 10], [0, 1], { easing: easeOutCubic })).toBeCloseTo(0.875, 4);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 4);
    expect(easeOutExpo(0)).toBe(0);
    expect(easeOutExpo(1)).toBe(1);
  });

  it('computes damped harmonic springs deterministically', () => {
    expect(spring({ frame: 0, fps: 30 })).toBe(0);
    expect(spring({ frame: -4, fps: 30 })).toBe(0);

    const mid = spring({ frame: 10, fps: 30, damping: 16, stiffness: 170 });
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(1.2);

    const settled = spring({ frame: 90, fps: 30, damping: 16, stiffness: 170 });
    expect(settled).toBe(1);

    // Overdamped spring should settle monotonically without overshooting 1
    const overdamped = spring({ frame: 12, fps: 30, damping: 40, stiffness: 100 });
    expect(overdamped).toBeGreaterThan(0);
    expect(overdamped).toBeLessThanOrEqual(1);
  });
});

describe('word timestamps & timeline computation', () => {
  it('normalizes punctuation cleanly and locates multi-word phrases', () => {
    expect(normWord("Today's!")).toBe('todays');
    const est = estimateWordTimestamps('Hello world, quantum locks are coming soon.');
    expect(est.words.length).toBe(7);
    expect(est.durationMs).toBeGreaterThan(2200);

    const off = findWordOffsetMs(est.words, 'quantum locks', 0, -1);
    expect(off).toBeGreaterThan(0);
    expect(findWordOffsetMs(est.words, 'missing phrase', 0, 999)).toBe(999);
  });

  it('handles empty scripts gracefully', () => {
    const empty = estimateWordTimestamps('   ');
    expect(empty.words).toEqual([]);
    expect(empty.durationMs).toBe(2500);
  });

  it('computes contiguous non-overlapping timeline spans and exports chapters & SRT', () => {
    const project = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
    const tl = computeTimeline(project.beats, project.fps);

    expect(tl.spans.length).toBe(project.beats.length);
    expect(tl.totalFrames).toBeGreaterThan(60);
    expect(tl.allWords.length).toBeGreaterThan(20);

    for (let i = 1; i < tl.spans.length; i++) {
      expect(tl.spans[i].startMs).toBe(tl.spans[i - 1].endMs);
      expect(tl.spans[i].startFrame).toBeGreaterThanOrEqual(tl.spans[i - 1].startFrame);
    }

    const chapters = generateYouTubeChapters(project);
    expect(chapters.startsWith('00:00 ')).toBe(true);
    expect(chapters.split('\n').length).toBe(project.beats.length);

    const srt = generateSrtSubtitles(project);
    expect(srt).toContain('1\n00:00:');
    expect(srt).toContain(' --> ');
  });
});

const makeBeat = (overrides: Partial<ProjectBeat> = {}): ProjectBeat => ({
  id: 'b1',
  chapter: 'One',
  script: 'Two words',
  pauseAfterMs: 500,
  words: [],
  primitive: 'KineticStamp',
  props: {},
  camera: [],
  actions: [],
  ...overrides,
});

describe('findWordOffsetMs with timeline words', () => {
  const words = [
    { word: 'Early', startMs: 5000, endMs: 5300 },
    { word: 'signal,', startMs: 5400, endMs: 5800 },
    { word: 'signal', startMs: 6400, endMs: 6800 },
  ];

  it('returns offsets relative to the start of the beat', () => {
    expect(findWordOffsetMs(words, 'signal', 5000)).toBe(400);
    expect(findWordOffsetMs(words, 'signal signal', 5000)).toBe(400);
  });

  it('never returns a negative offset', () => {
    expect(findWordOffsetMs(words, 'early', 9000)).toBe(0);
  });

  it('uses the fallback for empty, punctuation-only, and overlong phrases', () => {
    expect(findWordOffsetMs(words, '', 0, 7)).toBe(7);
    expect(findWordOffsetMs(words, '?!', 0, 7)).toBe(7);
    expect(findWordOffsetMs(words, 'early signal signal extra', 0, 7)).toBe(7);
  });
});

describe('computeTimeline with recorded narration', () => {
  const words = [
    { word: 'Two', startMs: 100, endMs: 400 },
    { word: 'words', startMs: 500, endMs: 2000 },
  ];

  it('uses the audio length and shifts words onto the global timeline', () => {
    const beats = [
      makeBeat({ words, audioDurationMs: 4000 }),
      makeBeat({ id: 'b2', words, audioDurationMs: 3000, pauseAfterMs: 0 }),
    ];
    const { spans, allWords, totalMs, totalFrames } = computeTimeline(beats, 30);
    expect(spans[0]).toMatchObject({ startMs: 0, audioEndMs: 4000, endMs: 4500 });
    // Pauses are never shorter than 200ms.
    expect(spans[1]).toMatchObject({ startMs: 4500, audioEndMs: 7500, endMs: 7700 });
    expect(spans[1].startFrame).toBe(135);
    expect(allWords[2]).toEqual({ word: 'Two', startMs: 4600, endMs: 4900 });
    expect([totalMs, totalFrames]).toEqual([7700, 231]);
  });

  it('never cuts off words that run past the reported audio length', () => {
    const { spans } = computeTimeline([makeBeat({ words, audioDurationMs: 1000 })], 30);
    expect(spans[0].audioEndMs).toBe(2220);
  });
});

describe('transitions and motion style', () => {
  const all: Exclude<TransitionType, 'auto'>[] = [
    'whip-left',
    'whip-right',
    'zoom-through',
    'slide-up',
    'wipe-push',
    'cut',
  ];

  it.each(all)('honors %s on a beat and as the project default', (transition) => {
    expect(resolveBeatTransition(makeBeat({ transition }), 1, 'auto')).toBe(transition);
    expect(resolveBeatTransition(makeBeat({ transition: 'auto' }), 1, transition)).toBe(transition);
    expect(resolveBeatTransition(makeBeat(), 1, transition)).toBe(transition);
  });

  it('cycles automatic transitions without repeating consecutively', () => {
    const picked = [1, 2, 3, 4, 5, 6].map((i) => resolveBeatTransition(makeBeat(), i, 'auto'));
    expect(picked).toEqual([...AUTO_TRANSITION_CYCLE, AUTO_TRANSITION_CYCLE[0]]);
    expect(AUTO_TRANSITION_CYCLE).toContain(resolveBeatTransition(makeBeat(), 0, 'auto'));
  });

  it('defaults stepped motion to the editorial paper style only', () => {
    const project = CATEGORY_BLUEPRINTS.tech.createStarterProject();
    const style = (stylePack: typeof project.stylePack) =>
      resolveMotionStyle({ ...project, stylePack, motionStyle: undefined });
    expect(style('editorial-paper')).toEqual({
      steppedMotion: true,
      paperGrain: true,
      defaultTransition: 'auto',
    });
    expect(style('fast-tech').steppedMotion).toBe(false);
  });
});

describe('quantizePrimitiveFrame', () => {
  it.each([
    [24, [0, 0, 2, 2, 4, 4]],
    [30, [0, 0, 0, 3, 3, 5]],
    [60, [0, 0, 0, 0, 0, 5]],
  ])('holds frames at 12fps when playing at %dfps', (fps, expected) => {
    expect([0, 1, 2, 3, 4, 5].map((f) => quantizePrimitiveFrame(f, fps, true))).toEqual(expected);
    const oneSecond = Array.from({ length: fps }, (_, f) => quantizePrimitiveFrame(f, fps, true));
    expect(new Set(oneSecond).size).toBe(12);
  });

  it('leaves frames alone when stepping is off', () => {
    expect(quantizePrimitiveFrame(7, 30, false)).toBe(7);
  });
});

describe('words in other languages', () => {
  it.each([
    ['¿tráfico?', 'tráfico'],
    ['¡Niño!', 'niño'],
    ['ACCIÓN,', 'acción'],
    ['«pingüino»', 'pingüino'],
    ['accio\u0301n', 'acción'], // Accent typed as a separate character
    ['हिन्दी।', 'हिन्दी'],
    ['¿?', ''],
  ])('normalizes %s to %s', (word, expected) => {
    expect(normWord(word)).toBe(expected);
  });

  it('keeps accents, so different Spanish words stay different', () => {
    expect(normWord('año')).not.toBe(normWord('ano'));
  });

  it('tells Hindi words apart by their vowel signs', () => {
    expect(normWord('की')).not.toBe(normWord('के'));
  });

  it('strips punctuation from cue words but keeps case, accents, and hyphens', () => {
    expect(['¡Niño!', "Today's", 'e-mail,', 'सड़क।'].map(cueWord)).toEqual([
      'Niño',
      "Today's",
      'e-mail',
      'सड़क'.normalize('NFC'),
    ]);
  });

  it('finds accented words and phrases', () => {
    const { words } = estimateWordTimestamps('¿Por qué hay tráfico? Un niño inicia la acción.');
    const at = (phrase: string) => findWordOffsetMs(words, phrase, 0, -1);
    expect(at('tráfico')).toBe(words[3].startMs);
    expect(at('Niño')).toBe(words[5].startMs);
    expect(at('acción')).toBe(words[8].startMs);
    expect(at('¿por qué')).toBe(words[0].startMs);
    expect(at('nino')).toBe(-1);
  });

  it('pauses after a Hindi sentence', () => {
    const gap = (script: string) => {
      const [a, b] = estimateWordTimestamps(script).words;
      return b.startMs - a.endMs;
    };
    expect(gap('रुको। देखो')).toBe(gap('Stop. Look'));
  });
});

it('formats durations the way YouTube does', () => {
  expect([0, 9_400, 59_600, 384_000, 3_723_000].map(formatDuration)).toEqual([
    '0:00',
    '0:09',
    '1:00',
    '6:24',
    '1:02:03',
  ]);
});
