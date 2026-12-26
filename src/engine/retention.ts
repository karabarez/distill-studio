import { computeTimeline, cueWord, findWordOffsetMs, normWord } from './motion';
import { DistillProject, ProjectBeat, WordTimestamp } from './types';

export interface RetentionIssue {
  id: string;
  beatId: string;
  severity: 'high' | 'medium';
  startMs: number;
  endMs: number;
  gapSec: number;
  message: string;
}

export interface HeatmapSegment {
  startMs: number;
  endMs: number;
  status: 'good' | 'warn' | 'dead';
  beatId: string;
}

export interface RetentionReport {
  score: number;
  maxStaticSec: number;
  avgEventIntervalSec: number;
  issues: RetentionIssue[];
  segments: HeatmapSegment[];
}

export const CATEGORY_MAX_STATIC_MS: Record<DistillProject['category'], number> = {
  finance: 3800,
  tech: 3000,
  science: 3800,
  history: 4300,
  psychology: 3500,
};

/** The analyzer ignores events this close to the start of a beat. */
export const MIN_EVENT_MS = 350;

export function analyzeRetention(project: DistillProject): RetentionReport {
  const { spans, totalMs } = computeTimeline(project.beats, project.fps);
  const maxStaticMs = CATEGORY_MAX_STATIC_MS[project.category] ?? 3800;

  const events: { ms: number; beatId: string }[] = [];
  for (const s of spans) {
    events.push({ ms: s.startMs, beatId: s.beat.id });
    for (const c of s.beat.camera) {
      const off =
        c.atWord !== undefined
          ? findWordOffsetMs(s.words, c.atWord, s.startMs, c.atMs ?? 0)
          : c.atMs ?? 0;
      if (off > MIN_EVENT_MS) events.push({ ms: s.startMs + off, beatId: s.beat.id });
    }
    for (const a of s.beat.actions) {
      const off = findWordOffsetMs(s.words, a.atWord, s.startMs, -1);
      if (off > MIN_EVENT_MS) events.push({ ms: s.startMs + off, beatId: s.beat.id });
    }
  }
  events.sort((a, b) => a.ms - b.ms);

  const deduped: { ms: number; beatId: string }[] = [];
  for (const ev of events) {
    if (deduped.length === 0 || ev.ms - deduped[deduped.length - 1].ms > 600) {
      deduped.push(ev);
    }
  }

  const issues: RetentionIssue[] = [];
  const segments: HeatmapSegment[] = [];

  for (let i = 0; i < deduped.length; i++) {
    const startMs = deduped[i].ms;
    const endMs = i + 1 < deduped.length ? deduped[i + 1].ms : totalMs;
    const gap = endMs - startMs;
    const status: HeatmapSegment['status'] =
      gap > maxStaticMs + 1200 ? 'dead' : gap > maxStaticMs ? 'warn' : 'good';

    segments.push({ startMs, endMs, status, beatId: deduped[i].beatId });

    if (gap > maxStaticMs) {
      issues.push({
        id: `gap-${i}`,
        beatId: deduped[i].beatId,
        severity: gap > maxStaticMs + 1500 ? 'high' : 'medium',
        startMs,
        endMs,
        gapSec: Number((gap / 1000).toFixed(1)),
        message:
          startMs < 8000
            ? `Hook slows down for ${(gap / 1000).toFixed(1)}s in the critical first 8s — add a camera push or callout.`
            : `${(gap / 1000).toFixed(1)}s static stretch with no motion event (target ≤ ${(
                maxStaticMs / 1000
              ).toFixed(1)}s).`,
      });
    }
  }

  const penalty = issues.reduce((acc, it) => acc + (it.severity === 'high' ? 11 : 5), 0);
  const score = Math.max(25, Math.min(100, 100 - penalty));
  const avgEventIntervalSec =
    deduped.length > 0 ? Number((totalMs / 1000 / deduped.length).toFixed(1)) : 0;

  return {
    score,
    maxStaticSec: maxStaticMs / 1000,
    avgEventIntervalSec,
    issues,
    segments,
  };
}

/** Words an event can attach to: cues fire on a word's first use, so later repeats don't count. */
export function anchorWords(words: WordTimestamp[]): WordTimestamp[] {
  return words.filter(
    (w) =>
      normWord(w.word).length >= 4 &&
      w.startMs > MIN_EVENT_MS &&
      findWordOffsetMs(words, w.word, 0, -1) === w.startMs
  );
}

/**
 * Picks the words where new events would break up every stretch longer than `maxStaticMs`.
 * Times are relative to the start of the beat. Returns nothing once the gaps are filled.
 */
export function findGapAnchors(
  beat: ProjectBeat,
  words: WordTimestamp[],
  endMs: number,
  maxStaticMs: number
): WordTimestamp[] {
  const anchors = anchorWords(words);
  const eventTimes = [
    0,
    ...beat.camera.map((c) =>
      c.atWord ? findWordOffsetMs(words, c.atWord, 0, c.atMs ?? 0) : (c.atMs ?? 0)
    ),
    ...beat.actions.map((a) => findWordOffsetMs(words, a.atWord)),
  ];

  const picked: WordTimestamp[] = [];
  let previous = 0;
  while (endMs - previous > maxStaticMs) {
    const from = previous;
    const next = Math.min(endMs, ...eventTimes.filter((ms) => ms > from));
    if (next - from > maxStaticMs) {
      // The analyzer merges events under 600ms apart, so keep clear of both neighbors.
      const inGap = anchors.filter((w) => w.startMs > from + 700 && w.startMs < next - 700);
      const anchor = inGap.filter((w) => w.startMs <= from + maxStaticMs).at(-1) ?? inGap[0];
      if (anchor) {
        picked.push(anchor);
        previous = anchor.startMs;
        continue;
      }
    }
    previous = next;
  }
  return picked;
}

/**
 * 1-Click Auto-Fix: injects subtle camera push-ins and word-anchored callout actions inside
 * every static stretch exceeding the category pacing threshold. Running it again adds nothing.
 */
export function autoFixRetention(project: DistillProject): DistillProject {
  const { spans } = computeTimeline(project.beats, project.fps);
  const maxStaticMs = CATEGORY_MAX_STATIC_MS[project.category] ?? 3800;
  const stamp = Date.now();

  const beats = spans.map(({ beat, index, startMs, endMs, words }) => {
    const localWords = words.map((w) => ({
      word: w.word,
      startMs: w.startMs - startMs,
      endMs: w.endMs - startMs,
    }));
    const camera = [...beat.camera];
    const actions = [...beat.actions];
    findGapAnchors(beat, localWords, endMs - startMs, maxStaticMs).forEach((anchor, n) => {
      const atWord = cueWord(anchor.word);
      if (n % 2 === 0) {
        camera.push({
          id: `auto-cam-${stamp}-${index}-${n}`,
          atWord,
          x: n % 4 === 0 ? 18 : -18,
          y: -10,
          zoom: 1.07,
        });
      } else {
        actions.push({
          id: `auto-act-${stamp}-${index}-${n}`,
          atWord,
          label: `Pulse on "${atWord}"`,
          type: 'callout',
          calloutText: atWord.toUpperCase(),
          sfx: 'tick',
        });
      }
    });
    return { ...beat, camera, actions };
  });

  return { ...project, beats, updatedAt: new Date().toISOString() };
}
