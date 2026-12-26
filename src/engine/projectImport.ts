import { CATEGORY_BLUEPRINTS } from './categories';
import { LANGUAGES } from './languages';
import { AUTO_TRANSITION_CYCLE, clamp } from './motion';
import { sanitizeSvg } from './sanitizeSvg';
import { ACTION_TYPES, oneOf, SFX, THUMBNAIL_VARIANTS } from './storyboard';
import { AI_PRIMITIVES, isRecord, records, toNumber } from './storyboardPrimitives';
import { STYLE_PACKS } from './themes';
import {
  CameraKeyframe,
  CategoryId,
  DistillProject,
  LanguageId,
  PrimitiveType,
  ProjectBeat,
  StylePackId,
  TransitionType,
  WordAction,
  WordTimestamp,
} from './types';

export type ProjectImportResult =
  | { ok: true; project: DistillProject }
  | { ok: false; error: string };

type Json = Record<string, unknown>;

const MAX_BEATS = 100;
const MAX_BEAT_MS = 10 * 60 * 1000;
const PRIMITIVES = [...Object.keys(AI_PRIMITIVES), 'CustomSVG'] as PrimitiveType[];
const TRANSITIONS: TransitionType[] = ['auto', 'cut', ...AUTO_TRANSITION_CYCLE];

// Unlike the storyboard parser, these keep text exactly as saved, including text left empty.
const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
const optional = (v: unknown) => (typeof v === 'string' ? v : undefined);
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const num = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
const keyOf = <K extends string>(options: Record<K, unknown>, v: unknown, fallback: K): K =>
  typeof v === 'string' && Object.hasOwn(options, v) ? (v as K) : fallback;

/** Drops keys without a value, so a saved project comes back exactly as it was. */
const defined = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;

/** A missing or repeated id would break beat selection, so those get a new one. */
function uniqueId(raw: unknown, fallback: string, used: Set<string>): string {
  const base = str(raw, '').trim() || fallback;
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
  used.add(id);
  return id;
}

/** Visuals expect lists of flat items, and crash on anything else. */
function cleanProps(raw: unknown): Json {
  const props: Json = isRecord(raw) ? { ...raw } : {};
  for (const key of ['points', 'nodes']) {
    if (!(key in props)) continue;
    props[key] = records(props[key]).flatMap((item) => {
      const flat = Object.fromEntries(Object.entries(item).filter(([, v]) => typeof v !== 'object'));
      for (const field of ['value', 'x', 'y']) {
        if (!(field in item)) continue;
        const value = toNumber(item[field]);
        if (value === undefined) return [];
        flat[field] = value;
      }
      return [flat];
    });
  }
  if ('lines' in props) {
    const lines = Array.isArray(props.lines) ? props.lines : [];
    props.lines = lines.filter((line) => typeof line === 'string' || typeof line === 'number').map(String);
  }
  if (typeof props.svgCode === 'string') props.svgCode = sanitizeSvg(props.svgCode);
  return props;
}

const cleanWords = (raw: unknown): WordTimestamp[] =>
  records(raw).flatMap(({ word, startMs, endMs }) =>
    typeof word === 'string' && Number.isFinite(startMs) && Number.isFinite(endMs)
      ? [
          {
            word,
            startMs: num(startMs, 0, 0, MAX_BEAT_MS),
            endMs: num(endMs, 0, 0, MAX_BEAT_MS),
          },
        ]
      : []
  );

function cleanCamera(raw: unknown, beatId: string): CameraKeyframe[] {
  const used = new Set<string>();
  const camera = records(raw).map(
    (c, i): CameraKeyframe =>
      defined({
        id: uniqueId(c.id, `cam-${beatId}-${i + 1}`, used),
        atMs: c.atMs === undefined ? undefined : num(c.atMs, 0, 0, MAX_BEAT_MS),
        atWord: optional(c.atWord),
        x: num(c.x, 0, -2000, 2000),
        y: num(c.y, 0, -2000, 2000),
        zoom: num(c.zoom, 1, 0.2, 5),
        rotate: c.rotate === undefined ? undefined : num(c.rotate, 0, -360, 360),
      })
  );
  return camera.length > 0 ? camera : [{ id: `cam-${beatId}`, atMs: 0, x: 0, y: 0, zoom: 1 }];
}

function cleanActions(raw: unknown, beatId: string): WordAction[] {
  const used = new Set<string>();
  return records(raw).flatMap((a, i): WordAction[] => {
    if (typeof a.atWord !== 'string') return [];
    return [
      defined({
        id: uniqueId(a.id, `act-${beatId}-${i + 1}`, used),
        atWord: a.atWord,
        label: str(a.label, `Callout on "${a.atWord}"`),
        type: oneOf(ACTION_TYPES, a.type, 'callout' as const),
        calloutText: optional(a.calloutText),
        sfx: oneOf(SFX, a.sfx, undefined),
      }),
    ];
  });
}

const audioDuration = (v: unknown) =>
  typeof v === 'number' && v > 0 ? num(v, 0, 0, MAX_BEAT_MS) || undefined : undefined;

/** Checks an untrusted project file, and fills in or repairs everything that is safe to repair. */
export function validateImportedProject(raw: unknown): ProjectImportResult {
  const fail = (error: string): ProjectImportResult => ({ ok: false, error });

  if (!isRecord(raw) || !Array.isArray(raw.beats)) {
    return fail(
      'This is not a DistillStudio project: it has no list of beats. Choose a file saved with the JSON button in the Export Center.'
    );
  }
  if (raw.beats.length === 0) return fail('This project has no beats, so there is nothing to open.');
  if (raw.beats.length > MAX_BEATS) {
    return fail(`This project has ${raw.beats.length} beats. The limit is ${MAX_BEATS}.`);
  }

  const beats: ProjectBeat[] = [];
  const beatIds = new Set<string>();
  for (const [i, b] of raw.beats.entries()) {
    const where = `Beat ${i + 1}`;
    if (!isRecord(b)) return fail(`${where} is damaged: it should be an object.`);
    if (typeof b.script !== 'string') return fail(`${where} is damaged: its script is missing.`);
    const primitive = oneOf(PRIMITIVES, b.primitive, undefined);
    if (!primitive) {
      const found = typeof b.primitive === 'string' ? ` "${b.primitive.slice(0, 40)}"` : '';
      return fail(`${where} uses a visual this version does not know${found}.`);
    }
    const id = uniqueId(b.id, `beat-${i + 1}`, beatIds);
    beats.push(
      defined({
        id,
        chapter: str(b.chapter, where),
        script: b.script,
        pauseAfterMs: num(b.pauseAfterMs, 650, 0, 60_000),
        audioUrl: optional(b.audioUrl)?.startsWith('data:audio/') ? optional(b.audioUrl) : undefined,
        audioDurationMs: audioDuration(b.audioDurationMs),
        audioProvider: optional(b.audioProvider),
        audioVoice: optional(b.audioVoice),
        words: cleanWords(b.words),
        primitive,
        props: cleanProps(b.props),
        camera: cleanCamera(b.camera, id),
        actions: cleanActions(b.actions, id),
        enterSfx: oneOf(SFX, b.enterSfx, undefined),
        transition: oneOf(TRANSITIONS, b.transition, undefined),
      })
    );
  }

  const category = keyOf<CategoryId>(CATEGORY_BLUEPRINTS, raw.category, 'psychology');
  const { brand: defaultBrand, thumbnail: defaultThumbnail } =
    CATEGORY_BLUEPRINTS[category].createStarterProject();
  const brand = isRecord(raw.brand) ? raw.brand : {};
  // Another video's headline must never appear on this one's thumbnail.
  const thumbnail = isRecord(raw.thumbnail) ? raw.thumbnail : {};
  const motion = raw.motionStyle;
  const stylePack = keyOf<StylePackId>(
    STYLE_PACKS,
    raw.stylePack,
    CATEGORY_BLUEPRINTS[category].defaultStylePack
  );
  const shortIds = new Set<string>();

  return {
    ok: true,
    project: defined({
      // Becomes part of file names, so no slashes or dots.
      id: str(raw.id, '').replace(/[^\w-]+/g, '-').slice(0, 80) || 'imported-project',
      title: str(raw.title, 'Imported Video'),
      category,
      stylePack,
      fps: Math.round(num(raw.fps, 30, 12, 60)),
      aspect: oneOf(['16:9', '9:16'] as const, raw.aspect, '16:9' as const),
      language:
        typeof raw.language === 'string' && Object.hasOwn(LANGUAGES, raw.language)
          ? (raw.language as LanguageId)
          : undefined,
      motionStyle: isRecord(motion)
        ? {
            steppedMotion: bool(motion.steppedMotion, stylePack === 'editorial-paper'),
            paperGrain: bool(motion.paperGrain, true),
            defaultTransition: oneOf(TRANSITIONS, motion.defaultTransition, 'auto' as const),
          }
        : undefined,
      brand: defined({
        nameLeft: str(brand.nameLeft, defaultBrand.nameLeft),
        nameRight: str(brand.nameRight, defaultBrand.nameRight),
        handle: str(brand.handle, defaultBrand.handle),
        tagline: str(brand.tagline, defaultBrand.tagline),
        iconDataUrl: optional(brand.iconDataUrl)?.startsWith('data:image/')
          ? optional(brand.iconDataUrl)
          : undefined,
        showWatermark: bool(brand.showWatermark, defaultBrand.showWatermark),
        showCaptions: bool(brand.showCaptions, defaultBrand.showCaptions),
      }),
      thumbnail: defined({
        topLine: str(thumbnail.topLine, 'YOUR'),
        accentLine: str(thumbnail.accentLine, 'TITLE'),
        bottomLine: optional(thumbnail.bottomLine),
        badge: optional(thumbnail.badge),
        variant: oneOf(THUMBNAIL_VARIANTS, thumbnail.variant, defaultThumbnail.variant),
      }),
      beats,
      shorts: records(raw.shorts).flatMap((s, i) => {
        const wanted = Array.isArray(s.beatIds) ? s.beatIds : [];
        const ids = wanted.filter((id): id is string => typeof id === 'string' && beatIds.has(id));
        if (ids.length === 0 && wanted.length > 0) return [];
        return [
          {
            id: uniqueId(s.id, `short-${i + 1}`, shortIds),
            title: str(s.title, `Short #${i + 1}`),
            beatIds: ids,
            ctaText: str(s.ctaText, 'WATCH FULL VIDEO ↓'),
          },
        ];
      }),
      updatedAt: str(raw.updatedAt, new Date().toISOString()),
    }),
  };
}

/** Reads the text of a project file. */
export function parseProjectFile(text: string): ProjectImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON. It may be damaged or cut off.' };
  }
  return validateImportedProject(raw);
}
