import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetQuotas } from '@/server/aiGuard';
import { GET, POST } from '../ai/storyboard/route';
import { CROSS_ORIGIN, jsonRequest, stubCleanEnv, stubFetch } from './helpers';

const DRAFT = JSON.stringify({
  title: 'Tides',
  beats: [
    { script: 'The moon pulls the ocean toward it.', primitive: 'KineticStamp', props: { bigText: 'TIDES' } },
  ],
});
const chatReply = (content = DRAFT, finish_reason = 'stop') =>
  Response.json({ choices: [{ finish_reason, message: { content } }] });

const FROM = { 'x-forwarded-for': '1.2.3.4' };
const post = async (body: unknown, headers: Record<string, string> = FROM) => {
  const res = await POST(jsonRequest(body, headers));
  return { status: res.status, json: await res.json() };
};
const getStatus = async (headers: Record<string, string> = FROM) =>
  (await GET(new NextRequest('http://localhost/api/ai/storyboard', { headers }))).json();

describe('/api/ai/storyboard', () => {
  let fetchMock: ReturnType<typeof stubFetch>;
  const sentBody = () => JSON.parse(String(fetchMock.mock.calls[0][1].body));
  beforeEach(() => {
    resetQuotas();
    stubCleanEnv();
    fetchMock = stubFetch();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('free AI', () => {
    it('reports whether free AI is available', async () => {
      expect(await getStatus()).toEqual({
        freeAiAvailable: false,
        providerLabel: null,
        remaining: 0,
        limit: 3,
      });
      vi.stubEnv('GROQ_API_KEY', 'server-key');
      expect(await getStatus()).toEqual({
        freeAiAvailable: true,
        providerLabel: 'Groq',
        remaining: 3,
        limit: 3,
      });
    });

    it.each([
      ['GROQ_API_KEY', 'https://api.groq.com/openai/v1/chat/completions', 'openai/gpt-oss-120b'],
      [
        'OPENROUTER_API_KEY',
        'https://openrouter.ai/api/v1/chat/completions',
        'deepseek/deepseek-chat-v3-0324',
      ],
    ])('builds a project with %s', async (name, url, model) => {
      vi.stubEnv(name, 'server-key');
      fetchMock.mockResolvedValue(chatReply());
      const { status, json } = await post({
        topic: 'Tides',
        category: 'science',
        length: 'short',
        language: 'es',
      });

      expect(status).toBe(200);
      expect(json).toMatchObject({
        project: { title: 'Tides', category: 'science', aspect: '9:16' },
        remaining: 2,
        limit: 3,
      });
      expect(JSON.stringify(json)).not.toContain('server-key');
      expect(fetchMock.mock.calls[0][0]).toBe(url);
      expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
        Authorization: 'Bearer server-key',
      });
      expect(sentBody()).toMatchObject({ model, response_format: { type: 'json_object' } });
      expect(sentBody().messages[0].content).toMatch(/LANGUAGE: Spanish[\s\S]*exactly 3 beats[\s\S]*Tides$/);
    });

    it('returns 429 once the daily quota is used, per visitor', async () => {
      vi.stubEnv('GROQ_API_KEY', 'server-key');
      vi.stubEnv('FREE_AI_MAX_PER_DAY', '1');
      fetchMock.mockImplementation(async () => chatReply());
      expect((await post({ topic: 'Tides' })).status).toBe(200);
      expect(await post({ topic: 'Tides' })).toMatchObject({
        status: 429,
        json: { code: 'FREE_QUOTA_EXCEEDED', remaining: 0, limit: 1 },
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect((await getStatus()).remaining).toBe(0);
      expect((await post({ topic: 'Tides' }, { 'x-forwarded-for': '5.6.7.8' })).status).toBe(200);
    });

    it('turns off with FREE_AI_ENABLED=false', async () => {
      vi.stubEnv('GROQ_API_KEY', 'server-key');
      vi.stubEnv('FREE_AI_ENABLED', 'false');
      expect((await getStatus()).freeAiAvailable).toBe(false);
      expect(await post({ topic: 'Tides' })).toMatchObject({
        status: 503,
        json: { code: 'FREE_AI_UNAVAILABLE' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refunds rejected requests and hides provider details', async () => {
      vi.stubEnv('GROQ_API_KEY', 'server-key');
      fetchMock.mockResolvedValue(
        Response.json({ error: { message: 'Limit for org_secret' } }, { status: 429 })
      );
      const { status, json } = await post({ topic: 'Tides' });
      expect(status).toBe(503);
      expect(json.code).toBe('FREE_AI_BUSY');
      expect(JSON.stringify(json)).not.toContain('org_secret');
      expect((await getStatus()).remaining).toBe(3);
    });

    it('counts cut-off replies, because they cost tokens', async () => {
      vi.stubEnv('GROQ_API_KEY', 'server-key');
      fetchMock.mockResolvedValue(chatReply('{', 'length'));
      expect((await post({ topic: 'Tides' })).status).toBe(503);
      expect((await getStatus()).remaining).toBe(2);
    });
  });

  it('refuses requests from other websites before using any quota', async () => {
    vi.stubEnv('GROQ_API_KEY', 'server-key');
    expect((await post({ topic: 'Tides' }, { ...FROM, ...CROSS_ORIGIN })).status).toBe(403);
    expect((await getStatus()).remaining).toBe(3);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('writes OpenAI scripts with gpt-6-luna by default', async () => {
    fetchMock.mockResolvedValue(chatReply());
    expect((await post({ topic: 'Tides', provider: 'openai', openaiKey: 'k' })).status).toBe(200);
    expect(sentBody().model).toBe('gpt-6-luna');
  });

  it('rejects empty topics, oversized free topics, and unknown providers', async () => {
    expect(await post({ topic: ' ' })).toMatchObject({ status: 400 });
    expect((await post({ topic: 'x', provider: 'zzz' })).status).toBe(400);
    vi.stubEnv('GROQ_API_KEY', 'server-key');
    expect(await post({ topic: 'x'.repeat(6001) })).toMatchObject({
      status: 413,
      json: { code: 'TOPIC_TOO_LONG' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('advanced providers', () => {
    it.each([
      ['openai', { openaiKey: 'k' }, 'api.openai.com', () => chatReply()],
      [
        'gemini',
        { geminiKey: 'k' },
        'generativelanguage.googleapis.com',
        () =>
          Response.json({
            candidates: [{ content: { parts: [{ text: 'hmm', thought: true }, { text: DRAFT }] } }],
          }),
      ],
      [
        'anthropic',
        { anthropicKey: 'k' },
        'api.anthropic.com',
        () => Response.json({ content: [{ type: 'thinking' }, { type: 'text', text: DRAFT }] }),
      ],
      [
        'ollama',
        { ollamaUrl: 'http://127.0.0.1:9/' },
        '127.0.0.1:9',
        () => Response.json({ message: { content: DRAFT } }),
      ],
    ])('builds a project with %s without using free runs', async (provider, keys, host, reply) => {
      fetchMock.mockResolvedValue(reply());
      const { status, json } = await post({ topic: 'Tides', provider, ...keys });
      expect(status).toBe(200);
      expect(json.project.title).toBe('Tides');
      expect(new URL(fetchMock.mock.calls[0][0]).host).toBe(host);
      vi.stubEnv('GROQ_API_KEY', 'server-key');
      expect((await getStatus()).remaining).toBe(3);
    });

    it.each(['openai', 'gemini', 'anthropic'])('asks for a %s key', async (provider) => {
      expect((await post({ topic: 'Tides', provider })).status).toBe(400);
    });

    it('uses server keys locally but never on a hosted site', async () => {
      vi.stubEnv('OPENAI_API_KEY', 'server-key');
      fetchMock.mockImplementation(async () => chatReply());
      expect((await post({ topic: 'Tides', provider: 'openai' })).status).toBe(200);
      vi.stubEnv('VERCEL', '1');
      expect((await post({ topic: 'Tides', provider: 'openai' })).status).toBe(400);
      expect((await post({ topic: 'Tides', provider: 'ollama' })).status).toBe(400);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['openai', chatReply('{', 'length'), 502, /ran out of room/],
      ['openai', chatReply('no json here'), 500, /No storyboard JSON/],
      ['gemini', Response.json({ candidates: [{ finishReason: 'MAX_TOKENS' }] }), 502, /room/],
      ['anthropic', Response.json({ stop_reason: 'max_tokens' }), 502, /room/],
      ['anthropic', Response.json({ stop_reason: 'refusal' }), 422, /declined/],
      ['anthropic', new Response('<html>', { status: 500 }), 502, /HTTP 500/],
    ])('explains a failed %s reply', async (provider, reply, status, message) => {
      fetchMock.mockResolvedValue(reply);
      const keys = { openaiKey: 'k', geminiKey: 'k', anthropicKey: 'k' };
      const result = await post({ topic: 'Tides', provider, ...keys });
      expect(result.status).toBe(status);
      expect(result.json.error).toMatch(message);
    });

    it('explains timeouts and an unreachable Ollama', async () => {
      fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
      expect((await post({ topic: 'x', provider: 'openai', openaiKey: 'k' })).status).toBe(504);
      fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
      expect((await post({ topic: 'x', provider: 'ollama' })).json.error).toMatch(/ollama serve/);
    });
  });
});
