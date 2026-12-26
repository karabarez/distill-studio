'use client';

import React, { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { buildRenderPlan, RenderPlan } from '@/engine/renderPlan';
import { ACTION_SFX_VOLUME, encodeMonoWav, ENTER_SFX_VOLUME, synthesizeSfxPcm } from '@/engine/sfx';
import { StageRenderer } from '@/engine/StageRenderer';
import { DistillProject, SfxType } from '@/engine/types';

declare global {
  interface Window {
    /** Shows a project and returns the exact timeline to export. */
    __DISTILL_LOAD__?: (payload: {
      project: DistillProject;
      aspect?: '16:9' | '9:16';
      beatIds?: string[];
    }) => RenderPlan & { sfxVolume: { enter: number; action: number } };
    /** Draws a frame before it returns, so a screenshot can't catch the previous one. */
    __DISTILL_SEEK__?: (frame: number) => void;
    /** The studio's own sound effect as a base64 WAV, so exports can't drift from the preview. */
    __DISTILL_SFX_WAV__?: (type: SfxType) => string;
    __DISTILL_READY__?: boolean;
  }
}

/**
 * Frameless deterministic render route used by Playwright (`workers/render_mp4.mjs`)
 * to capture exact 1920x1080 or 1080x1920 frames for pure MIT FFmpeg MP4 export.
 */
export default function HeadlessRenderPage() {
  const [project, setProject] = useState<DistillProject>(() =>
    CATEGORY_BLUEPRINTS.psychology.createStarterProject()
  );
  const [aspect, setAspect] = useState<'16:9' | '9:16'>('16:9');
  const [beatIds, setBeatIds] = useState<string[] | undefined>(undefined);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    window.__DISTILL_LOAD__ = (payload) => {
      flushSync(() => {
        setProject(payload.project);
        if (payload.aspect) setAspect(payload.aspect);
        setBeatIds(payload.beatIds);
        setFrame(0);
      });
      return {
        ...buildRenderPlan(payload.project, payload.beatIds),
        sfxVolume: { enter: ENTER_SFX_VOLUME, action: ACTION_SFX_VOLUME },
      };
    };
    window.__DISTILL_SEEK__ = (f) => flushSync(() => setFrame(f));
    window.__DISTILL_SFX_WAV__ = (type) => {
      const wav = encodeMonoWav(synthesizeSfxPcm(type));
      return btoa(Array.from(wav, (byte) => String.fromCharCode(byte)).join(''));
    };
    window.__DISTILL_READY__ = true;
    return () => {
      delete window.__DISTILL_LOAD__;
      delete window.__DISTILL_SEEK__;
      delete window.__DISTILL_SFX_WAV__;
      delete window.__DISTILL_READY__;
    };
  }, []);

  return (
    <div style={{ margin: 0, padding: 0, overflow: 'hidden', backgroundColor: '#000' }}>
      <StageRenderer project={project} frame={frame} aspect={aspect} beatIds={beatIds} />
    </div>
  );
}
