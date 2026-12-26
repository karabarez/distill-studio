import { isIPv6 } from 'node:net';

/**
 * Guards the free, server-paid AI. Counts live in memory, so each server instance keeps its own and
 * a restart clears them. Set a spending limit with the AI provider as the hard cap on cost.
 */
const WINDOW_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_PER_DAY = 3;
const PRUNE_ABOVE = 5000;

type Env = Record<string, string | undefined>;

export interface QuotaStatus {
  allowed: boolean;
  remaining: number;
  limit: number;
  /** Epoch milliseconds when the visitor's window resets. */
  resetAt: number;
}

export interface FreeAiProvider {
  label: string;
  url: string;
  apiKey: string;
  model: string;
  /** Extra request fields this provider needs. */
  params: Record<string, unknown>;
}

type Usage = Map<string, { count: number; resetAt: number }>;

// Kept on globalThis because `next dev` reloads this module, which would reset every count.
const store = globalThis as typeof globalThis & { __freeAiUsage?: Usage };
const usage: Usage = (store.__freeAiUsage ??= new Map());

/** The configured free provider, or null when no key is set or the kill switch is on. */
export function getFreeAiProvider(env: Env = process.env): FreeAiProvider | null {
  if (/^(false|0|off|no)$/i.test(env.FREE_AI_ENABLED?.trim() ?? '')) return null;

  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    const model = env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b';
    return {
      label: 'Groq',
      url: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: groqKey,
      model,
      // Reasoning counts toward Groq's per-minute token limit, so keep it short.
      params: model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {},
    };
  }

  const openRouterKey = env.OPENROUTER_API_KEY?.trim();
  if (openRouterKey) {
    return {
      label: 'OpenRouter',
      url: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: openRouterKey,
      model: env.OPENROUTER_MODEL?.trim() || 'deepseek/deepseek-chat-v3-0324',
      params: { max_tokens: 12000 },
    };
  }
  return null;
}

function dailyLimit(env: Env): number {
  const raw = env.FREE_AI_MAX_PER_DAY?.trim();
  const parsed = Number(raw);
  return raw && Number.isInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_MAX_PER_DAY;
}

function status(ip: string, env: Env, now: number): QuotaStatus {
  const limit = dailyLimit(env);
  const entry = usage.get(ip);
  const active = entry && entry.resetAt > now ? entry : undefined;
  const remaining = Math.max(0, limit - (active?.count ?? 0));
  return {
    allowed: remaining > 0,
    remaining,
    limit,
    resetAt: active?.resetAt ?? now + WINDOW_MS,
  };
}

/** Reads a visitor's quota without using any. */
export function peekQuota(ip: string, env: Env = process.env, now = Date.now()): QuotaStatus {
  return status(ip, env, now);
}

/** Uses one free run if any are left. `remaining` already reflects it. */
export function consumeQuota(ip: string, env: Env = process.env, now = Date.now()): QuotaStatus {
  const before = status(ip, env, now);
  if (!before.allowed) return before;

  if (usage.size > PRUNE_ABOVE) {
    for (const [key, entry] of usage) if (entry.resetAt <= now) usage.delete(key);
  }
  usage.set(ip, { count: before.limit - before.remaining + 1, resetAt: before.resetAt });
  return { ...before, remaining: before.remaining - 1 };
}

/** Gives a run back when the provider failed before producing anything. */
export function refundQuota(ip: string): void {
  const entry = usage.get(ip);
  if (entry && entry.count > 0) entry.count--;
}

export function resetQuotas(): void {
  usage.clear();
}

/** IPv6 visitors control a whole /64 block, so count the block as one visitor. */
function normalizeIp(ip: string): string {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!isIPv6(ip)) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const before = head.split(':').filter(Boolean);
  const after = (tail ?? '').split(':').filter(Boolean);
  const zeros = Array<string>(Math.max(0, 8 - before.length - after.length)).fill('0');
  return `${[...before, ...zeros, ...after].slice(0, 4).join(':')}::/64`;
}

/**
 * The visitor's address. Vercel sets x-real-ip itself. Elsewhere, only the last x-forwarded-for
 * entry was added by our own proxy; visitors can forge the earlier ones.
 */
export function getClientIp(headers: Headers, env: Env = process.env): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',').at(-1)?.trim();
  const ip = (env.VERCEL && headers.get('x-real-ip')?.trim()) || forwarded;
  return ip ? normalizeIp(ip) : 'unknown';
}
