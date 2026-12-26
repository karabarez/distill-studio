import { NextRequest, NextResponse } from 'next/server';
import { CATEGORY_BLUEPRINTS } from '@/engine/categories';
import { parseLanguage } from '@/engine/languages';
import {
  buildDirectorPrompt,
  parseAndNormalizeStoryboard,
  parseLength,
} from '@/engine/storyboard';
import { STYLE_PACKS } from '@/engine/themes';
import { CategoryId, StylePackId } from '@/engine/types';
import {
  consumeQuota,
  FreeAiProvider,
  getClientIp,
  getFreeAiProvider,
  peekQuota,
  refundQuota,
} from '@/server/aiGuard';
import { checkSameOrigin } from '@/server/originGuard';
import { isHosted } from '@/server/runtime';

/** Deep dives can take a few minutes to write. */
export const maxDuration = 300;
const MODEL_TIMEOUT_MS = 280_000;
/** Keeps free runs within the free provider's token limits. */
const FREE_TOPIC_MAX_CHARS = 6000;

const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-6-luna';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-6';

class StoryboardError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: Record<string, unknown> = {}
  ) {
    super(message);
  }
}

const cutOff = () =>
  new StoryboardError('The model ran out of room before finishing. Pick a shorter length.', 502);

/** On a public site a server-side key would be open to every visitor, so only theirs counts. */
function requireKey(provided: unknown, envKey: string | undefined, name: string): string {
  const key = String(provided || (isHosted() ? '' : envKey) || '').trim();
  if (!key) throw new StoryboardError(`Add your ${name} API key to generate a video.`, 400);
  return key;
}

async function postJson(name: string, url: string, headers: HeadersInit, body: unknown) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    throw new StoryboardError(
      timedOut
        ? `${name} took too long to respond. Try a shorter length.`
        : name === 'Ollama'
          ? `Could not reach Ollama at ${new URL(url).origin}. Start it with \`ollama serve\`; it only works on a local install.`
          : `Could not reach ${name}. Check your connection and try again.`,
      timedOut ? 504 : 502,
      { rejected: !timedOut }
    );
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.error) {
    const detail = json?.error?.message ?? json?.error ?? `HTTP ${res.status}`;
    throw new StoryboardError(`${name} error: ${detail}`, 502, { rejected: true });
  }
  return json;
}

/** Calls any OpenAI-compatible chat API in JSON mode. */
async function chatCompletion(
  name: string,
  url: string,
  key: string,
  params: Record<string, unknown>,
  prompt: string
): Promise<string> {
  const json = await postJson(
    name,
    url,
    { Authorization: `Bearer ${key}` },
    {
      ...params,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: prompt }],
    }
  );
  if (json.choices?.[0]?.finish_reason === 'length') throw cutOff();
  return json.choices?.[0]?.message?.content ?? '';
}

async function generateFreeDraft(free: FreeAiProvider, ip: string, prompt: string) {
  const quota = consumeQuota(ip);
  if (!quota.allowed) {
    throw new StoryboardError(
      `You've used all ${quota.limit} free videos for today. Use ChatGPT, Claude, or Gemini instead: it's free and unlimited.`,
      429,
      { code: 'FREE_QUOTA_EXCEEDED', remaining: 0, limit: quota.limit, resetAt: quota.resetAt }
    );
  }
  try {
    const params = { model: free.model, ...free.params };
    const draft = await chatCompletion(free.label, free.url, free.apiKey, params, prompt);
    return { draft, quota };
  } catch (err) {
    // Only rejected requests are free. A cut-off or timed-out reply still cost tokens, and
    // refunding it would let one visitor retry forever.
    const rejected = err instanceof StoryboardError && err.details.rejected === true;
    if (rejected) refundQuota(ip);
    // Provider errors can name the owner's account, so log them instead of showing visitors.
    console.error('[free-ai]', err instanceof Error ? err.message : err);
    throw new StoryboardError(
      rejected
        ? 'Free AI is busy right now, and this try was not counted. Try again in a minute, or use ChatGPT, Claude, or Gemini.'
        : 'Free AI did not finish this one. Try a shorter length, or use ChatGPT, Claude, or Gemini.',
      503,
      { code: 'FREE_AI_BUSY' }
    );
  }
}

async function generateDraft(
  provider: string,
  body: Record<string, unknown>,
  prompt: string
): Promise<string> {
  if (provider === 'openai') {
    const key = requireKey(body.openaiKey, process.env.OPENAI_API_KEY, 'OpenAI');
    const url = 'https://api.openai.com/v1/chat/completions';
    return chatCompletion('OpenAI', url, key, { model: OPENAI_MODEL }, prompt);
  }

  if (provider === 'gemini') {
    const key = requireKey(body.geminiKey, process.env.GEMINI_API_KEY, 'Google Gemini');
    const json = await postJson(
      'Gemini',
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      { 'x-goog-api-key': key },
      {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }
    );
    const candidate = json.candidates?.[0];
    if (candidate?.finishReason === 'MAX_TOKENS') throw cutOff();
    const parts: { text?: string; thought?: boolean }[] = candidate?.content?.parts ?? [];
    return parts.map((p) => (p.thought ? '' : (p.text ?? ''))).join('');
  }

  if (provider === 'anthropic') {
    const key = requireKey(body.anthropicKey, process.env.ANTHROPIC_API_KEY, 'Anthropic');
    const json = await postJson(
      'Anthropic',
      'https://api.anthropic.com/v1/messages',
      { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      {
        model: ANTHROPIC_MODEL,
        max_tokens: 16000,
        messages: [{ role: 'user', content: prompt }],
      }
    );
    if (json.stop_reason === 'max_tokens') throw cutOff();
    if (json.stop_reason === 'refusal') {
      throw new StoryboardError('Claude declined this topic. Rephrase it and try again.', 422);
    }
    // Newer models may return thinking blocks before the text.
    const blocks: { type: string; text?: string }[] = json.content ?? [];
    return blocks.map((b) => (b.type === 'text' ? (b.text ?? '') : '')).join('');
  }

  if (provider === 'ollama') {
    if (isHosted()) {
      throw new StoryboardError('Ollama only works when you run DistillStudio locally.', 400);
    }
    const baseUrl = String(
      body.ollamaUrl || process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434'
    ).replace(/\/+$/, '');
    const json = await postJson(
      'Ollama',
      `${baseUrl}/api/chat`,
      {},
      {
        model: String(body.ollamaModel || 'llama3.1'),
        format: 'json',
        stream: false,
        // Ollama's small default context would silently cut off the prompt.
        options: { num_ctx: 16384 },
        messages: [{ role: 'user', content: prompt }],
      }
    );
    if (json.done_reason === 'length') throw cutOff();
    return json.message?.content ?? '';
  }

  throw new StoryboardError(`Unknown AI provider "${provider}".`, 400);
}

/** Live status of the free AI for this visitor. */
export async function GET(req: NextRequest) {
  const free = getFreeAiProvider();
  const { remaining, limit } = peekQuota(getClientIp(req.headers));
  return NextResponse.json(
    {
      freeAiAvailable: free !== null,
      providerLabel: free?.label ?? null,
      remaining: free ? remaining : 0,
      limit,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  const crossOrigin = checkSameOrigin(req);
  if (crossOrigin) return crossOrigin;

  try {
    const body = await req.json();
    const topic = String(body.topic || '').trim();
    if (!topic) throw new StoryboardError('Topic or script is required.', 400);

    const category: CategoryId = Object.hasOwn(CATEGORY_BLUEPRINTS, body.category)
      ? body.category
      : 'psychology';
    const blueprint = CATEGORY_BLUEPRINTS[category];
    const stylePack: StylePackId = Object.hasOwn(STYLE_PACKS, body.stylePack)
      ? body.stylePack
      : blueprint.defaultStylePack;
    const length = parseLength(body.length);
    const provider = String(body.provider || 'free').toLowerCase();
    const language = parseLanguage(body.language);
    const prompt = buildDirectorPrompt({ topic, category, length, language });
    // The studio swaps in the user's own brand kit, which never leaves the browser.
    const { brand } = blueprint.createStarterProject();
    const build = (draft: string) =>
      parseAndNormalizeStoryboard(draft, { category, stylePack, brand, length, source: topic });

    if (provider !== 'free') {
      return NextResponse.json({ project: build(await generateDraft(provider, body, prompt)) });
    }

    const free = getFreeAiProvider();
    if (!free) {
      throw new StoryboardError(
        'Free AI is not available on this site. Use ChatGPT, Claude, or Gemini instead: no API key needed.',
        503,
        { code: 'FREE_AI_UNAVAILABLE' }
      );
    }
    if (topic.length > FREE_TOPIC_MAX_CHARS) {
      throw new StoryboardError(
        `Free AI accepts up to ${FREE_TOPIC_MAX_CHARS.toLocaleString('en-US')} characters. Shorten your text, or use ChatGPT, Claude, or Gemini.`,
        413,
        { code: 'TOPIC_TOO_LONG' }
      );
    }
    const { draft, quota } = await generateFreeDraft(free, getClientIp(req.headers), prompt);
    return NextResponse.json({
      project: build(draft),
      remaining: quota.remaining,
      limit: quota.limit,
    });
  } catch (err) {
    const known = err instanceof StoryboardError;
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Failed to generate storyboard.',
        ...(known ? err.details : {}),
      },
      { status: known ? err.status : 500 }
    );
  }
}
