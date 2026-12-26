import { beforeEach, expect, it } from 'vitest';
import { consumeTtsQuota, resetTtsQuotas } from '../ttsGuard';

const HOUR = 60 * 60 * 1000;
beforeEach(resetTtsQuotas);

it('counts each visitor separately and starts over after an hour', () => {
  const env = { FREE_TTS_MAX_PER_HOUR: '2' };
  const use = (ip: string, now: number) => consumeTtsQuota(ip, env, now);
  expect([use('a', 0).allowed, use('a', 1000).allowed]).toEqual([true, true]);
  expect(use('a', HOUR - 30_000)).toEqual({ allowed: false, limit: 2, retryAfterSec: 30 });
  expect(use('b', 2000).allowed).toBe(true);
  expect(use('a', HOUR).allowed).toBe(true);
});

it.each([
  [undefined, 60], ['', 60], ['abc', 60], ['-1', 60], ['1.5', 60], ['0', 0], ['5', 5],
])('reads the limit %j as %i', (value, limit) => {
  expect(consumeTtsQuota('a', { FREE_TTS_MAX_PER_HOUR: value }, 0)).toMatchObject({
    limit,
    allowed: limit > 0,
  });
});

it('forgets old visitors when there are many', () => {
  for (let i = 0; i <= 5001; i++) consumeTtsQuota(`old-${i}`, {}, 0);
  expect(consumeTtsQuota('new', {}, HOUR).allowed).toBe(true);
});
