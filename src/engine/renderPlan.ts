import { computeTimeline, findWordOffsetMs } from './motion';
import { DistillProject, ProjectBeat, SfxType } from './types';

/** The beats of a Short, in its order, or every beat when no usable ids are given. */
export function selectBeats(beats: ProjectBeat[], beatIds?: string[]): ProjectBeat[] {
  const picked = (beatIds ?? []).flatMap((id) => beats.find((b) => b.id === id) ?? []);
  return picked.length > 0 ? picked : beats;
}

export interface RenderSpan {
  beatId: string;
  startMs: number;
  audioEndMs: number;
  endMs: number;
  audioUrl?: string;
  enterSfx?: SfxType;
  /** Word-anchored sounds. Times count from the start of the video. */
  actions: { atMs: number; sfx: SfxType }[];
}

export interface RenderPlan {
  totalFrames: number;
  totalMs: number;
  spans: RenderSpan[];
}

/** Everything the MP4 worker needs to match the studio's timing and sound. Plain JSON. */
export function buildRenderPlan(project: DistillProject, beatIds?: string[]): RenderPlan {
  const { spans, totalFrames, totalMs } = computeTimeline(
    selectBeats(project.beats, beatIds),
    project.fps
  );
  return {
    totalFrames,
    totalMs,
    spans: spans.map(({ beat, startMs, audioEndMs, endMs, words }) => ({
      beatId: beat.id,
      startMs,
      audioEndMs,
      endMs,
      audioUrl: beat.audioUrl,
      enterSfx: beat.enterSfx,
      actions: beat.actions.flatMap(({ atWord, sfx }) => {
        const offsetMs = findWordOffsetMs(words, atWord, startMs, -1);
        return sfx && sfx !== 'none' && offsetMs >= 0 ? [{ atMs: startMs + offsetMs, sfx }] : [];
      }),
    })),
  };
}
