import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { checkSameOrigin } from '../originGuard';

const check = (headers: Record<string, string>) =>
  checkSameOrigin(new NextRequest('http://localhost:3000/api', { method: 'POST', headers }));

describe('checkSameOrigin', () => {
  it.each([
    ['the same host', { origin: 'http://localhost:3000', host: 'localhost:3000' }],
    ['another case', { origin: 'https://App.Example', host: 'aPP.example' }],
    ['no origin', { host: 'localhost:3000' }],
    ['a proxy', { origin: 'https://app.example', host: '10.0.0.2:3000', 'x-forwarded-host': 'app.example, inner' }],
  ])('allows %s', (_, headers) => {
    expect(check(headers as Record<string, string>)).toBeNull();
  });

  it.each([
    ['another site', { origin: 'https://evil.example', host: 'localhost:3000' }],
    ['another port', { origin: 'http://localhost:4000', host: 'localhost:3000' }],
    ['a lookalike', { origin: 'https://app.example.evil.example', host: 'app.example' }],
    ['a null origin', { origin: 'null', host: 'localhost:3000' }],
    ['a malformed origin', { origin: 'not a url', host: 'not a url' }],
    ['an opaque origin and no host', { origin: 'file://' }],
    ['the inner host behind a proxy', { origin: 'http://10.0.0.2', host: '10.0.0.2', 'x-forwarded-host': 'app.example' }],
  ])('rejects %s', async (_, headers) => {
    const res = check(headers as Record<string, string>);
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({ error: 'Cross-origin requests are not allowed.' });
  });
});
