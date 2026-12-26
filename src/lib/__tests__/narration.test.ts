import { describe, expect, it } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { useStudioStore } from '@/store/studioStore';
import { currentVoice, hasOtherVoice } from '../narration';

const { settings } = useStudioStore.getState();
const [blank] = CATEGORY_BLUEPRINTS.science.createStarterProject().beats;
const voiced = { ...blank, audioUrl: 'data:audio/wav;base64,', ...currentVoice(settings) };

describe('hasOtherVoice', () => {
  it('matches the voice that made the audio, even after saving and reloading', () => {
    expect(hasOtherVoice(voiced, settings)).toBe(false);
    const kokoro = { ...settings, ttsProvider: 'kokoro' as const };
    const saved = JSON.parse(JSON.stringify({ ...voiced, ...currentVoice(kokoro) }));
    expect(hasOtherVoice(saved, kokoro)).toBe(false);
  });

  it.each([
    ['another Edge voice', { ttsVoice: 'en-GB-SoniaNeural' }],
    ['another engine', { ttsProvider: 'openai' as const }],
    ['a local clone', { ttsProvider: 'clone-local' as const, clonedSamplePath: 'a.wav' }],
  ])('notices %s', (_, change) => {
    expect(hasOtherVoice(voiced, { ...settings, ...change })).toBe(true);
  });

  it('tells two clones apart', () => {
    const clone = (clonedSamplePath: string) => ({
      ...settings,
      ttsProvider: 'clone-local' as const,
      clonedSamplePath,
    });
    const beat = { ...voiced, ...currentVoice(clone('a.wav')) };
    expect(hasOtherVoice(beat, clone('a.wav'))).toBe(false);
    expect(hasOtherVoice(beat, clone('b.wav'))).toBe(true);
  });

  it('flags audio with no recorded voice, but not beats without audio', () => {
    expect(hasOtherVoice({ ...voiced, audioProvider: undefined }, settings)).toBe(true);
    expect(hasOtherVoice(blank, settings)).toBe(false);
  });
});
