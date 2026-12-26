'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Play, Square } from 'lucide-react';
import { LANGUAGES } from '@/engine/languages';
import { requestNarration } from '@/lib/narration';
import { useStudioStore } from '@/store/studioStore';

interface VoicePreviewButtonProps {
  notify: (message: string) => void;
}

/** Plays one sentence in the current voice. Give it a `key` per voice and language so a change resets it. */
export const VoicePreviewButton: React.FC<VoicePreviewButtonProps> = ({ notify }) => {
  const settings = useStudioStore((s) => s.settings);
  const [state, setState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const audio = useRef<HTMLAudioElement | null>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      request.current?.abort();
      audio.current?.pause();
    },
    []
  );

  const toggle = async () => {
    if (state === 'playing') {
      audio.current?.pause();
      setState('idle');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    try {
      if (!audio.current) {
        setState('loading');
        const { audioDataUrl } = await requestNarration(
          LANGUAGES[settings.language].previewText,
          settings,
          controller.signal
        );
        if (controller.signal.aborted) return;
        audio.current = new Audio(audioDataUrl);
        audio.current.onended = () => setState('idle');
      }
      audio.current.currentTime = 0;
      setState('playing');
      await audio.current.play();
    } catch (err) {
      // Stopping early also rejects play(), which isn't a failure.
      if (controller.signal.aborted || (err as Error).name === 'AbortError') return;
      setState('idle');
      notify(err instanceof Error ? err.message : 'Voice preview failed');
    }
  };

  return (
    <button
      type="button"
      data-testid="voice-preview"
      disabled={state === 'loading'}
      onClick={toggle}
      title="Hear one sentence in this voice"
      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-bold text-slate-200 transition disabled:opacity-60 shrink-0"
    >
      {state === 'loading' ? (
        <Loader2 className="w-3 h-3 animate-spin" />
      ) : state === 'playing' ? (
        <Square className="w-3 h-3 fill-current" />
      ) : (
        <Play className="w-3 h-3 fill-current" />
      )}
      {state === 'playing' ? 'Stop' : 'Preview'}
    </button>
  );
};
