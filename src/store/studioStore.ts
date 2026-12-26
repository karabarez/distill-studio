'use client';

import { create } from 'zustand';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { DEFAULT_LANGUAGE, LANGUAGES } from '@/engine/languages';
import { cueWord } from '@/engine/motion';
import { autoFixRetention } from '@/engine/retention';
import {
  CategoryId,
  DistillProject,
  LanguageId,
  MotionStyle,
  PrimitiveType,
  ProjectBeat,
  SfxType,
  ShortSlice,
  StylePackId,
} from '@/engine/types';

export const DEFAULT_ELEVENLABS_VOICE_ID = 'pNInz6obpgDQGcFmaJgB';

export interface UserSettings {
  /** The language new videos are written in */
  language: LanguageId;
  ttsProvider: 'edge' | 'kokoro' | 'elevenlabs' | 'openai' | 'clone-local';
  ttsVoice: string;
  aiProvider: 'openai' | 'gemini' | 'anthropic' | 'ollama';
  openaiKey: string;
  geminiKey: string;
  anthropicKey: string;
  elevenlabsKey: string;
  elevenlabsVoiceId: string;
  clonedVoiceName?: string;
  /** Set for local clones only; ElevenLabs clones use elevenlabsVoiceId. */
  clonedSamplePath?: string;
  ollamaUrl: string;
  ollamaModel: string;
}

interface StudioState {
  project: DistillProject;
  selectedBeatId: string;
  activeShortId: string | null;
  frame: number;
  aspect: '16:9' | '9:16';
  showSafeZone: boolean;
  showCategoryPicker: boolean;
  settings: UserSettings;

  setFrame: (frame: number) => void;
  setAspect: (aspect: '16:9' | '9:16') => void;
  toggleSafeZone: () => void;
  setShowCategoryPicker: (open: boolean) => void;
  selectBeat: (id: string) => void;
  setActiveShortId: (id: string | null) => void;
  loadCategoryStarter: (cat: CategoryId) => void;
  setProject: (project: DistillProject) => void;
  startBlank: () => void;
  updateTitle: (title: string) => void;
  setStylePack: (pack: StylePackId) => void;
  updateMotionStyle: (partial: Partial<MotionStyle>) => void;
  updateBrand: (partial: Partial<DistillProject['brand']>) => void;
  updateThumbnail: (partial: Partial<DistillProject['thumbnail']>) => void;
  updateBeat: (beatId: string, partial: Partial<ProjectBeat>) => void;
  updateBeatProps: (beatId: string, props: Record<string, unknown>) => void;
  addBeat: (primitive?: PrimitiveType) => void;
  deleteBeat: (beatId: string) => void;
  addWordAction: (beatId: string, word: string, sfx?: SfxType) => void;
  addCameraPush: (beatId: string, word: string) => void;
  removeAction: (beatId: string, actionId: string) => void;
  runAutoFixRetention: () => void;
  addShortSlice: () => void;
  updateShortSlice: (id: string, partial: Partial<ShortSlice>) => void;
  deleteShortSlice: (id: string) => void;
  updateSettings: (partial: Partial<UserSettings>) => void;
}

const initialProject = CATEGORY_BLUEPRINTS.psychology.createStarterProject();

export const useStudioStore = create<StudioState>((set) => ({
  project: initialProject,
  selectedBeatId: initialProject.beats[0]?.id ?? '',
  activeShortId: null,
  frame: 0,
  aspect: '16:9',
  showSafeZone: true,
  showCategoryPicker: false,
  settings: {
    language: DEFAULT_LANGUAGE,
    ttsProvider: 'edge',
    ttsVoice: LANGUAGES[DEFAULT_LANGUAGE].defaultVoice,
    aiProvider: 'openai',
    openaiKey: '',
    geminiKey: '',
    anthropicKey: '',
    elevenlabsKey: '',
    elevenlabsVoiceId: DEFAULT_ELEVENLABS_VOICE_ID,
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.1',
  },

  setFrame: (frame) => set({ frame }),
  setAspect: (aspect) => set({ aspect }),
  toggleSafeZone: () => set((s) => ({ showSafeZone: !s.showSafeZone })),
  setShowCategoryPicker: (open) => set({ showCategoryPicker: open }),
  selectBeat: (id) => set({ selectedBeatId: id }),
  setActiveShortId: (id) =>
    set((s) => ({
      activeShortId: id,
      aspect: id ? '9:16' : s.aspect,
      frame: 0,
    })),

  loadCategoryStarter: (cat) => {
    const next = CATEGORY_BLUEPRINTS[cat].createStarterProject();
    set({
      project: next,
      selectedBeatId: next.beats[0]?.id ?? '',
      activeShortId: null,
      aspect: '16:9',
      frame: 0,
      showCategoryPicker: false,
    });
  },

  setProject: (project) =>
    set({
      project,
      selectedBeatId: project.beats[0]?.id ?? '',
      activeShortId: null,
      frame: 0,
    }),

  /** One empty beat, keeping the user's category, style, and brand kit. */
  startBlank: () =>
    set((s) => {
      const beat: ProjectBeat = {
        id: 'b1',
        chapter: 'Beat 1',
        script: '',
        pauseAfterMs: 650,
        words: [],
        primitive: 'KineticStamp',
        enterSfx: 'none',
        props: {
          eyebrow: 'NEW VIDEO',
          bigText: 'YOUR HOOK',
          subText: 'Write your first line of narration to begin.',
        },
        camera: [{ id: 'cam-b1', atMs: 0, x: 0, y: 0, zoom: 1 }],
        actions: [],
      };
      return {
        project: {
          ...s.project,
          id: `blank-${Date.now().toString(36)}`,
          title: 'Untitled Video',
          thumbnail: { topLine: 'YOUR', accentLine: 'TITLE', variant: 'bold-left' },
          beats: [beat],
          shorts: [],
          updatedAt: new Date().toISOString(),
        },
        selectedBeatId: beat.id,
        activeShortId: null,
        frame: 0,
      };
    }),

  updateTitle: (title) =>
    set((s) => ({ project: { ...s.project, title, updatedAt: new Date().toISOString() } })),

  setStylePack: (stylePack) =>
    set((s) => ({ project: { ...s.project, stylePack, updatedAt: new Date().toISOString() } })),

  updateMotionStyle: (partial) =>
    set((s) => {
      const current: MotionStyle = {
        steppedMotion:
          s.project.motionStyle?.steppedMotion ?? s.project.stylePack === 'editorial-paper',
        paperGrain: s.project.motionStyle?.paperGrain ?? true,
        defaultTransition: s.project.motionStyle?.defaultTransition ?? 'auto',
      };
      return {
        project: {
          ...s.project,
          motionStyle: { ...current, ...partial },
          updatedAt: new Date().toISOString(),
        },
      };
    }),

  updateBrand: (partial) =>
    set((s) => ({
      project: {
        ...s.project,
        brand: { ...s.project.brand, ...partial },
        updatedAt: new Date().toISOString(),
      },
    })),

  updateThumbnail: (partial) =>
    set((s) => ({
      project: {
        ...s.project,
        thumbnail: { ...s.project.thumbnail, ...partial },
        updatedAt: new Date().toISOString(),
      },
    })),

  updateBeat: (beatId, partial) =>
    set((s) => ({
      project: {
        ...s.project,
        beats: s.project.beats.map((b) => (b.id === beatId ? { ...b, ...partial } : b)),
        updatedAt: new Date().toISOString(),
      },
    })),

  updateBeatProps: (beatId, props) =>
    set((s) => ({
      project: {
        ...s.project,
        beats: s.project.beats.map((b) =>
          b.id === beatId ? { ...b, props: { ...b.props, ...props } } : b
        ),
        updatedAt: new Date().toISOString(),
      },
    })),

  addBeat: (primitive = 'KineticStamp') =>
    set((s) => {
      const id = `beat-${Date.now().toString(36)}`;
      const newBeat: ProjectBeat = {
        id,
        chapter: `Beat ${s.project.beats.length + 1}`,
        script: 'Write one crisp, visual sentence for this beat here.',
        pauseAfterMs: 650,
        words: [],
        primitive,
        enterSfx: 'tick',
        props: {
          eyebrow: 'NEW BEAT',
          bigText: 'KEY IDEA',
          subText: 'Edit this beat or paste real evidence to populate automatically.',
        },
        camera: [{ id: `cam-${id}`, atMs: 0, x: 0, y: 0, zoom: 1 }],
        actions: [],
      };
      return {
        project: {
          ...s.project,
          beats: [...s.project.beats, newBeat],
          updatedAt: new Date().toISOString(),
        },
        selectedBeatId: id,
      };
    }),

  deleteBeat: (beatId) =>
    set((s) => {
      if (s.project.beats.length <= 1) return s;
      const filtered = s.project.beats.filter((b) => b.id !== beatId);
      return {
        project: { ...s.project, beats: filtered, updatedAt: new Date().toISOString() },
        selectedBeatId: filtered[0]?.id ?? '',
      };
    }),

  addWordAction: (beatId, word, sfx = 'tick') =>
    set((s) => ({
      project: {
        ...s.project,
        beats: s.project.beats.map((b) =>
          b.id === beatId
            ? {
                ...b,
                actions: [
                  ...b.actions,
                  {
                    id: `act-${Date.now().toString(36)}`,
                    atWord: cueWord(word),
                    label: `Callout on "${word}"`,
                    type: 'callout',
                    calloutText: cueWord(word).toUpperCase(),
                    sfx,
                  },
                ],
              }
            : b
        ),
      },
    })),

  addCameraPush: (beatId, word) =>
    set((s) => ({
      project: {
        ...s.project,
        beats: s.project.beats.map((b) =>
          b.id === beatId
            ? {
                ...b,
                camera: [
                  ...b.camera,
                  {
                    id: `cam-${Date.now().toString(36)}`,
                    atWord: cueWord(word),
                    x: 12,
                    y: -8,
                    zoom: 1.09,
                  },
                ],
              }
            : b
        ),
      },
    })),

  removeAction: (beatId, actionId) =>
    set((s) => ({
      project: {
        ...s.project,
        beats: s.project.beats.map((b) =>
          b.id === beatId
            ? { ...b, actions: b.actions.filter((a) => a.id !== actionId) }
            : b
        ),
      },
    })),

  runAutoFixRetention: () =>
    set((s) => ({
      project: autoFixRetention(s.project),
    })),

  addShortSlice: () =>
    set((s) => {
      const id = `short-${Date.now().toString(36)}`;
      const firstTwo = s.project.beats.slice(0, 2).map((b) => b.id);
      const next: ShortSlice = {
        id,
        title: `Short #${s.project.shorts.length + 1}`,
        beatIds: firstTwo,
        ctaText: 'WATCH FULL VIDEO ↓',
      };
      return {
        project: { ...s.project, shorts: [...s.project.shorts, next] },
        activeShortId: id,
        aspect: '9:16',
        frame: 0,
      };
    }),

  updateShortSlice: (id, partial) =>
    set((s) => ({
      project: {
        ...s.project,
        shorts: s.project.shorts.map((sh) => (sh.id === id ? { ...sh, ...partial } : sh)),
      },
    })),

  deleteShortSlice: (id) =>
    set((s) => ({
      project: { ...s.project, shorts: s.project.shorts.filter((sh) => sh.id !== id) },
      activeShortId: s.activeShortId === id ? null : s.activeShortId,
    })),

  updateSettings: (partial) =>
    set((s) => ({ settings: { ...s.settings, ...partial } })),
}));
