import { findCityPoint } from './evidence';
import { clamp, findWordOffsetMs } from './motion';
import { PrimitiveType, WordTimestamp } from './types';

type Json = Record<string, unknown>;

export interface PropsContext {
  /** The user's topic or script, used to reject image URLs the model made up. */
  source: string;
  script: string;
  words: WordTimestamp[];
}

interface PrimitiveSpec {
  /** Prop schema and usage rules, sent to the model verbatim. */
  prompt: string;
  /** Returns clean props, or null when the model's data is too incomplete to draw truthfully. */
  parse: (raw: Json, ctx: PropsContext) => Json | null;
}

export const isRecord = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const text = (v: unknown): string =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';

export function toNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const cleaned = v.replace(/[$,%\s]/g, '');
  return cleaned && Number.isFinite(Number(cleaned)) ? Number(cleaned) : undefined;
}

export const records = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/** Copies non-empty string props and drops the rest, so renderers use their own defaults. */
function strings(raw: Json, keys: string[]): Json {
  return Object.fromEntries(keys.map((k) => [k, text(raw[k])]).filter(([, v]) => v));
}

/** Renderers use labels as React keys, so they must be unique. */
function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  return [...new Map(items.map((item) => [key(item), item])).values()];
}

/** Equirectangular projection onto the 1000x500 map that VectorMap draws. */
function mapPosition(raw: Json, name: string): { x: number; y: number } | undefined {
  const lat = toNumber(raw.lat);
  const lon = toNumber(raw.lon ?? raw.lng);
  const x = toNumber(raw.x);
  const y = toNumber(raw.y);
  const position =
    lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
      ? { x: ((lon + 180) / 360) * 1000, y: ((90 - lat) / 180) * 500 }
      : (findCityPoint(name) ?? (x !== undefined && y !== undefined ? { x, y } : undefined));
  return (
    position && {
      x: Math.round(clamp(position.x, 55, 945)),
      y: Math.round(clamp(position.y, 25, 425)),
    }
  );
}

const MAX_TAKEAWAY_CHARS = 140;

/** The closing line for DistilledDrop: whatever the model called it, or the script's first sentence. */
export function takeawayText(raw: Json, script: string): string {
  const keys = ['summary', 'takeaway', 'sentence', 'dropText', 'text', 'headline'];
  const written = keys.map((key) => text(raw[key])).find(Boolean);
  if (written) return written;
  const [sentence] = script.trim().split(/(?<=[.!?।])\s+/);
  if (sentence.length <= MAX_TAKEAWAY_CHARS) return sentence;
  return `${sentence.slice(0, MAX_TAKEAWAY_CHARS).replace(/[\s,;:]+\S*$/, '')}…`;
}

/** Primitives the model may use. CustomSVG is excluded because it takes raw markup. */
export const AI_PRIMITIVES: Partial<Record<PrimitiveType, PrimitiveSpec>> = {
  ArticleHighlight: {
    prompt: `{ "source": string (UPPERCASE masthead), "date": string, "headline": string (max 90 chars), "body": string (1-2 sentences, max 220 chars), "highlight": string (3-8 words copied EXACTLY from "body") }
  Evidence card with an animated marker sweep. Only name a real publication, or quote anyone, if the source material does; otherwise use a neutral source such as "KEY FINDING".`,
    parse: (raw) => {
      const props = strings(raw, ['source', 'date', 'headline', 'body', 'highlight']);
      if (!props.headline || !props.body) return null;
      const found = text(props.body).toLowerCase().includes(text(props.highlight).toLowerCase());
      if (!found) delete props.highlight;
      return props;
    },
  },
  VectorMap: {
    prompt: `{ "title": string, "points": [{ "name": string (UPPERCASE, max 14 chars), "lat": number, "lon": number }] (2-5 real places in route order), "callout": string (one short stat, optional) }
  World map with animated arcs between consecutive points. Use real decimal latitude/longitude; places should be far apart (the whole globe is visible).`,
    parse: (raw) => {
      const points = records(raw.points).flatMap((p) => {
        const name = text(p.name).toUpperCase().slice(0, 14);
        const position = name && mapPosition(p, text(p.name));
        return position ? [{ name, ...position }] : [];
      });
      const unique = uniqueBy(points, (p) => p.name).slice(0, 6);
      return unique.length >= 2
        ? { ...strings(raw, ['title', 'callout']), points: unique }
        : null;
    },
  },
  LiveChart: {
    prompt: `{ "title": string (include the scale, e.g. "REVENUE ($ BILLIONS)"), "unit": string ("$" is shown before the value, anything else after it, e.g. "%", " mph", ""), "chartStyle": "bar" | "line", "points": [{ "label": string (max 10 chars), "value": number (plain, zero or higher) }] (3-6 points) }
  Use "line" for trends over time or decimals, "bar" for comparing whole numbers. Only use figures you are confident are accurate.`,
    parse: (raw) => {
      const points = records(raw.points).flatMap((p) => {
        const label = text(p.label);
        const value = toNumber(p.value);
        return label && value !== undefined ? [{ label, value }] : [];
      });
      const unique = uniqueBy(points, (p) => p.label).slice(0, 8);
      if (unique.length < 2) return null;
      // Bars round their values on screen, so decimals must be drawn as a line.
      const needsLine = unique.some((p) => !Number.isInteger(p.value));
      return {
        ...strings(raw, ['title']),
        unit: typeof raw.unit === 'string' ? raw.unit : '',
        chartStyle: raw.chartStyle === 'line' || needsLine ? 'line' : 'bar',
        points: unique,
      };
    },
  },
  ParticleSim: {
    prompt: `{ "mode": "fluid-flush" | "ring-traffic", "title": string, "subtitle": string, "agentCount": number (12-60), "triggerWord": string (one word from this beat's script that sets off the change) }
  "fluid-flush" shows particles in three channels that speed up on the trigger word: use it for any flow, spread, signal, or crowd. "ring-traffic" is labelled as a car traffic jam: use it ONLY for road traffic.`,
    parse: (raw, { words }) => {
      const triggerWord = text(raw.triggerWord);
      return {
        ...strings(raw, ['title', 'subtitle']),
        mode: raw.mode === 'ring-traffic' ? 'ring-traffic' : 'fluid-flush',
        agentCount: clamp(Math.round(toNumber(raw.agentCount) ?? 36), 12, 60),
        ...(isSpoken(words, triggerWord) ? { triggerWord } : {}),
      };
    },
  },
  ParallaxCutout: {
    prompt: `{ "title": string, "caption": string, "tag": string (UPPERCASE), "imageUrl": string }
  Framed image card. Use ONLY when the source material contains an image URL, copied exactly. Never invent a URL.`,
    parse: (raw, { source }) => {
      const props = strings(raw, ['title', 'caption', 'tag', 'imageUrl']);
      const url = text(props.imageUrl);
      return /^https?:\/\//.test(url) && source.includes(url) ? props : null;
    },
  },
  NodeFlow: {
    prompt: `{ "title": string, "nodes": [{ "label": string (UPPERCASE, max 14 chars), "sub": string (max 20 chars), "tone": "accent" | "secondary" | "success" | "danger" }] (3-4 nodes in order), "packetLabel": string (max 6 chars, what moves between nodes), "footnote": string (optional) }
  Left-to-right process, system, or money flow.`,
    parse: (raw) => {
      const nodes = records(raw.nodes).flatMap((n) => {
        const label = text(n.label);
        const tone = ['accent', 'success', 'danger'].includes(text(n.tone))
          ? text(n.tone)
          : 'secondary';
        return label ? [{ label, sub: text(n.sub), tone }] : [];
      });
      const unique = uniqueBy(nodes, (n) => n.label).slice(0, 4);
      return unique.length >= 2
        ? { ...strings(raw, ['title', 'packetLabel', 'footnote']), nodes: unique }
        : null;
    },
  },
  UIMockup: {
    prompt: `{ "windowTitle": string, "prompt": string (the command or input being typed, max 45 chars), "lines": string[] (3-5 output lines, max 50 chars each), "highlightLine": number (0-based index into "lines") }
  Terminal or app window that types the prompt, then reveals the lines.`,
    parse: (raw) => {
      const lines = (Array.isArray(raw.lines) ? raw.lines : []).map(text).filter(Boolean).slice(0, 6);
      if (lines.length === 0) return null;
      const highlightLine = Math.round(toNumber(raw.highlightLine) ?? 0);
      return {
        ...strings(raw, ['windowTitle', 'prompt']),
        lines,
        highlightLine: clamp(highlightLine, 0, lines.length - 1),
      };
    },
  },
  MathMorph: {
    prompt: `{ "eyebrow": string, "left": string, "operator": string (e.g. "+", "×", "÷"), "right": string, "result": string, "bottomLeft": string (optional), "bottomRight": string (optional) }
  Renders "left operator right = result". Keep each term under 14 chars.`,
    parse: (raw) => {
      const props = strings(raw, [
        'eyebrow', 'left', 'operator', 'right', 'result', 'bottomLeft', 'bottomRight',
      ]);
      return props.left && props.operator && props.right && props.result ? props : null;
    },
  },
  KineticStamp: {
    prompt: `{ "eyebrow": string, "bigText": string (1-3 words or one stat, max 16 chars), "subText": string (one sentence), "badge": string (optional) }
  One huge number or phrase. Best for hooks and turning points.`,
    parse: (raw) => {
      const props = strings(raw, ['eyebrow', 'bigText', 'subText', 'badge']);
      return props.bigText ? props : null;
    },
  },
  DistilledDrop: {
    prompt: `{ "eyebrow": string, "summary": string (one memorable sentence, max 140 chars), "ctaLabel": string (UPPERCASE call to action) }
  Closing takeaway card. Use it for the final beat only.`,
    parse: (raw, { script }) => ({
      ...strings(raw, ['eyebrow', 'ctaLabel']),
      summary: takeawayText(raw, script),
    }),
  },
};

/** Whether a word or phrase can be anchored to this narration. */
export function isSpoken(words: WordTimestamp[], phrase: string): boolean {
  return findWordOffsetMs(words, phrase, 0, -1) >= 0;
}

/** Resolves a model's visual into one that renders, falling back to a text stamp. */
export function parseVisual(
  rawPrimitive: unknown,
  rawProps: unknown,
  chapter: string,
  ctx: PropsContext
): { primitive: PrimitiveType; props: Json } {
  const wanted = text(rawPrimitive).toLowerCase();
  const primitive = (Object.keys(AI_PRIMITIVES) as PrimitiveType[]).find(
    (type) => type.toLowerCase() === wanted
  );
  const raw = isRecord(rawProps) ? rawProps : {};
  const props = primitive && AI_PRIMITIVES[primitive]?.parse(raw, ctx);
  if (primitive && props) return { primitive, props };

  // Renderers fill missing data with samples, which would show viewers invented facts.
  const subText = text(raw.caption) || text(raw.subText);
  return {
    primitive: 'KineticStamp',
    props: {
      eyebrow: text(raw.eyebrow) || text(raw.tag) || 'KEY IDEA',
      bigText: text(raw.title) || text(raw.headline) || chapter,
      ...(subText ? { subText } : {}),
    },
  };
}
