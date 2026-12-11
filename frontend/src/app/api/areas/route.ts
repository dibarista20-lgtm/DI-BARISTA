import { NextRequest, NextResponse } from 'next/server';
import { GOVERNORATES } from '@/lib/egypt';
import { getServerEnv } from '@/lib/env';

export type DeliveryArea = { id: string; en: string; ar: string };

/** GET /api/areas?governorate=Cairo: areas the courier (Bosta) delivers to, for checkout suggestions */
export async function GET(request: NextRequest) {
  const governorate = GOVERNORATES.find((g) => g.en === request.nextUrl.searchParams.get('governorate'))?.en;
  if (!governorate) return NextResponse.json({ areas: [] });
  try {
    const res = await fetch(
      `${getServerEnv().nestApiUrl}/courier/areas?governorate=${encodeURIComponent(governorate)}`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) },
    );
    const json = (await res.json().catch(() => null)) as { data?: DeliveryArea[] } | null;
    const areas = (json?.data || []).map(({ id, en, ar }) => ({ id, en, ar }));
    return NextResponse.json(
      { areas },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } },
    );
  } catch {
    return NextResponse.json({ areas: [] });
  }
}
