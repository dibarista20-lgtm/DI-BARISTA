"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BarList, ColumnChart } from "@/components/admin/charts";
import { Avatar, Empty, ErrorLine, PageTitle, Panel, Pill, RangePicker, Skeleton, SkeletonRows, TableCard, type RangeDays } from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { lastDays } from "@/lib/admin/range";
import { useVisitors, type CountRow } from "@/lib/admin/visitors";

function Tile({ label, value, note, live }: { label: string; value?: string; note?: string; live?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-ink/10 bg-panel p-4 dark:border-white/8">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        {live ? (
          <span aria-hidden className="relative flex size-2">
            <span className="absolute inline-flex size-full rounded-full bg-[#1f9d55] opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2 rounded-full bg-[#1f9d55]" />
          </span>
        ) : null}
        {label}
      </p>
      {value === undefined ? <Skeleton className="mt-2 h-7 w-16" /> : <p className="mt-1 text-[clamp(1.25rem,1.9vw,1.6rem)] font-semibold tabular-nums">{value}</p>}
      {note ? <p className="mt-0.5 truncate text-[11px] text-muted tabular-nums">{note}</p> : null}
    </div>
  );
}

/** Path → a readable page name (home, a product, the cart…). */
function usePageName() {
  const { t } = useAdmin();
  return (path: string) => {
    if (path === "/") return t("Home page");
    const [, first, second] = path.split("/");
    const names: Record<string, string> = {
      products: t("Product"),
      categories: t("Category"),
      cart: t("Cart"),
      checkout: t("Checkout"),
      orders: t("Order"),
      about: t("About"),
      contact: t("Contact"),
      search: t("Search"),
      account: t("Account"),
    };
    const name = names[first];
    return name ? (second ? `${name} · ${decodeURIComponent(second).replace(/-/g, " ")}` : name) : path;
  };
}

function Counts({ title, rows, label, empty }: { title: string; rows?: CountRow[]; label?: (key: string) => string; empty: string }) {
  const { t, num } = useAdmin();
  return (
    <Panel title={title}>
      {!rows ? (
        <SkeletonRows rows={4} />
      ) : !rows.length ? (
        <Empty>{empty}</Empty>
      ) : (
        <BarList
          caption={title}
          rows={rows.map((r) => ({
            key: r.key,
            label: label ? label(r.key) : t(r.key),
            value: r.visitors,
            valueText: num(r.visitors),
            sub: t("{n} views", { n: num(r.views) }),
          }))}
        />
      )}
    </Panel>
  );
}

export default function VisitorsPage() {
  const { t, num, ago, lang, dateOnly } = useAdmin();
  const [days, setDays] = useState<RangeDays>(30);
  const range = useMemo(() => lastDays(days), [days]);
  const q = useVisitors(range);
  const page = usePageName();
  const v = q.data?.totals;
  const daily = q.data?.daily ?? [];
  const regions = useMemo(() => {
    try {
      return new Intl.DisplayNames([lang], { type: "region" });
    } catch {
      return null;
    }
  }, [lang]);
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "ar" ? "ar-EG-u-nu-latn" : "en-EG", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <PageTitle title={t("Visitors")} aside={<RangePicker value={days} onChange={setDays} options={[7, 30, 90]} />} />
      <ErrorLine error={q.error} />
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Tile live={!!v?.onlineNow} label={t("On the site now")} value={v && num(v.onlineNow)} note={t("Active in the last 5 minutes")} />
          <Tile label={t("Today")} value={v && num(v.today)} note={t("Visitors since midnight")} />
          <Tile label={t("Visitors")} value={v && num(v.visitors)} note={v ? t("{n} came back", { n: num(v.returning) }) : undefined} />
          <Tile
            label={t("Pages opened")}
            value={v && num(v.pageViews)}
            note={v ? t("{v} visits · {x} pages a visit", { v: num(v.sessions), x: num(v.sessions ? v.pageViews / v.sessions : 0, 1) }) : undefined}
          />
          <Tile label={t("Signed in")} value={v && num(v.signedIn)} note={t("Visitors with an account")} />
        </div>

        <Panel title={t("Visitors per day")}>
          {q.isPending ? (
            <Skeleton className="h-52 w-full" />
          ) : !daily.some((d) => d.visitors) ? (
            <Empty>{t("No visits in this period yet.")}</Empty>
          ) : (
            <ColumnChart
              caption={t("Visitors per day")}
              columns={daily.map((d) => ({ key: d.date, label: day(d.date), value: d.visitors }))}
              describe={(i) => t("{d}: {n} visitors · {p} pages", { d: day(daily[i].date), n: num(daily[i].visitors), p: num(daily[i].pageViews) })}
            />
          )}
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          <Counts title={t("Most opened pages")} rows={q.data?.pages} label={page} empty={t("No visits in this period yet.")} />
          <Counts title={t("Where they came from")} rows={q.data?.sources} empty={t("No visits in this period yet.")} />
          <Counts title={t("Devices")} rows={q.data?.devices} empty={t("No visits in this period yet.")} />
          <Counts title={t("Browsers")} rows={q.data?.browsers} empty={t("No visits in this period yet.")} />
          <Counts
            title={t("Countries")}
            rows={q.data?.countries}
            label={(k) => regions?.of(k) ?? k}
            empty={t("Countries show up once the site runs behind a service that reports them.")}
          />
        </div>

        <TableCard title={t("Latest visits")} count={q.data?.recent.length}>
          {q.isPending ? (
            <div className="p-5">
              <SkeletonRows rows={6} />
            </div>
          ) : !q.data?.recent.length ? (
            <Empty>{t("No visits in this period yet.")}</Empty>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t("Visitor")}</th>
                  <th>{t("Came from")}</th>
                  <th>{t("Landed on")}</th>
                  <th>{t("Last page")}</th>
                  <th className="text-end">{t("Pages")}</th>
                  <th>{t("Device")}</th>
                  <th>{t("Seen")}</th>
                </tr>
              </thead>
              <tbody>
                {q.data.recent.map((s) => {
                  const live = q.dataUpdatedAt - new Date(s.lastSeen).getTime() < 5 * 60_000;
                  return (
                    <tr key={s.sessionId}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s.customer?.name || s.customer?.email || s.visitorId.slice(0, 2)} />
                          <div className="min-w-0">
                            {s.customer ? (
                              <Link href={`/admin/customers/${encodeURIComponent(s.customer.email)}`} className="block max-w-[12rem] truncate font-medium hover:underline">
                                {s.customer.name || s.customer.email}
                              </Link>
                            ) : (
                              <span className="block text-muted">{t("Guest")}</span>
                            )}
                            <span className="text-[11px] text-muted">
                              {s.visitsTotal > 1 ? t("Visit {n}", { n: num(s.visitsTotal) }) : t("First visit")}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td>{t(s.source)}</td>
                      <td className="max-w-[12rem] truncate" title={s.landing}>
                        {page(s.landing)}
                      </td>
                      <td className="max-w-[12rem] truncate" title={s.lastPath}>
                        {page(s.lastPath)}
                      </td>
                      <td className="text-end tabular-nums">{num(s.pages)}</td>
                      <td className="whitespace-nowrap text-muted">
                        {t(s.device)}
                        {s.browser ? ` · ${t(s.browser)}` : ""}
                        {s.os ? ` · ${s.os}` : ""}
                      </td>
                      <td className="whitespace-nowrap" title={dateOnly(s.lastSeen)}>
                        {live ? <Pill tone="success">{t("Now")}</Pill> : ago(s.lastSeen)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </TableCard>
        <p className="text-xs text-muted">{t("Visits from the team and from search-engine robots are not counted. No IP addresses are kept.")}</p>
      </div>
    </>
  );
}
