import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { LANGUAGES } from '@/engine/languages';
import { useStudioStore } from '@/store/studioStore';
import {
  AUTOSAVE_KEY,
  loadSession,
  lostVoices,
  parseSession,
  serializeSession,
  sessionSettings,
  startAutosave,
} from '../autosave';

const AUDIO = `data:audio/mpeg;base64,${'A'.repeat(1000)}`;

function voicedProject(audioVoice = 'en-GB-SoniaNeural') {
  const project = CATEGORY_BLUEPRINTS.tech.createStarterProject();
  Object.assign(project.beats[0], {
    audioUrl: AUDIO,
    audioDurationMs: 900,
    audioProvider: 'edge',
    audioVoice,
    words: [{ word: 'When', startMs: 0, endMs: 200 }],
  });
  return project;
}

describe('saved sessions', () => {
  it('keeps everything but the audio itself', () => {
    const project = voicedProject();
    const saved = serializeSession({ project, aspect: '9:16' });
    expect(saved).not.toContain('AAAA');
    const { audioUrl, ...first } = project.beats[0];
    expect(audioUrl).toBe(AUDIO);
    const restored = parseSession(saved)!;
    expect(restored).toEqual({
      aspect: '9:16',
      project: { ...project, beats: [first, ...project.beats.slice(1)] },
    });
    expect(lostVoices(restored.project).map((b) => b.id)).toEqual([first.id]);
  });

  it.each([null, '', '{', 'null', '{"project":{"beats":[]}}'])('ignores the damaged session %j', (saved) => {
    expect(parseSession(saved)).toBeNull();
  });

  it('remembers the language and voice, if they still exist', () => {
    const restore = (project: ReturnType<typeof voicedProject>) =>
      sessionSettings(parseSession(serializeSession({ project, aspect: '16:9' }))!.project);
    expect(restore(voicedProject())).toEqual({ ttsVoice: 'en-GB-SoniaNeural' });
    expect(restore({ ...voicedProject('gone'), language: 'es' })).toEqual({
      language: 'es',
      ttsVoice: LANGUAGES.es.defaultVoice,
    });
    expect(restore(CATEGORY_BLUEPRINTS.tech.createStarterProject())).toEqual({});
  });
});

describe('autosave', () => {
  const store = new Map<string, string>();
  const setItem = vi.fn((key: string, value: string) => void store.set(key, value));
  let page: EventTarget;
  let stop: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    setItem.mockClear();
    page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem });
    stop = startAutosave();
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves once, shortly after the last edit', () => {
    const { updateTitle, setFrame, setAspect } = useStudioStore.getState();
    setFrame(5);
    vi.advanceTimersByTime(1000);
    expect(setItem).not.toHaveBeenCalled();

    updateTitle('One');
    vi.advanceTimersByTime(400);
    updateTitle('Two');
    setAspect('9:16');
    vi.advanceTimersByTime(499);
    expect(setItem).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(setItem.mock.calls[0][0]).toBe(AUTOSAVE_KEY);
    expect(loadSession()).toMatchObject({ project: { title: 'Two' }, aspect: '9:16' });
  });

  it('never saves API keys', () => {
    const { updateSettings, updateTitle } = useStudioStore.getState();
    updateSettings({ openaiKey: 'secret-key', elevenlabsKey: 'secret-key' });
    updateTitle('Keys');
    vi.advanceTimersByTime(500);
    expect([...store.values()].join()).toContain('Keys');
    expect([...store.values()].join()).not.toContain('secret-key');
  });

  it('saves at once when the page closes', () => {
    useStudioStore.getState().updateTitle('Closing');
    page.dispatchEvent(new Event('pagehide'));
    expect(loadSession()?.project.title).toBe('Closing');
    vi.advanceTimersByTime(1000);
    expect(setItem).toHaveBeenCalledTimes(1);
  });

  it('survives full or blocked storage', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setItem.mockImplementationOnce(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    useStudioStore.getState().updateTitle('Too big');
    expect(() => vi.advanceTimersByTime(500)).not.toThrow();
    expect(warn).toHaveBeenCalled();
    vi.stubGlobal('localStorage', undefined);
    expect(loadSession()).toBeNull();
  });
});
