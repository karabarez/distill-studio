import {
  ComputedBeatSpan,
  DistillProject,
  MotionStyle,
  ProjectBeat,
  TransitionType,
  WordTimestamp,
} from './types';

export const AUTO_TRANSITION_CYCLE: Exclude<TransitionType, 'auto'>[] = [
  'whip-left',
  'zoom-through',
  'slide-up',
  'whip-right',
  'wipe-push',
];

export function resolveMotionStyle(project: DistillProject): MotionStyle {
  return {
    steppedMotion:
      project.motionStyle?.steppedMotion ?? project.stylePack === 'editorial-paper',
    paperGrain: project.motionStyle?.paperGrain ?? true,
    defaultTransition: project.motionStyle?.defaultTransition ?? 'auto',
  };
}

export function resolveBeatTransition(
  beat: ProjectBeat,
  beatIndex: number,
  defaultTransition: TransitionType
): Exclude<TransitionType, 'auto'> {
  const chosen =
    beat.transition && beat.transition !== 'auto' ? beat.transition : defaultTransition;
  if (chosen !== 'auto') return chosen;
  return AUTO_TRANSITION_CYCLE[
    (beatIndex - 1 + AUTO_TRANSITION_CYCLE.length) % AUTO_TRANSITION_CYCLE.length
  ];
}

/**
 * Vox-style "motion on twos": quantizes primitive internal frame animation to 12fps
 * while keeping virtual camera pan/zoom & beat-to-beat whip transitions smooth at 30fps.
 */
export function quantizePrimitiveFrame(localFrame: number, fps: number, stepped: boolean): number {
  if (!stepped) return localFrame;
  const stepFps = 12;
  const stepIdx = Math.floor((localFrame / Math.max(1, fps)) * stepFps);
  return Math.round((stepIdx / stepFps) * fps);
}

export const clamp = (val: number, min: number, max: number) =>
  Math.max(min, Math.min(max, val));

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeInOutCubic = (t: number) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutExpo = (t: number) =>
  t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.pow(2, -10 * t);

export function interpolate(
  frame: number,
  inputRange: [number, number],
  outputRange: [number, number],
  options?: {
    extrapolateLeft?: 'clamp' | 'extend';
    extrapolateRight?: 'clamp' | 'extend';
    easing?: (t: number) => number;
  }
): number {
  const [inMin, inMax] = inputRange;
  const [outMin, outMax] = outputRange;
  if (inMax === inMin) return outMax;

  let t = (frame - inMin) / (inMax - inMin);
  if ((options?.extrapolateLeft ?? 'clamp') === 'clamp' && t < 0) t = 0;
  if ((options?.extrapolateRight ?? 'clamp') === 'clamp' && t > 1) t = 1;
  if (options?.easing) {
    t = options.easing(clamp(t, 0, 1));
  }
  return outMin + (outMax - outMin) * t;
}

/**
 * Pure MIT analytical damped harmonic spring (0 -> 1).
 * Mirrors modern spring motion physics with zero external dependencies.
 */
export function spring(params: {
  frame: number;
  fps: number;
  damping?: number;
  stiffness?: number;
  mass?: number;
}): number {
  const { frame, fps, damping = 16, stiffness = 170, mass = 1 } = params;
  if (frame <= 0) return 0;
  const t = frame / fps;
  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  let value: number;
  if (zeta < 1) {
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    value =
      1 -
      Math.exp(-zeta * omega0 * t) *
        (Math.cos(omegaD * t) + (zeta * omega0 / omegaD) * Math.sin(omegaD * t));
  } else {
    value = 1 - Math.exp(-omega0 * t) * (1 + omega0 * t);
  }
  return Math.abs(1 - value) < 0.001 && t > 0.25 ? 1 : value;
}

// Marks (\p{M}) include the vowel signs that Hindi words can't be told apart without.
export const normWord = (w: string) =>
  w.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** A spoken word without its punctuation, for naming cues. Keeps case, apostrophes, and hyphens. */
export const cueWord = (w: string) => w.normalize('NFC').replace(/[^\p{L}\p{M}\p{N}'-]/gu, '');

export function estimateWordTimestamps(
  script: string,
  wpm = 152
): { words: WordTimestamp[]; durationMs: number } {
  const rawTokens = script
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (rawTokens.length === 0) {
    return { words: [], durationMs: 2500 };
  }

  const msPerWordBase = Math.round(60000 / wpm);
  let cursor = 140;
  const words: WordTimestamp[] = [];

  for (const token of rawTokens) {
    const cleanLen = Math.max(2, normWord(token).length);
    const dur = Math.round(msPerWordBase * (0.68 + Math.min(cleanLen, 10) * 0.06));
    words.push({
      word: token,
      startMs: cursor,
      endMs: cursor + dur,
    });
    const extraPause = /[.?!।]$/.test(token)
      ? 260
      : /[,;:—]$/.test(token)
        ? 140
        : 35;
    cursor += dur + extraPause;
  }

  return { words, durationMs: Math.max(2200, cursor + 220) };
}

export function findWordOffsetMs(
  words: WordTimestamp[],
  phrase: string,
  beatStartMs = 0,
  fallbackMs = 0
): number {
  const tokens = phrase
    .split(/\s+/)
    .map(normWord)
    .filter(Boolean);
  if (tokens.length === 0) return fallbackMs;

  for (let i = 0; i <= words.length - tokens.length; i++) {
    let ok = true;
    for (let j = 0; j < tokens.length; j++) {
      if (normWord(words[i + j].word) !== tokens[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return Math.max(0, words[i].startMs - beatStartMs);
    }
  }
  return fallbackMs;
}

export function computeTimeline(
  beats: ProjectBeat[],
  fps: number
): { spans: ComputedBeatSpan[]; allWords: WordTimestamp[]; totalMs: number; totalFrames: number } {
  let cursorMs = 0;
  const spans: ComputedBeatSpan[] = [];
  const allWords: WordTimestamp[] = [];

  beats.forEach((beat, index) => {
    const hasRealWords = beat.words && beat.words.length > 0;
    const est = estimateWordTimestamps(beat.script);
    const localWords = hasRealWords ? beat.words : est.words;
    const lastWordEnd =
      localWords.length > 0 ? localWords[localWords.length - 1].endMs + 220 : 2500;
    const audioDurMs = Math.max(beat.audioDurationMs ?? 0, lastWordEnd, 1800);
    const pauseMs = Math.max(200, beat.pauseAfterMs ?? 650);

    const startMs = cursorMs;
    const audioEndMs = startMs + audioDurMs;
    const endMs = audioEndMs + pauseMs;

    const shiftedWords: WordTimestamp[] = localWords.map((w) => ({
      word: w.word,
      startMs: w.startMs + startMs,
      endMs: w.endMs + startMs,
    }));

    allWords.push(...shiftedWords);
    const startFrame = Math.round((startMs / 1000) * fps);
    const endFrame = Math.round((endMs / 1000) * fps);
    spans.push({
      beat,
      index,
      startMs,
      audioEndMs,
      endMs,
      startFrame,
      durationFrames: Math.max(15, endFrame - startFrame),
      words: shiftedWords,
    });

    cursorMs = endMs;
  });

  const totalFrames = Math.max(60, Math.ceil((cursorMs / 1000) * fps));
  return { spans, allWords, totalMs: cursorMs, totalFrames };
}

/** 384000 -> "6:24", the way YouTube shows it */
export function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const [h, m, s] = [Math.floor(totalSec / 3600), Math.floor(totalSec / 60) % 60, totalSec % 60];
  const seconds = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${seconds}` : `${m}:${seconds}`;
}

export function generateYouTubeChapters(project: DistillProject): string {
  const { spans } = computeTimeline(project.beats, project.fps);
  return spans
    .map((s) => {
      const totalSec = Math.floor(s.startMs / 1000);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      return `${mins}:${secs} ${s.beat.chapter || `Part ${s.index + 1}`}`;
    })
    .join('\n');
}

export function generateSrtSubtitles(project: DistillProject): string {
  const { allWords } = computeTimeline(project.beats, project.fps);
  const fmt = (ms: number) => {
    const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
    const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
    const rem = String(Math.floor(ms % 1000)).padStart(3, '0');
    return `${h}:${m}:${s},${rem}`;
  };

  const lines: string[] = [];
  let idx = 1;
  for (let i = 0; i < allWords.length; i += 7) {
    const chunk = allWords.slice(i, i + 7);
    if (chunk.length === 0) continue;
    lines.push(
      `${idx}\n${fmt(chunk[0].startMs)} --> ${fmt(chunk[chunk.length - 1].endMs)}\n${chunk
        .map((w) => w.word)
        .join(' ')}\n`
    );
    idx++;
  }
  return lines.join('\n');
}
