import { CATEGORY_BLUEPRINTS } from './categories';
import { LANGUAGES } from './languages';
import {
  AUTO_TRANSITION_CYCLE,
  clamp,
  cueWord,
  estimateWordTimestamps,
  findWordOffsetMs,
  normWord,
} from './motion';
import {
  anchorWords,
  CATEGORY_MAX_STATIC_MS,
  findGapAnchors,
  MIN_EVENT_MS,
} from './retention';
import {
  AI_PRIMITIVES,
  isRecord,
  isSpoken,
  parseVisual,
  records,
  text,
  toNumber,
} from './storyboardPrimitives';
import {
  BrandKit,
  CameraKeyframe,
  CategoryId,
  DistillProject,
  LanguageId,
  ProjectBeat,
  SfxType,
  ShortSlice,
  StylePackId,
  ThumbnailConfig,
  TransitionType,
  WordAction,
  WordTimestamp,
} from './types';

export type StoryboardLength = 'short' | 'explainer' | 'deep-dive';

export const STORYBOARD_LENGTHS: Record<
  StoryboardLength,
  { label: string; detail: string; beats: number; wordsPerBeat: string }
> = {
  short: { label: 'Short', detail: '~45s · 3 beats · 9:16 ready', beats: 3, wordsPerBeat: '30-40' },
  explainer: { label: 'Explainer', detail: '~2–3 min · 6 beats', beats: 6, wordsPerBeat: '55-70' },
  'deep-dive': {
    label: 'Deep Dive',
    detail: '~5–8 min · 10 beats',
    beats: 10,
    wordsPerBeat: '85-110',
  },
};

export const DEFAULT_LENGTH: StoryboardLength = 'explainer';

export function parseLength(value: unknown): StoryboardLength {
  return typeof value === 'string' && Object.hasOwn(STORYBOARD_LENGTHS, value)
    ? (value as StoryboardLength)
    : DEFAULT_LENGTH;
}

export const SFX = [
  'none', 'click', 'clack', 'tick', 'chime', 'crack', 'glitch', 'marker', 'whoosh', 'sub-drop',
  'choir-swell',
] satisfies SfxType[];
const TRANSITIONS = [...AUTO_TRANSITION_CYCLE, 'cut'] as Exclude<TransitionType, 'auto'>[];
export const ACTION_TYPES = [
  'highlight', 'camera-push', 'trigger-sim', 'stamp', 'callout',
] satisfies WordAction['type'][];
export const THUMBNAIL_VARIANTS = [
  'bold-left', 'split-evidence', 'center-stamp',
] satisfies ThumbnailConfig['variant'][];


export const oneOf = <T extends string, F>(options: readonly T[], value: unknown, fallback: F): T | F =>
  options.find((option) => option === value) ?? fallback;

export interface DirectorPromptOptions {
  topic: string;
  category: CategoryId;
  length: StoryboardLength;
  language: LanguageId;
  /** For pasting into ChatGPT, Claude, or Gemini, where a code block keeps the JSON copyable. */
  forChat?: boolean;
}

/** The complete prompt behind every way of generating a video. */
export function buildDirectorPrompt({
  topic,
  category,
  length,
  language,
  forChat = false,
}: DirectorPromptOptions): string {
  const bp = CATEGORY_BLUEPRINTS[category];
  const { beats, wordsPerBeat } = STORYBOARD_LENGTHS[length];
  const schemas = Object.entries(AI_PRIMITIVES)
    .map(([type, spec]) => `- ${type}: ${spec.prompt}`)
    .join('\n');
  const eventEveryWords = Math.round(bp.maxStaticSec * 2.2);

  return `You are an elite YouTube explainer director specializing in "${bp.name}" (${bp.benchmarkChannels}).
${bp.aiScriptPromptHint}

Turn the topic, notes, or script at the end of this message into a storyboard. If it is a finished script, keep its wording and split it across the beats.

${
  forChat
    ? 'Reply with ONE complete ```json code block and nothing else. Do not shorten it or use placeholders. The JSON has this shape:'
    : 'Return STRICT JSON ONLY (no markdown fences, no commentary) in this shape:'
}
{
  "title": "Punchy YouTube title",
  "thumbnail": { "topLine": "2 WORDS", "accentLine": "1 WORD", "bottomLine": "2 WORDS", "badge": "CATEGORY", "variant": "${THUMBNAIL_VARIANTS.join(' | ')}" },
  "beats": [
    {
      "id": "b1",
      "chapter": "Short chapter name",
      "script": "Spoken narration for this beat",
      "pauseAfterMs": 650,
      "primitive": "One of the primitives below",
      "props": { "exactly the props listed for that primitive": "..." },
      "transition": "${TRANSITIONS.join(' | ')}",
      "enterSfx": "${SFX.join(' | ')}",
      "camera": [{ "atMs": 0, "x": 0, "y": 0, "zoom": 1 }, { "atWord": "wordFromScript", "x": 14, "y": -8, "zoom": 1.08 }],
      "actions": [{ "atWord": "wordFromScript", "label": "What happens", "type": "callout", "calloutText": "KEY STAT", "sfx": "tick" }]
    }
  ],
  "shorts": [{ "id": "s1", "title": "Punchy Short title", "beatIds": ["b1", "b2"], "ctaText": "WATCH FULL BREAKDOWN ↓" }]
}

LANGUAGE: ${LANGUAGES[language].label}
${LANGUAGES[language].directorInstruction}
If the source material is in another language, translate it. This applies to every string the viewer sees or hears, including titles, callouts, labels, and calls to action.
Keep all JSON keys and every fixed option (primitive, transition, sfx, type, variant) in English, exactly as shown.

PRIMITIVES AND THEIR EXACT PROPS:
${schemas}

RULES:
- Write exactly ${beats} beats. Each script is ${wordsPerBeat} spoken words: short sentences, no jargon without a plain analogy, no stage directions.
- Beat 1 opens with a hook in its first sentence. The last beat uses DistilledDrop.
- Vary the visuals: never use the same primitive in consecutive beats. This category favors ${bp.recommendedPrimitives.join(', ')}.
- Vary "transition": never repeat it in consecutive beats.
- Every beat needs at least 1 mid-beat camera push-in with "atWord" and at least 1 "callout" action. Aim for a camera move or action about every ${eventEveryWords} words, spread evenly through the script.
- Every "atWord" is a single distinctive word that appears exactly once in that beat's own script, copied exactly.
- Camera x and y stay within -40 to 40, zoom within 1 to 1.2. "calloutText" is at most 24 characters.
- Do not invent statistics, quotes, or sources. If unsure of a number, explain the idea without one.

TOPIC / SOURCE MATERIAL:
${topic.trim()}`;
}

/** Pulls the JSON object out of an AI reply, tolerating fences, prose, and reasoning tags. */
function extractJson(reply: string): Record<string, unknown> {
  const cleaned = reply.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const start = cleaned.indexOf('{');
  if (start === -1) {
    throw new Error('No storyboard JSON found in the reply. It should start with "{".');
  }
  const body = cleaned.slice(start, cleaned.lastIndexOf('}') + 1);
  // Second attempt drops trailing commas, a common slip in smaller models.
  for (const candidate of [body, body.replace(/,(\s*[}\]])/g, '$1')]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (isRecord(parsed)) return parsed;
    } catch {
      // Try the next candidate
    }
  }
  const count = (char: string) => cleaned.split(char).length - 1;
  throw new Error(
    count('{') > count('}') || count('[') > count(']')
      ? 'The storyboard JSON is cut off before the end. Get the complete reply, or try a shorter length.'
      : 'The storyboard JSON has a syntax error. Ask the AI to return valid JSON, then try again.'
  );
}

/** The anchor word closest to a point in the script (0-1) that no other event uses. */
function pickAnchor(words: WordTimestamp[], position: number, taken: string[]): string | undefined {
  const target = position * (words.at(-1)?.endMs ?? 0);
  const [closest] = anchorWords(words)
    .filter((w) => !taken.includes(normWord(w.word)))
    .sort((a, b) => Math.abs(a.startMs - target) - Math.abs(b.startMs - target));
  return closest && cueWord(closest.word);
}

/** Adds gentle camera moves wherever a beat would sit still longer than its category allows. */
function fillStaticGaps(beat: ProjectBeat, words: WordTimestamp[], maxStaticMs: number) {
  const endMs = (words.at(-1)?.endMs ?? 0) + 220 + beat.pauseAfterMs;
  const camera = [...beat.camera];
  for (const anchor of findGapAnchors(beat, words, endMs, maxStaticMs)) {
    const side = camera.length % 2 === 0 ? 1 : -1;
    camera.push({
      id: '',
      atWord: cueWord(anchor.word),
      x: 14 * side,
      y: -8,
      zoom: side === 1 ? 1.08 : 1.02,
    });
  }
  return { ...beat, camera };
}

function normalizeCamera(raw: unknown, words: WordTimestamp[]): CameraKeyframe[] {
  const keyframes = records(raw).flatMap((c): CameraKeyframe[] => {
    const atWord = text(c.atWord);
    const atMs = toNumber(c.atMs);
    if (atWord ? !isSpoken(words, atWord) : atMs === undefined) return [];
    const rotate = toNumber(c.rotate);
    return [
      {
        id: '',
        ...(atWord ? { atWord } : { atMs: Math.max(0, atMs ?? 0) }),
        x: clamp(toNumber(c.x) ?? 0, -60, 60),
        y: clamp(toNumber(c.y) ?? 0, -40, 40),
        zoom: clamp(toNumber(c.zoom) ?? 1, 0.9, 1.3),
        ...(rotate !== undefined ? { rotate: clamp(rotate, -3, 3) } : {}),
      },
    ];
  });
  const offset = (c: CameraKeyframe) =>
    c.atWord ? findWordOffsetMs(words, c.atWord) : (c.atMs ?? 0);

  if (!keyframes.some((c) => offset(c) <= MIN_EVENT_MS)) {
    keyframes.unshift({ id: '', atMs: 0, x: 0, y: 0, zoom: 1 });
  }
  if (!keyframes.some((c) => offset(c) > MIN_EVENT_MS)) {
    const atWord = pickAnchor(words, 0.65, []);
    const durationMs = words.at(-1)?.endMs ?? 0;
    keyframes.push({
      id: '',
      ...(atWord ? { atWord } : { atMs: Math.max(1000, Math.round(durationMs * 0.65)) }),
      x: 14,
      y: -8,
      zoom: 1.08,
    });
  }
  return keyframes;
}

function normalizeActions(
  raw: unknown,
  words: WordTimestamp[],
  camera: CameraKeyframe[]
): WordAction[] {
  const actions = records(raw).flatMap((a): WordAction[] => {
    const atWord = text(a.atWord);
    if (!isSpoken(words, atWord)) return [];
    const type = oneOf(ACTION_TYPES, a.type, 'callout' as const);
    const calloutText = text(a.calloutText) || (type === 'callout' ? atWord.toUpperCase() : '');
    return [
      {
        id: '',
        atWord,
        label: text(a.label) || `Callout on "${atWord}"`,
        type,
        sfx: oneOf(SFX, a.sfx, 'tick' as const),
        ...(calloutText ? { calloutText: calloutText.slice(0, 32) } : {}),
      },
    ];
  });

  if (!actions.some((a) => a.type === 'callout')) {
    const taken = [...camera, ...actions].map((e) => normWord(e.atWord ?? ''));
    const atWord = pickAnchor(words, 0.35, taken);
    if (atWord) {
      actions.push({
        id: '',
        atWord,
        label: `Callout on "${atWord}"`,
        type: 'callout',
        calloutText: atWord.toUpperCase(),
        sfx: 'tick',
      });
    }
  }
  return actions;
}

function normalizeTransition(
  raw: unknown,
  index: number,
  previous: TransitionType | undefined
): TransitionType {
  if (index === 0) return 'cut';
  const wanted = oneOf(TRANSITIONS, raw, undefined);
  if (wanted && wanted !== previous) return wanted;
  const cycle = AUTO_TRANSITION_CYCLE;
  const next = cycle[(index - 1) % cycle.length];
  return next === previous ? cycle[index % cycle.length] : next;
}

function normalizeThumbnail(raw: unknown, title: string, category: CategoryId): ThumbnailConfig {
  const t = isRecord(raw) ? raw : {};
  const words = title.toUpperCase().split(/\s+/);
  return {
    topLine: text(t.topLine) || words.slice(0, 2).join(' '),
    accentLine: text(t.accentLine) || words.slice(2, 4).join(' ') || 'EXPLAINED',
    bottomLine: text(t.bottomLine) || undefined,
    badge: text(t.badge) || CATEGORY_BLUEPRINTS[category].shortName.toUpperCase(),
    variant: oneOf(THUMBNAIL_VARIANTS, t.variant, 'bold-left' as const),
  };
}

function normalizeShorts(
  raw: unknown,
  beats: ProjectBeat[],
  idMap: Map<string, string>,
  title: string,
  length: StoryboardLength
): ShortSlice[] {
  const ctaText = 'WATCH FULL BREAKDOWN ↓';
  const everyBeat = beats.map((b) => b.id);
  if (length === 'short') return [{ id: 's1', title, beatIds: everyBeat, ctaText }];

  const shorts = records(raw).flatMap((s) => {
    const wanted = Array.isArray(s.beatIds) ? s.beatIds : [];
    const beatIds = [...new Set(wanted.flatMap((id) => idMap.get(text(id)) ?? []))];
    return beatIds.length > 0
      ? [{ title: text(s.title) || title, beatIds, ctaText: text(s.ctaText) || ctaText }]
      : [];
  });
  if (shorts.length === 0) shorts.push({ title, beatIds: everyBeat.slice(0, 2), ctaText });
  return shorts.map((s, i) => ({ id: `s${i + 1}`, ...s }));
}

export interface StoryboardOptions {
  category: CategoryId;
  stylePack: StylePackId;
  brand: BrandKit;
  /** Defaults to the shortest length that fits every beat in the reply. */
  length?: StoryboardLength;
  /** The user's topic or script: titles untitled videos and vouches for image URLs. */
  source?: string;
}

/**
 * Turns an AI reply into a project that always renders, or throws an error the user can act on.
 * The reply is untrusted: only known fields are copied, and the brand kit never comes from it.
 */
export function parseAndNormalizeStoryboard(
  rawText: string,
  { category, stylePack, brand, length: requestedLength, source = '' }: StoryboardOptions
): DistillProject {
  const raw = extractJson(rawText);
  const usable = records(raw.beats).filter((b) => text(b.script));
  if (usable.length === 0) {
    throw new Error('The storyboard has no beats with a "script". Ask the AI for the full JSON.');
  }
  const length =
    requestedLength ??
    (Object.keys(STORYBOARD_LENGTHS) as StoryboardLength[]).find(
      (id) => STORYBOARD_LENGTHS[id].beats >= usable.length
    ) ??
    'deep-dive';
  // When there are too many beats, drop the middle ones so the ending survives.
  const limit = STORYBOARD_LENGTHS[length].beats;
  const kept =
    usable.length > limit ? [...usable.slice(0, limit - 1), usable[usable.length - 1]] : usable;

  const idMap = new Map<string, string>();
  const beats: ProjectBeat[] = [];
  kept.forEach((b, index) => {
    const id = `b${index + 1}`;
    const originalId = text(b.id) || id;
    if (!idMap.has(originalId)) idMap.set(originalId, id);

    const script = text(b.script);
    const chapter = text(b.chapter) || `Part ${index + 1}`;
    const { words } = estimateWordTimestamps(script);
    const camera = normalizeCamera(b.camera, words);
    const beat: ProjectBeat = {
      id,
      chapter,
      script,
      pauseAfterMs: clamp(Math.round(toNumber(b.pauseAfterMs) ?? 650), 200, 2500),
      words: [],
      ...parseVisual(b.primitive, b.props, chapter, { source, script, words }),
      camera,
      actions: normalizeActions(b.actions, words, camera),
      enterSfx: oneOf(SFX, b.enterSfx, 'whoosh' as const),
      transition: normalizeTransition(b.transition, index, beats[index - 1]?.transition),
    };
    beats.push(fillStaticGaps(beat, words, CATEGORY_MAX_STATIC_MS[category]));
  });

  const title = text(raw.title) || source.trim().split('\n')[0].slice(0, 60) || 'Untitled Video';
  return {
    id: `ai-${Date.now().toString(36)}`,
    title,
    category,
    stylePack,
    fps: 30,
    aspect: length === 'short' ? '9:16' : '16:9',
    brand,
    thumbnail: normalizeThumbnail(raw.thumbnail, title, category),
    beats: beats.map((b) => ({
      ...b,
      camera: b.camera.map((c, i) => ({ ...c, id: `${b.id}-c${i + 1}` })),
      actions: b.actions.map((a, i) => ({ ...a, id: `${b.id}-a${i + 1}` })),
    })),
    shorts: normalizeShorts(raw.shorts, beats, idMap, title, length),
    updatedAt: new Date().toISOString(),
  };
}
