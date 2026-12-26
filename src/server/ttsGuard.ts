/**
 * Limits free Edge-TTS on hosted sites, so one visitor cannot get the server's IP blocked by
 * Microsoft. Counts live in memory: each server instance keeps its own and a restart clears them.
 */
const WINDOW_MS = 60 * 60 * 1000;
const DEFAULT_MAX_PER_HOUR = 60;
const PRUNE_ABOVE = 5000;

type Env = Record<string, string | undefined>;
type Usage = Map<string, { count: number; resetAt: number }>;

// Kept on globalThis because `next dev` reloads this module, which would reset every count.
const store = globalThis as typeof globalThis & { __freeTtsUsage?: Usage };
const usage: Usage = (store.__freeTtsUsage ??= new Map());

function hourlyLimit(env: Env): number {
  const raw = env.FREE_TTS_MAX_PER_HOUR?.trim();
  const parsed = Number(raw);
  return raw && Number.isInteger(parsed) && parsed >= 0 ? parsed : DEFAULT_MAX_PER_HOUR;
}

/** Counts one request, unless the visitor is over the limit. */
export function consumeTtsQuota(ip: string, env: Env = process.env, now = Date.now()) {
  const limit = hourlyLimit(env);
  const saved = usage.get(ip);
  const entry = saved && saved.resetAt > now ? saved : { count: 0, resetAt: now + WINDOW_MS };
  const allowed = entry.count < limit;
  if (allowed) {
    if (usage.size > PRUNE_ABOVE) {
      for (const [key, { resetAt }] of usage) if (resetAt <= now) usage.delete(key);
    }
    usage.set(ip, { ...entry, count: entry.count + 1 });
  }
  return { allowed, limit, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
}

export function resetTtsQuotas(): void {
  usage.clear();
}
