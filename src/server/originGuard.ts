import { NextRequest, NextResponse } from 'next/server';

/**
 * Stops other websites from using a visitor's browser to call this API, such as starting renders on
 * a local install. Browsers always send Origin with a cross-site POST; tools like curl do not.
 */
export function checkSameOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get('origin');
  if (origin === null) return null;

  const forwarded = req.headers.get('x-forwarded-host')?.split(',')[0].trim();
  const host = (forwarded || req.headers.get('host') || '').toLowerCase();
  // `URL.host` is already lowercase. "null" and malformed origins do not parse.
  const originHost = URL.canParse(origin) ? new URL(origin).host : '';
  if (originHost && originHost === host) return null;

  return NextResponse.json({ error: 'Cross-origin requests are not allowed.' }, { status: 403 });
}
