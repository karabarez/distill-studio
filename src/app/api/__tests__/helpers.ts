import { NextRequest } from 'next/server';
import { vi } from 'vitest';

export const jsonRequest = (body: unknown, headers: Record<string, string> = {}) =>
  new NextRequest('http://localhost/api', { method: 'POST', body: JSON.stringify(body), headers });

/** What a browser sends when another website calls this API. */
export const CROSS_ORIGIN = { origin: 'https://evil.example', host: 'localhost:3000' };

/** Clears every variable that changes how the routes behave, whatever the developer has set. */
export function stubCleanEnv() {
  for (const name of [
    'VERCEL',
    'NEXT_PUBLIC_RUNTIME_MODE',
    'OPENAI_API_KEY',
    'GEMINI_API_KEY',
    'ANTHROPIC_API_KEY',
    'ELEVENLABS_API_KEY',
    'GROQ_API_KEY',
    'GROQ_MODEL',
    'OPENROUTER_API_KEY',
    'OPENROUTER_MODEL',
    'FREE_AI_ENABLED',
    'FREE_AI_MAX_PER_DAY',
    'FREE_TTS_MAX_PER_HOUR',
    'OLLAMA_BASE_URL',
    'DISTILL_PYTHON_BIN',
  ]) {
    vi.stubEnv(name, '');
  }
}

/** Replaces fetch with a mock that fails the test unless a reply is set, so nothing goes online. */
export function stubFetch() {
  const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async (url) => {
    throw new Error(`Unexpected network call to ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
