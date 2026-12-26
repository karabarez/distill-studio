export type CategoryId =
  | 'finance'
  | 'tech'
  | 'science'
  | 'history'
  | 'psychology';

export type StylePackId =
  | 'editorial-paper'
  | 'documentary-slate'
  | 'luminous-dark'
  | 'fast-tech';

export type PrimitiveType =
  | 'ArticleHighlight'
  | 'VectorMap'
  | 'LiveChart'
  | 'ParticleSim'
  | 'ParallaxCutout'
  | 'NodeFlow'
  | 'UIMockup'
  | 'MathMorph'
  | 'KineticStamp'
  | 'DistilledDrop'
  | 'CustomSVG';

export type SfxType =
  | 'none'
  | 'click'
  | 'clack'
  | 'tick'
  | 'chime'
  | 'crack'
  | 'glitch'
  | 'marker'
  | 'whoosh'
  | 'sub-drop'
  | 'choir-swell';

export type TransitionType =
  | 'auto'
  | 'whip-left'
  | 'whip-right'
  | 'zoom-through'
  | 'slide-up'
  | 'wipe-push'
  | 'cut';

export interface MotionStyle {
  /** Vox-style "motion on twos" (12fps stepped primitive animation over smooth 30fps camera) */
  steppedMotion: boolean;
  /** Tactile SVG fractalNoise paper/film grain + editorial vignette overlay */
  paperGrain: boolean;
  /** Default beat-to-beat transition when a beat uses 'auto' */
  defaultTransition: TransitionType;
}

export interface WordTimestamp {
  word: string;
  startMs: number;
  endMs: number;
}

export interface CameraKeyframe {
  id: string;
  /** Offset in ms inside the beat, or matched via atWord */
  atMs?: number;
  atWord?: string;
  x: number;
  y: number;
  zoom: number;
  rotate?: number;
}

export interface WordAction {
  id: string;
  atWord: string;
  label: string;
  type: 'highlight' | 'camera-push' | 'trigger-sim' | 'stamp' | 'callout';
  sfx?: SfxType;
  calloutText?: string;
}

/** Narration languages; each one is configured in languages.ts */
export type LanguageId = 'en' | 'hinglish' | 'hi' | 'es';

export interface ProjectBeat {
  id: string;
  chapter: string;
  script: string;
  pauseAfterMs: number;
  /** Audio data URL or /api path if generated */
  audioUrl?: string;
  audioDurationMs?: number;
  /** The engine and voice that made the audio */
  audioProvider?: string;
  audioVoice?: string;
  words: WordTimestamp[];
  primitive: PrimitiveType;
  props: Record<string, unknown>;
  camera: CameraKeyframe[];
  actions: WordAction[];
  enterSfx?: SfxType;
  /** Beat-to-beat camera transition into this beat (replaces flat PPT fades) */
  transition?: TransitionType;
}

export interface ShortSlice {
  id: string;
  title: string;
  beatIds: string[];
  ctaText: string;
}

export interface BrandKit {
  nameLeft: string;
  nameRight: string;
  handle: string;
  tagline: string;
  iconDataUrl?: string;
  showWatermark: boolean;
  showCaptions: boolean;
}

export interface ThumbnailConfig {
  topLine: string;
  accentLine: string;
  bottomLine?: string;
  badge?: string;
  variant: 'bold-left' | 'split-evidence' | 'center-stamp';
}

export interface DistillProject {
  id: string;
  title: string;
  category: CategoryId;
  stylePack: StylePackId;
  fps: number;
  aspect: '16:9' | '9:16';
  /** The language the video was written in, if it was generated */
  language?: LanguageId;
  motionStyle?: MotionStyle;
  brand: BrandKit;
  beats: ProjectBeat[];
  shorts: ShortSlice[];
  thumbnail: ThumbnailConfig;
  updatedAt: string;
}

export interface ComputedBeatSpan {
  beat: ProjectBeat;
  index: number;
  startMs: number;
  audioEndMs: number;
  endMs: number;
  startFrame: number;
  durationFrames: number;
  words: WordTimestamp[];
}
