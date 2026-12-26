import { describe, expect, it } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '../categories';
import { computeTimeline } from '../motion';
import { buildRenderPlan, selectBeats } from '../renderPlan';
import { ProjectBeat } from '../types';

const project = CATEGORY_BLUEPRINTS.psychology.createStarterProject();
const [first, second] = project.beats;

describe('selectBeats', () => {
  it('follows the order of the ids and falls back to every beat', () => {
    expect(selectBeats(project.beats, [second.id, 'gone', first.id])).toEqual([second, first]);
    expect(selectBeats(project.beats, ['gone'])).toBe(project.beats);
    expect(selectBeats(project.beats)).toBe(project.beats);
  });
});

describe('buildRenderPlan', () => {
  it('matches the studio timeline exactly', () => {
    const plan = buildRenderPlan(project);
    const { spans, totalFrames, totalMs } = computeTimeline(project.beats, project.fps);
    expect(plan).toMatchObject({ totalFrames, totalMs });
    expect(plan.spans).toMatchObject(
      spans.map(({ beat, startMs, audioEndMs, endMs }) => ({
        beatId: beat.id,
        startMs,
        audioEndMs,
        endMs,
      }))
    );
    expect(JSON.parse(JSON.stringify(plan.spans[0].actions))).toEqual(plan.spans[0].actions);
  });

  it('places word sounds on the video timeline and drops silent or unspoken ones', () => {
    const words = ['one', 'two', 'three'].map((word, i) => ({
      word,
      startMs: i * 500,
      endMs: i * 500 + 400,
    }));
    const action = (atWord: string, sfx?: string) =>
      ({ id: atWord, atWord, label: '', type: 'callout', sfx }) as ProjectBeat['actions'][number];
    const beat: ProjectBeat = {
      ...first,
      words,
      audioDurationMs: 2000,
      pauseAfterMs: 500,
      audioUrl: 'data:audio/mpeg;base64,AA',
      enterSfx: 'whoosh',
      actions: [action('two', 'tick'), action('three', 'none'), action('one'), action('nine', 'tick')],
    };
    const { spans } = buildRenderPlan({ ...project, beats: [beat, { ...beat, id: 'again' }] });
    expect(spans.map((s) => s.actions)).toEqual([
      [{ atMs: 500, sfx: 'tick' }],
      [{ atMs: 3000, sfx: 'tick' }],
    ]);
    expect(spans[1]).toMatchObject({ startMs: 2500, audioUrl: beat.audioUrl, enterSfx: 'whoosh' });
  });

  it('covers only the beats of a Short', () => {
    const plan = buildRenderPlan(project, [second.id]);
    expect(plan.spans.map((s) => [s.beatId, s.startMs])).toEqual([[second.id, 0]]);
  });
});
