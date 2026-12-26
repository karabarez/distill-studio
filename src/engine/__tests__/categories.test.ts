import { describe, expect, it } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '../categories';
import {
  computeTimeline,
  estimateWordTimestamps,
  findWordOffsetMs,
  quantizePrimitiveFrame,
  resolveBeatTransition,
  resolveMotionStyle,
} from '../motion';
import { analyzeRetention } from '../retention';
import { STYLE_PACKS } from '../themes';
import { CategoryId } from '../types';

const CATEGORIES: CategoryId[] = ['finance', 'tech', 'science', 'history', 'psychology'];

describe('category blueprints, style packs, and motion style defaults', () => {
  it('builds valid starter projects for all 5 YouTube categories', () => {
    for (const cat of CATEGORIES) {
      const bp = CATEGORY_BLUEPRINTS[cat];
      expect(bp).toBeDefined();
      expect(STYLE_PACKS[bp.defaultStylePack]).toBeDefined();

      const project = bp.createStarterProject();
      expect(project.category).toBe(cat);
      expect(project.beats.length).toBeGreaterThanOrEqual(3);
      expect(project.shorts.length).toBeGreaterThanOrEqual(1);
      expect(project.fps).toBe(30);

      const tl = computeTimeline(project.beats, project.fps);
      expect(tl.totalFrames).toBeGreaterThan(100);
    }
  });

  it.each(CATEGORIES)('opens %s with a high pacing score', (cat) => {
    const project = CATEGORY_BLUEPRINTS[cat].createStarterProject();
    expect(analyzeRetention(project).score).toBeGreaterThanOrEqual(90);
    // Real voices are faster or slower than the estimate.
    for (const wpm of [140, 175]) {
      const beats = project.beats.map((b) => ({ ...b, ...estimateWordTimestamps(b.script, wpm) }));
      expect(analyzeRetention({ ...project, beats }).score, `${wpm} wpm`).toBeGreaterThanOrEqual(90);
    }
  });

  it.each(CATEGORIES)('anchors every %s cue to a spoken word', (cat) => {
    for (const { id, script, camera, actions, props } of CATEGORY_BLUEPRINTS[cat].createStarterProject().beats) {
      const { words } = estimateWordTimestamps(script);
      const cues = [...camera, ...actions].flatMap((c) => c.atWord ?? []);
      const missing = [...cues, props.triggerWord ?? cues[0]].filter(
        (word) => findWordOffsetMs(words, String(word), 0, -1) < 0
      );
      expect(missing, id).toEqual([]);
      if (props.highlight) expect(props.body, id).toContain(props.highlight);
    }
  });

  it('resolves stepped motion defaults per style pack and honors explicit overrides', () => {
    const editorial = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
    editorial.stylePack = 'editorial-paper';
    expect(resolveMotionStyle(editorial)).toEqual({
      steppedMotion: true,
      paperGrain: true,
      defaultTransition: 'auto',
    });

    const dark = CATEGORY_BLUEPRINTS.tech.createStarterProject();
    dark.stylePack = 'fast-tech';
    expect(resolveMotionStyle(dark)).toEqual({
      steppedMotion: false,
      paperGrain: true,
      defaultTransition: 'auto',
    });

    dark.motionStyle = {
      steppedMotion: true,
      paperGrain: false,
      defaultTransition: 'zoom-through',
    };
    expect(resolveMotionStyle(dark)).toEqual({
      steppedMotion: true,
      paperGrain: false,
      defaultTransition: 'zoom-through',
    });
  });

  it('cycles beat transitions deterministically and quantizes 12fps motion on twos', () => {
    const project = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
    expect(resolveBeatTransition(project.beats[1], 1, 'auto')).toBe('whip-left');
    expect(resolveBeatTransition(project.beats[2], 2, 'auto')).toBe('zoom-through');
    expect(
      resolveBeatTransition({ ...project.beats[1], transition: 'cut' }, 1, 'auto')
    ).toBe('cut');

    // Smooth mode returns exact frame; stepped mode holds frames on 12fps steps
    expect(quantizePrimitiveFrame(7, 30, false)).toBe(7);
    expect(quantizePrimitiveFrame(0, 30, true)).toBe(0);
    expect(quantizePrimitiveFrame(1, 30, true)).toBe(0);
    expect(quantizePrimitiveFrame(3, 30, true)).toBe(3);
  });
});
