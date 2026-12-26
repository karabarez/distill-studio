import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeQuota,
  getClientIp,
  getFreeAiProvider,
  peekQuota,
  refundQuota,
  resetQuotas,
} from '../aiGuard';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

describe('per-IP daily quota', () => {
  beforeEach(resetQuotas);

  it('allows three runs per IP by default, then blocks', () => {
    const runs = [1, 2, 3, 4].map(() => consumeQuota('1.1.1.1', {}, NOW));
    expect(runs.map((r) => [r.allowed, r.remaining])).toEqual([
      [true, 2],
      [true, 1],
      [true, 0],
      [false, 0],
    ]);
    expect(runs[3]).toMatchObject({ limit: 3, resetAt: NOW + DAY_MS });
    expect(consumeQuota('2.2.2.2', {}, NOW).allowed).toBe(true);
  });

  it('resets 24 hours after the first run', () => {
    const env = { FREE_AI_MAX_PER_DAY: '1' };
    consumeQuota('1.1.1.1', env, NOW);
    expect(consumeQuota('1.1.1.1', env, NOW + DAY_MS - 1).allowed).toBe(false);
    expect(consumeQuota('1.1.1.1', env, NOW + DAY_MS)).toMatchObject({
      allowed: true,
      resetAt: NOW + 2 * DAY_MS,
    });
  });

  it('peeks without using a run, and refunds failed ones', () => {
    expect(peekQuota('1.1.1.1', {}, NOW).remaining).toBe(3);
    consumeQuota('1.1.1.1', {}, NOW);
    expect(peekQuota('1.1.1.1', {}, NOW).remaining).toBe(2);
    refundQuota('1.1.1.1');
    refundQuota('1.1.1.1');
    expect(peekQuota('1.1.1.1', {}, NOW).remaining).toBe(3);
  });

  it.each([
    ['5', 5],
    ['0', 0],
    ['', 3],
    ['-1', 3],
    ['lots', 3],
  ])('reads FREE_AI_MAX_PER_DAY=%j as %d', (value, limit) => {
    expect(peekQuota('1.1.1.1', { FREE_AI_MAX_PER_DAY: value }, NOW).limit).toBe(limit);
  });
});

describe('free provider selection', () => {
  it('is off without a key and on with one', () => {
    expect(getFreeAiProvider({})).toBeNull();
    expect(getFreeAiProvider({ GROQ_API_KEY: 'g' })?.label).toBe('Groq');
    expect(getFreeAiProvider({ OPENROUTER_API_KEY: 'o' })).toMatchObject({
      label: 'OpenRouter',
      model: 'deepseek/deepseek-chat-v3-0324',
    });
  });

  it('prefers Groq and honors model overrides', () => {
    const env = { GROQ_API_KEY: 'g', OPENROUTER_API_KEY: 'o', GROQ_MODEL: 'custom/model' };
    expect(getFreeAiProvider(env)).toMatchObject({ label: 'Groq', model: 'custom/model' });
  });

  it.each(['false', 'FALSE', '0', 'off'])('is switched off by FREE_AI_ENABLED=%s', (value) => {
    expect(getFreeAiProvider({ GROQ_API_KEY: 'g', FREE_AI_ENABLED: value })).toBeNull();
  });
});

describe('getClientIp', () => {
  const ip = (headers: Record<string, string>, env = {}) => getClientIp(new Headers(headers), env);

  it('ignores forged forwarded addresses', () => {
    expect(ip({ 'x-forwarded-for': '9.9.9.9, 1.2.3.4' })).toBe('1.2.3.4');
    expect(ip({ 'x-forwarded-for': '9.9.9.9', 'x-real-ip': '1.2.3.4' }, { VERCEL: '1' })).toBe(
      '1.2.3.4'
    );
    expect(ip({ 'x-real-ip': '9.9.9.9' })).toBe('unknown');
  });

  it('groups IPv6 addresses by /64 and unwraps mapped IPv4', () => {
    expect(ip({ 'x-forwarded-for': '2001:db8:1:2:aaaa::1' })).toBe('2001:db8:1:2::/64');
    expect(ip({ 'x-forwarded-for': '2001:db8:1:2:bbbb:0:0:9' })).toBe('2001:db8:1:2::/64');
    expect(ip({ 'x-forwarded-for': '::ffff:1.2.3.4' })).toBe('1.2.3.4');
    expect(ip({ 'x-forwarded-for': '::1' })).toBe('0:0:0:0::/64');
  });
});
