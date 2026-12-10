"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { get } from "./api";

export type CountRow = { key: string; visitors: number; views: number };
export type ProductVisitors = { productId: string; name: string; nameAr: string | null; slug: string; image: string | null; visitors: number; views: number };
export type VisitSession = {
  sessionId: string;
  visitorId: string;
  customer: { name: string; email: string } | null;
  startedAt: string;
  lastSeen: string;
  pages: number;
  landing: string;
  lastPath: string;
  source: string;
  device: string;
  browser: string | null;
  os: string | null;
  country: string | null;
  visitsTotal: number;
};
export type Visitors = {
  totals: { visitors: number; sessions: number; pageViews: number; signedIn: number; returning: number; onlineNow: number; today: number };
  daily: Array<{ date: string; visitors: number; pageViews: number }>;
  pages: CountRow[];
  sources: CountRow[];
  devices: CountRow[];
  browsers: CountRow[];
  countries: CountRow[];
  recent: VisitSession[];
  products: ProductVisitors[];
};

/** Storefront visitors for a range; refreshed every minute while the page is open. */
export function useVisitors(range: { fromDate: string; toDate: string }) {
  return useQuery({
    queryKey: ["admin", "visitors", range],
    queryFn: () => get<Visitors>("admin/analytics/visitors", range),
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
}
