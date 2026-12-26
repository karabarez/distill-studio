import type { ProjectBeat, WordTimestamp } from '@/engine/types';
import type { UserSettings } from '@/store/studioStore';

export interface Narration {
  audioDataUrl: string;
  durationMs: number;
  words: WordTimestamp[];
}

/** Which voice the current settings narrate with, as saved on each voiced beat. */
export function currentVoice(
  settings: UserSettings
): Pick<ProjectBeat, 'audioProvider' | 'audioVoice'> {
  const voices: Partial<Record<UserSettings['ttsProvider'], string>> = {
    edge: settings.ttsVoice,
    elevenlabs: settings.elevenlabsVoiceId,
    'clone-local': settings.clonedSamplePath,
  };
  return { audioProvider: settings.ttsProvider, audioVoice: voices[settings.ttsProvider] };
}

/** Whether a beat's audio came from another voice. Audio with no recorded voice counts as another. */
export function hasOtherVoice(beat: ProjectBeat, settings: UserSettings): boolean {
  const { audioProvider, audioVoice } = currentVoice(settings);
  return (
    Boolean(beat.audioUrl) &&
    (beat.audioProvider !== audioProvider || beat.audioVoice !== audioVoice)
  );
}

export async function requestNarration(
  text: string,
  settings: UserSettings,
  signal?: AbortSignal
): Promise<Narration> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      provider: settings.ttsProvider,
      voice: settings.ttsVoice,
      elevenlabsKey: settings.elevenlabsKey,
      elevenlabsVoiceId: settings.elevenlabsVoiceId,
      samplePath: settings.clonedSamplePath,
      openaiKey: settings.openaiKey,
    }),
    signal,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) throw new Error(json?.error || `TTS failed (HTTP ${res.status})`);
  return json;
}
