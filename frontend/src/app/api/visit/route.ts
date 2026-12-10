import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE } from '@/lib/auth';
import { nestFetch } from '@/lib/nest-client';

const ID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * POST { visitorId, sessionId, path, referrer?, utm? } from the storefront's
 * visit tracker. Forwarded to the API with the browser's user agent so it can
 * tell device and browser; the team's own visits (dashboard signed in) are
 * marked so they aren't counted. Always answers 204: tracking never breaks a page.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const visitorId = typeof body?.visitorId === 'string' ? body.visitorId : '';
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : '';
  const path = typeof body?.path === 'string' ? body.path.slice(0, 300) : '';
  if (!ID.test(visitorId) || !ID.test(sessionId) || !path.startsWith('/')) {
    return new NextResponse(null, { status: 204 });
  }
  const referrer = typeof body?.referrer === 'string' && body.referrer ? body.referrer.slice(0, 500) : undefined;
  const utm = typeof body?.utm === 'string' && body.utm ? body.utm.slice(0, 60) : undefined;
  const country = request.headers.get('cf-ipcountry') ?? request.headers.get('x-vercel-ip-country');

  try {
    await nestFetch('/analytics/visit', {
      method: 'POST',
      body: { visitorId, sessionId, path, referrer, utm },
      request,
      headers: {
        'x-visitor-ua': (request.headers.get('user-agent') ?? '').slice(0, 400),
        'x-visitor-staff': request.cookies.has(ADMIN_SESSION_COOKIE) ? '1' : '0',
        ...(country ? { 'x-country-code': country } : {}),
      },
    });
  } catch {
    // The page view is lost, the page isn't.
  }
  return new NextResponse(null, { status: 204 });
}
