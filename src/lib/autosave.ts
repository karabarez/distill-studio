import { LANGUAGES } from '@/engine/languages';
import { validateImportedProject } from '@/engine/projectImport';
import type { DistillProject } from '@/engine/types';
import { useStudioStore, type UserSettings } from '@/store/studioStore';

export const AUTOSAVE_KEY = 'distill-studio:autosave:v1';
const SAVE_DELAY_MS = 500;

export interface SavedSession {
  project: DistillProject;
  aspect: DistillProject['aspect'];
}

/**
 * What goes into browser storage, which holds about 5 MB. Voiced audio is left out because it can
 * fill that by itself; the word timings stay, so the video keeps its pacing. API keys live in the
 * settings, which are never saved.
 */
export const serializeSession = ({ project, aspect }: SavedSession) =>
  JSON.stringify({
    aspect,
    project: { ...project, beats: project.beats.map((b) => ({ ...b, audioUrl: undefined })) },
  });

export function parseSession(saved: string | null): SavedSession | null {
  if (!saved) return null;
  try {
    const { project, aspect } = JSON.parse(saved);
    const result = validateImportedProject(project);
    if (!result.ok) return null;
    return { project: result.project, aspect: aspect === '9:16' ? '9:16' : '16:9' };
  } catch {
    return null;
  }
}

/** Beats that had a voice when they were saved. */
export const lostVoices = (project: DistillProject) =>
  project.beats.filter((b) => b.audioProvider && !b.audioUrl);

/** The language and voice the project was made with, so its voices can be generated again as they were. */
export function sessionSettings(project: DistillProject): Partial<UserSettings> {
  const { language } = project;
  const edgeBeat = lostVoices(project).find((b) => b.audioProvider === 'edge');
  const known = Object.values(LANGUAGES).some((l) => l.voices.some((v) => v.id === edgeBeat?.audioVoice));
  const ttsVoice = known ? edgeBeat?.audioVoice : language && LANGUAGES[language].defaultVoice;
  return { ...(language && { language }), ...(ttsVoice && { ttsVoice }) };
}

function writeSession(session: SavedSession) {
  // Storage can be full, or blocked by the browser. Editing must go on either way.
  try {
    localStorage.setItem(AUTOSAVE_KEY, serializeSession(session));
  } catch (err) {
    console.warn('Autosave failed:', err);
  }
}

export function loadSession(): SavedSession | null {
  try {
    return parseSession(localStorage.getItem(AUTOSAVE_KEY));
  } catch {
    return null;
  }
}

/** Saves the project shortly after each edit, and at once when the page closes. Returns a stop function. */
export function startAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    writeSession(useStudioStore.getState());
  };
  const unsubscribe = useStudioStore.subscribe((state, previous) => {
    if (state.project === previous.project && state.aspect === previous.aspect) return;
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_DELAY_MS);
  });
  window.addEventListener('pagehide', flush);
  return () => {
    flush();
    unsubscribe();
    window.removeEventListener('pagehide', flush);
  };
}
