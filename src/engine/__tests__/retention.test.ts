import { describe, expect, it } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '../categories';
import { analyzeRetention, autoFixRetention, CATEGORY_MAX_STATIC_MS } from '../retention';
import { CategoryId, DistillProject } from '../types';

describe('retention pacing analyzer & auto-fix', () => {
  it('scores a dense starter project and produces contiguous heatmap segments', () => {
    const project = CATEGORY_BLUEPRINTS.tech.createStarterProject();
    const report = analyzeRetention(project);

    expect(report.score).toBeGreaterThanOrEqual(25);
    expect(report.score).toBeLessThanOrEqual(100);
    expect(report.segments.length).toBeGreaterThan(0);
    expect(report.avgEventIntervalSec).toBeGreaterThan(0);
  });

  it('flags static stretches with no camera or word-action events and improves score after auto-fix', () => {
    const project = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
    // Strip all mid-beat camera moves & actions from a long beat to force a dead stretch
    project.beats[0] = {
      ...project.beats[0],
      script:
        'This is a deliberately very long narration block with many spoken words so that the analyzer detects a long static stretch where nothing moves on screen during the critical opening hook of the video.',
      camera: [{ id: 'c-static', atMs: 0, x: 0, y: 0, zoom: 1 }],
      actions: [],
    };

    const before = analyzeRetention(project);
    expect(before.issues.length).toBeGreaterThan(0);
    expect(before.issues.some((i) => i.beatId === project.beats[0].id)).toBe(true);

    const fixed = autoFixRetention(project);
    const after = analyzeRetention(fixed);

    expect(fixed.beats[0].camera.length + fixed.beats[0].actions.length).toBeGreaterThan(1);
    expect(after.score).toBeGreaterThanOrEqual(before.score);
  });
});

/** One beat whose only motion events are camera moves at the given times. */
const projectWithEvents = (
  category: CategoryId,
  eventsMs: number[],
  audioDurationMs: number
): DistillProject => ({
  ...CATEGORY_BLUEPRINTS[category].createStarterProject(),
  beats: [
    {
      id: 'b1',
      chapter: 'One',
      script: 'Hi',
      pauseAfterMs: 200,
      words: [{ word: 'Hi', startMs: 0, endMs: 200 }],
      audioDurationMs,
      primitive: 'KineticStamp',
      props: {},
      camera: eventsMs.map((atMs) => ({ id: `c${atMs}`, atMs, x: 0, y: 0, zoom: 1 })),
      actions: [],
    },
  ],
});

describe('gap severity and thresholds', () => {
  it('words hook gaps differently from mid-video gaps', () => {
    // Finance allows 3.8s. Gaps: 0-5s, then 3s steps to 11s, then 11-16s.
    const { issues, score, segments } = analyzeRetention(
      projectWithEvents('finance', [5000, 8000, 11000], 15800)
    );
    expect(issues.map((i) => [i.startMs, i.gapSec, i.severity])).toEqual([
      [0, 5, 'medium'],
      [11000, 5, 'medium'],
    ]);
    expect(issues[0].message).toMatch(/critical first 8s/);
    expect(issues[1].message).toMatch(/static stretch.*3\.8s/);
    expect(score).toBe(90);
    expect(segments.map((s) => s.status)).toEqual(['warn', 'good', 'good', 'warn']);
  });

  it('marks long gaps as dead and penalizes them more', () => {
    const report = analyzeRetention(projectWithEvents('finance', [], 7800));
    expect(report.issues).toMatchObject([{ severity: 'high', gapSec: 8 }]);
    expect(report.segments[0].status).toBe('dead');
    expect(report.score).toBe(89);
  });

  it.each(Object.entries(CATEGORY_MAX_STATIC_MS) as [CategoryId, number][])(
    'applies the %s limit of %dms',
    (category, limit) => {
      const issuesFor = (gap: number) =>
        analyzeRetention(projectWithEvents(category, [], gap - 200)).issues.length;
      expect(issuesFor(limit)).toBe(0);
      expect(issuesFor(limit + 1)).toBe(1);
    }
  );
});

describe('autoFixRetention', () => {
  it.each(Object.keys(CATEGORY_BLUEPRINTS) as CategoryId[])(
    'clears every %s starter issue once, then changes nothing',
    (category) => {
      const project = CATEGORY_BLUEPRINTS[category].createStarterProject();
      const once = autoFixRetention(project);
      expect(analyzeRetention(once).issues).toEqual([]);
      expect(autoFixRetention(once).beats).toEqual(once.beats);

      const ids = once.beats.flatMap((b) => [...b.camera, ...b.actions].map((e) => b.id + e.id));
      expect(new Set(ids).size).toBe(ids.length);
    }
  );

  it('leaves a beat alone when it has no words to attach to', () => {
    const project = projectWithEvents('finance', [], 9000);
    expect(autoFixRetention(project).beats).toEqual(project.beats);
  });
});
