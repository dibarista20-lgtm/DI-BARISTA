import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { runInBackground } from '../../common/utilities/background';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsService } from './analytics.service';
import type { RangeQueryDto, TrackVisitDto } from './dto';

const TZ = 'Africa/Cairo';
/** createdAt is stored in UTC; days use the store's clock */
const LOCAL = Prisma.sql`(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})`;

const BOT =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|embedly|python|curl|wget|axios|node-fetch|go-http|undici/i;

/** Named sites a visit can come from, matched on the referrer's host. */
const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)(instagram\.com|ig\.me)$/, 'Instagram'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'Facebook'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'X'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)snapchat\.com$/, 'Snapchat'],
  [/(^|\.)paymob\.com$/, 'Paymob'],
  [/(^|\.)chatgpt\.com$|(^|\.)openai\.com$/, 'ChatGPT'],
];
const UTM: Record<string, string> = {
  ig: 'Instagram',
  instagram: 'Instagram',
  fb: 'Facebook',
  facebook: 'Facebook',
  google: 'Google',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
  wa: 'WhatsApp',
  twitter: 'X',
  x: 'X',
  snapchat: 'Snapchat',
};

/** Where a visit came from: UTM tag first, then the referring site, else "Direct". */
export function sourceOf(referrer: string | undefined, utm: string | undefined, ownHosts: string[]): string {
  const tag = utm?.trim().toLowerCase();
  if (tag) return UTM[tag] ?? tag.slice(0, 40);
  if (!referrer) return 'Direct';
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'Direct';
  }
  if (ownHosts.some((h) => host === h || host.endsWith(`.${h}`))) return 'Direct';
  return SOURCES.find(([re]) => re.test(host))?.[1] ?? host;
}

/** Device type, browser and OS from a user agent (enough for the dashboard, no library). */
export function deviceOf(ua: string) {
  const device = /ipad|tablet|(android(?!.*mobile))/i.test(ua) ? 'Tablet' : /mobi|iphone|ipod|android/i.test(ua) ? 'Mobile' : 'Desktop';
  const browser = /instagram/i.test(ua)
    ? 'Instagram app'
    : /FBAN|FBAV|FB_IAB/.test(ua)
      ? 'Facebook app'
      : /tiktok|musical_ly|bytedance/i.test(ua)
        ? 'TikTok app'
        : /edg\//i.test(ua)
          ? 'Edge'
          : /opr\/|opera/i.test(ua)
            ? 'Opera'
            : /samsungbrowser/i.test(ua)
              ? 'Samsung Internet'
              : /firefox|fxios/i.test(ua)
                ? 'Firefox'
                : /chrome|crios/i.test(ua)
                  ? 'Chrome'
                  : /safari/i.test(ua)
                    ? 'Safari'
                    : null;
  const os = /iphone|ipad|ipod/i.test(ua)
    ? 'iOS'
    : /android/i.test(ua)
      ? 'Android'
      : /windows/i.test(ua)
        ? 'Windows'
        : /mac os x|macintosh/i.test(ua)
          ? 'macOS'
          : /linux/i.test(ua)
            ? 'Linux'
            : null;
  return { device, browser, os };
}

export interface VisitContext {
  userAgent?: string;
  userId?: string;
  isStaff: boolean;
  country?: string;
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Storefront visitor counts for the dashboard. */
@Injectable()
export class VisitorsService {
  private readonly ownHosts = ['dibarista.com', 'dibarista.ae', 'localhost'];

  constructor(private readonly prisma: PrismaService) {}

  /** Records one page view in the background. Bots and the store's own team are not counted. */
  track(dto: TrackVisitDto, ctx: VisitContext): void {
    const ua = ctx.userAgent ?? '';
    if (ctx.isStaff || !ua || BOT.test(ua)) return;
    const { device, browser, os } = deviceOf(ua);
    runInBackground(
      this.prisma.siteVisit.create({
        data: {
          visitorId: dto.visitorId,
          sessionId: dto.sessionId,
          userId: ctx.userId ?? null,
          path: dto.path,
          referrer: dto.referrer?.slice(0, 500) || null,
          source: sourceOf(dto.referrer, dto.utm, this.ownHosts),
          device,
          browser,
          os,
          country: ctx.country ?? null,
        },
      }),
      'site-visit',
    );
  }

  async summary(query: RangeQueryDto) {
    const { from, to } = AnalyticsService.range(query);
    const [totals, daily, pages, sources, devices, browsers, countries, recent, products] = await Promise.all([
      this.totals(from, to),
      this.daily(from, to),
      this.countBy('path', from, to, 10),
      this.countBy('source', from, to, 8),
      this.countBy('device', from, to, 3),
      this.countBy('browser', from, to, 6),
      this.countBy('country', from, to, 8),
      this.recentSessions(from, to, 40),
      this.productVisitors(from, to),
    ]);
    return { totals, daily, pages, sources, devices, browsers, countries, recent, products };
  }

  /** Visitors, visits and page views in [from, to], plus who is on the site now and today. */
  private async totals(from: Date, to: Date) {
    const [row] = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT COUNT(DISTINCT "visitorId") AS visitors,
             COUNT(DISTINCT "sessionId") AS sessions,
             COUNT(*) AS page_views,
             COUNT(DISTINCT "userId") AS signed_in,
             COUNT(DISTINCT "visitorId") FILTER (WHERE "visitorId" IN (
               SELECT "visitorId" FROM site_visits WHERE "createdAt" < ${from})) AS returning,
             (SELECT COUNT(DISTINCT "visitorId") FROM site_visits
               WHERE "createdAt" >= ${new Date(Date.now() - 5 * 60_000)}) AS online_now,
             (SELECT COUNT(DISTINCT "visitorId") FROM site_visits
               WHERE ${LOCAL} >= date_trunc('day', now() AT TIME ZONE ${TZ})) AS today
      FROM site_visits WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}`;
    return {
      visitors: n(row?.visitors),
      sessions: n(row?.sessions),
      pageViews: n(row?.page_views),
      signedIn: n(row?.signed_in),
      returning: n(row?.returning),
      onlineNow: n(row?.online_now),
      today: n(row?.today),
    };
  }

  /** One point per Cairo day in [from, to], empty days included. */
  private async daily(from: Date, to: Date) {
    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH days AS (
        SELECT generate_series(date_trunc('day', (${from}::timestamp AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}),
                               date_trunc('day', (${to}::timestamp AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}), interval '1 day') AS day
      ), v AS (
        SELECT date_trunc('day', ${LOCAL}) AS day, "visitorId"
        FROM site_visits WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             COUNT(DISTINCT v."visitorId") AS visitors,
             COUNT(v."visitorId") AS page_views
      FROM days d LEFT JOIN v ON v.day = d.day
      GROUP BY d.day ORDER BY d.day`;
    return rows.map((r) => ({ date: String(r.date), visitors: n(r.visitors), pageViews: n(r.page_views) }));
  }

  /** Visitors (and views) per value of one column, biggest first. */
  private async countBy(column: 'path' | 'source' | 'device' | 'browser' | 'country', from: Date, to: Date, limit = 10) {
    const col = Prisma.raw(`"${column}"`);
    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT ${col} AS key, COUNT(DISTINCT "visitorId") AS visitors, COUNT(*) AS views
      FROM site_visits
      WHERE "createdAt" >= ${from} AND "createdAt" <= ${to} AND ${col} IS NOT NULL
      GROUP BY ${col} ORDER BY visitors DESC, views DESC LIMIT ${limit}`;
    return rows.map((r) => ({ key: String(r.key), visitors: n(r.visitors), views: n(r.views) }));
  }

  /** Every live product with how many visitors opened its page, most visited first. */
  private async productVisitors(from: Date, to: Date, limit = 50) {
    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT p.id, p.name, p."nameAr", p.slug, p."imageUrls"[1] AS image,
             COUNT(DISTINCT v."visitorId") AS visitors,
             COUNT(v.id) AS views
      FROM products p
      LEFT JOIN site_visits v
        ON v.path = '/products/' || p.slug AND v."createdAt" >= ${from} AND v."createdAt" <= ${to}
      WHERE p."deletedAt" IS NULL AND p."isActive"
      GROUP BY p.id
      ORDER BY visitors DESC, views DESC, p.name
      LIMIT ${limit}`;
    return rows.map((r) => ({
      productId: String(r.id),
      name: String(r.name),
      nameAr: str(r.nameAr),
      slug: String(r.slug),
      image: str(r.image),
      visitors: n(r.visitors),
      views: n(r.views),
    }));
  }

  /** The latest visits (one row per tab session), with the customer's name when signed in. */
  private async recentSessions(from: Date, to: Date, limit = 40) {
    const rows = await this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      WITH s AS (
        SELECT "sessionId",
               MIN("visitorId") AS visitor_id,
               (array_agg("userId") FILTER (WHERE "userId" IS NOT NULL))[1] AS user_id,
               MIN("createdAt") AS started_at,
               MAX("createdAt") AS last_seen,
               COUNT(*) AS pages,
               (array_agg(path ORDER BY "createdAt"))[1] AS landing,
               (array_agg(path ORDER BY "createdAt" DESC))[1] AS last_path,
               (array_agg(source ORDER BY "createdAt"))[1] AS source,
               (array_agg(device ORDER BY "createdAt"))[1] AS device,
               (array_agg(browser ORDER BY "createdAt"))[1] AS browser,
               (array_agg(os ORDER BY "createdAt"))[1] AS os,
               (array_agg(country ORDER BY "createdAt"))[1] AS country
        FROM site_visits
        WHERE "createdAt" >= ${from} AND "createdAt" <= ${to}
        GROUP BY "sessionId"
        ORDER BY MAX("createdAt") DESC
        LIMIT ${limit}
      )
      SELECT s.*, u."fullName" AS full_name, u.email,
             (SELECT COUNT(DISTINCT sv."sessionId") FROM site_visits sv WHERE sv."visitorId" = s.visitor_id) AS visits_total
      FROM s LEFT JOIN users u ON u.id = s.user_id
      ORDER BY s.last_seen DESC`;
    const iso = (v: unknown) => (v instanceof Date ? v : new Date(String(v))).toISOString();
    return rows.map((r) => ({
      sessionId: String(r.sessionId),
      visitorId: String(r.visitor_id),
      customer: r.user_id && r.email ? { name: str(r.full_name) ?? '', email: str(r.email) ?? '' } : null,
      startedAt: iso(r.started_at),
      lastSeen: iso(r.last_seen),
      pages: n(r.pages),
      landing: String(r.landing),
      lastPath: String(r.last_path),
      source: String(r.source),
      device: String(r.device),
      browser: str(r.browser),
      os: str(r.os),
      country: str(r.country),
      visitsTotal: n(r.visits_total),
    }));
  }
}
