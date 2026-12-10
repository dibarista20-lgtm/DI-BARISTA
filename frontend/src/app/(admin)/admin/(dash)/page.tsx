"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TrendChart, type TrendPoint } from "@/components/admin/charts";
import {
  Button,
  Empty,
  ErrorLine,
  Meter,
  PageTitle,
  Panel,
  Pill,
  RangePicker,
  STATUS_DOT,
  STATUS_LABEL,
  STATUS_ROW,
  Skeleton,
  SkeletonRows,
  StatusLine,
  TableCard,
  Toggle,
  type RangeDays,
} from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { api, get } from "@/lib/admin/api";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/admin/push";
import { deltaTrend, lastDays } from "@/lib/admin/range";
import type { OrderStatus } from "@/lib/admin/types";
import { useVisitors } from "@/lib/admin/visitors";

type QueueOrder = { id: string; orderNumber: string; customerName: string; totalCents: number; createdAt: string };
type Stage = { status: OrderStatus; orders: QueueOrder[]; count: number };
type Queue = { toPrepare: Stage; toShip: Stage; toDeliver: Stage; waitingPayment: number; unpaidExpiryMinutes: number };
type Kpis = {
  revenueCents: number;
  orders: number;
  averageOrderCents: number;
  customers: number;
  newCustomers: number;
  returningCustomers: number;
  visitors: number;
  conversion: number;
};
type Overview = { current: Kpis; change: Record<string, number | null>; range: { days: number } };
type Insight = { severity: "HIGH" | "MEDIUM" | "INFO"; productId: string; title: { en: string; ar: string }; description: { en: string; ar: string } };
type TopRow = { productId: string; name: string; nameAr: string | null; sold: number; revenueCents: number };
type LowRow = { productId: string; variantId: string | null; name: string; nameAr: string | null; variantLabel: string | null; sku: string; stock: number };
type Share = { key: string; orders: number; cents: number; share: number };
type Breakdown = { byStatus: Share[] };

const granularityFor = (days: number) => (days > 120 ? "month" : days > 31 ? "week" : "day");

// ---------------------------------------------------------------------------
// Visitors strip
// ---------------------------------------------------------------------------

function Tile({ label, value, note, live }: { label: string; value?: string; note?: string; live?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border border-ink/10 p-3 dark:border-white/8">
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

function VisitorsStrip({ range, days }: { range: { fromDate: string; toDate: string }; days: number }) {
  const { t, num, lang } = useAdmin();
  const q = useVisitors(range);
  const v = q.data?.totals;
  const products = q.data?.products ?? [];
  const max = Math.max(1, ...products.map((p) => p.visitors));
  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Panel
        title={t("Who visited the store")}
        action={
          <Link href="/admin/visitors" className="ad-link text-xs">
            {t("All visitor details")}
          </Link>
        }
        className="lg:col-span-5 xl:col-span-4"
      >
        <ErrorLine error={q.error} />
        <div className="grid grid-cols-2 gap-3">
          <Tile live={!!v?.onlineNow} label={t("On the site now")} value={v && num(v.onlineNow)} note={t("Active in the last 5 minutes")} />
          <Tile label={t("Today")} value={v && num(v.today)} note={t("Visitors since midnight")} />
          <Tile label={t("Visitors in {d} days", { d: days })} value={v && num(v.visitors)} note={v ? t("{n} came back", { n: num(v.returning) }) : undefined} />
          <Tile
            label={t("Pages opened")}
            value={v && num(v.pageViews)}
            note={v ? t("{v} visits · {x} pages a visit", { v: num(v.sessions), x: num(v.sessions ? v.pageViews / v.sessions : 0, 1) }) : undefined}
          />
        </div>
      </Panel>
      <Panel title={t("Visitors per product")} className="lg:col-span-7 xl:col-span-8">
        {q.isPending ? (
          <SkeletonRows rows={4} />
        ) : !products.length ? (
          <Empty>{t("Products show here once they are in the store.")}</Empty>
        ) : (
          <ul className="grid max-h-[22rem] gap-x-6 overflow-y-auto sm:grid-cols-2">
            {products.map((p) => (
              <li key={p.productId} className="flex items-center gap-3 border-b border-ink/8 py-2.5 last:border-0 dark:border-white/6">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt="" className="size-11 shrink-0 rounded-lg border border-ink/10 object-cover" loading="lazy" />
                ) : (
                  <span aria-hidden className="size-11 shrink-0 rounded-lg bg-ink/6" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <Link href={`/admin/products/${p.productId}`} className="min-w-0 truncate text-sm hover:underline">
                      {(lang === "ar" && p.nameAr) || p.name}
                    </Link>
                    <span className="shrink-0 text-lg font-semibold tabular-nums">{num(p.visitors)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                    <div className="h-full rounded-full bg-brand dark:bg-pale" style={{ width: `${p.visitors ? Math.max(3, (p.visitors / max) * 100) : 0}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-muted tabular-nums">{t("{n} visitors · opened {m} times", { n: num(p.visitors), m: num(p.views) })}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sales + status
// ---------------------------------------------------------------------------

function Delta({ change }: { change: number | null | undefined }) {
  const { pct } = useAdmin();
  if (change === undefined) return null;
  if (change === null) return <span className="text-xs text-muted">—</span>;
  const trend = deltaTrend(change);
  const tone = trend === "up" ? "text-[#16773f] dark:text-[#7ee2a8]" : trend === "down" ? "text-[#b02a26] dark:text-[#ff8f8a]" : "text-muted";
  return (
    <span className={`text-xs font-semibold tabular-nums ${tone}`}>
      {trend === "up" ? "↑" : trend === "down" ? "↓" : ""} {pct(Math.abs(change))}
    </span>
  );
}

function KpiCell({ label, dot, value, change, sub }: { label: string; dot: string; value?: string; change?: number | null; sub?: string }) {
  return (
    <div className="min-w-0 overflow-hidden border-ink/10 p-4 dark:border-white/8">
      <p className="flex items-center gap-1.5 text-xs text-muted">
        <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />
        {label}
      </p>
      {value === undefined ? (
        <Skeleton className="mt-2 h-7 w-24" />
      ) : (
        <p className="mt-1 text-[clamp(1.1rem,1.55vw,1.45rem)] leading-tight font-semibold whitespace-nowrap tabular-nums">{value}</p>
      )}
      <div className="mt-0.5 flex flex-wrap items-center gap-x-2">
        <Delta change={change} />
        {sub ? <span className="truncate text-[11px] text-muted tabular-nums">{sub}</span> : null}
      </div>
    </div>
  );
}

function Performance({ range, days }: { range: { fromDate: string; toDate: string }; days: number }) {
  const { t, money, num, pct } = useAdmin();
  const granularity = granularityFor(days);
  const overview = useQuery({ queryKey: ["admin", "overview", range], queryFn: () => get<Overview>("admin/analytics/overview", range), placeholderData: keepPreviousData });
  const trend = useQuery({
    queryKey: ["admin", "overview", "trend", range, granularity],
    queryFn: () => get<{ granularity: string; points: TrendPoint[] }>("admin/analytics/sales-trend", { ...range, granularity }),
    placeholderData: keepPreviousData,
  });
  const status = useQuery({ queryKey: ["admin", "overview", "status", range], queryFn: () => get<Breakdown>("admin/analytics/breakdown", range), placeholderData: keepPreviousData });

  const k = overview.data?.current;
  const c = overview.data?.change;
  const counts = new Map((status.data?.byStatus ?? []).map((r) => [r.key, r.orders]));
  const pipeline: OrderStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED"];
  const all = (status.data?.byStatus ?? []).reduce((s, r) => s + r.orders, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <section className="min-w-0 overflow-hidden rounded-xl border border-ink/10 bg-panel lg:col-span-7 xl:col-span-8 dark:border-white/8">
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-ink/10 px-5 py-3 dark:border-white/8">
          <h2 className="text-sm font-semibold tracking-tight">{t("Sales")}</h2>
          <span className="text-xs text-muted">{t("vs. the previous {d} days", { d: days })}</span>
        </div>
        <ErrorLine error={overview.error} />
        <div className="grid grid-cols-2 border-b border-ink/10 sm:grid-cols-3 xl:grid-cols-5 dark:border-white/8 [&>*]:border-e [&>*]:border-b xl:[&>*]:border-b-0 [&>*:last-child]:border-e-0">
          <KpiCell label={t("Revenue")} dot="bg-brand" value={k && money(k.revenueCents)} change={c?.revenueCents} />
          <KpiCell label={t("Orders")} dot="bg-[#7b5cff]" value={k && num(k.orders)} change={c?.orders} />
          <KpiCell label={t("Average order")} dot="bg-[#0ea5b7]" value={k && money(k.averageOrderCents)} change={c?.averageOrderCents} />
          <KpiCell
            label={t("Customers")}
            dot="bg-[#1f9d55]"
            value={k && num(k.customers)}
            change={c?.customers}
            sub={k ? t("{a} new · {b} returning", { a: num(k.newCustomers), b: num(k.returningCustomers) }) : undefined}
          />
          <KpiCell label={t("Conversion")} dot="bg-[#f5b301]" value={k && pct(k.conversion)} change={c?.conversion} sub={k ? t("{n} visitors", { n: num(k.visitors) }) : undefined} />
        </div>
        <div className="p-4 sm:p-5">
          {trend.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : trend.error ? (
            <ErrorLine error={trend.error} />
          ) : !trend.data?.points.some((p) => p.revenueCents > 0) ? (
            <Empty>{t("No sales in this period yet.")}</Empty>
          ) : (
            <TrendChart points={trend.data.points} granularity={trend.data.granularity} />
          )}
        </div>
      </section>

      <Panel title={t("Status")} className="lg:col-span-5 xl:col-span-4">
        {status.isPending ? (
          <SkeletonRows rows={5} />
        ) : (
          <>
            <ul className="grid gap-2">
              {pipeline.map((s) => (
                <li key={s}>
                  <Link href={`/admin/orders?status=${s}`} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition-opacity hover:opacity-85 ${STATUS_ROW[s]}`}>
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <span aria-hidden className={`size-2 rounded-full ${STATUS_DOT[s]}`} />
                      {t(STATUS_LABEL[s])}
                    </span>
                    <span className="text-lg font-semibold tabular-nums">{num(counts.get(s) ?? 0)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">{t("{n} orders in all", { n: num(all) })}</p>
          </>
        )}
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Orders to handle
// ---------------------------------------------------------------------------

const STAGES: Array<{ key: "toPrepare" | "toShip" | "toDeliver"; title: string; action: string; next: OrderStatus }> = [
  { key: "toPrepare", title: "To prepare", action: "Start preparing", next: "PREPARING" },
  { key: "toShip", title: "To ship", action: "Mark shipped", next: "SHIPPED" },
  { key: "toDeliver", title: "To deliver", action: "Mark delivered", next: "DELIVERED" },
];

function OrderQueue() {
  const { t, money, ago, num } = useAdmin();
  const qc = useQueryClient();
  const [line, setLine] = useState<{ msg: string; tone: "ok" | "error" } | null>(null);
  const queue = useQuery({ queryKey: ["admin", "queue"], queryFn: () => get<Queue>("admin/queue"), refetchInterval: 60_000 });
  const move = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus; number: string }) => api(`orders/${id}/status`, { method: "PATCH", body: { status } }),
    onSuccess: (_d, v) => {
      setLine({ msg: t("Order {n} is now {s}.", { n: v.number, s: t(STATUS_LABEL[v.status]) }), tone: "ok" });
      qc.invalidateQueries({ queryKey: ["admin", "queue"] });
      qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      qc.invalidateQueries({ queryKey: ["admin", "order", v.id] });
      qc.invalidateQueries({ queryKey: ["admin", "overview"] });
      qc.invalidateQueries({ queryKey: ["admin", "lowstock"] });
    },
    onError: (e) => setLine({ msg: t((e as Error).message), tone: "error" }),
  });
  const q = queue.data;
  const empty = q && !q.toPrepare.count && !q.toShip.count && !q.toDeliver.count;

  return (
    <Panel
      title={t("Orders to handle")}
      action={
        q && q.waitingPayment > 0 ? (
          <Link href="/admin/orders?status=PENDING_PAYMENT" className="text-xs text-muted hover:text-ink" title={t("Unpaid orders cancel themselves after {m} minutes.", { m: q.unpaidExpiryMinutes })}>
            <span className="font-semibold text-[#a87900] dark:text-[#ffd45c]">{t("{n} waiting for the customer to pay", { n: num(q.waitingPayment) })}</span>
            <span className="hidden sm:inline"> · {t("Unpaid orders cancel themselves after {m} minutes.", { m: q.unpaidExpiryMinutes })}</span>
          </Link>
        ) : null
      }
    >
      {queue.isPending ? (
        <SkeletonRows rows={3} />
      ) : queue.error ? (
        <ErrorLine error={queue.error} />
      ) : empty ? (
        <Empty>{t("Nothing to handle. New orders show up here.")}</Empty>
      ) : (
        <div className="grid gap-5 md:grid-cols-3">
          {STAGES.map((stage) => {
            const s = q![stage.key];
            return (
              <div key={stage.key} className="min-w-0">
                <h3 className="mb-1 flex items-center gap-2 text-xs font-semibold text-muted">
                  <span aria-hidden className={`size-1.5 rounded-full ${STATUS_DOT[s.status]}`} />
                  {t(stage.title)}
                  <span className="rounded-full bg-ink/8 px-2 text-[11px] tabular-nums">{s.count}</span>
                </h3>
                {s.orders.length === 0 ? (
                  <p className="py-4 text-sm text-muted">—</p>
                ) : (
                  <ul className="divide-y divide-ink/8 dark:divide-white/6">
                    {s.orders.map((o) => (
                      <li key={o.id} className="grid gap-1.5 py-3">
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <Link href={`/admin/orders/${o.id}`} className="ad-mono min-w-0 truncate font-semibold hover:underline">
                            {o.orderNumber}
                          </Link>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">{money(o.totalCents)}</span>
                        </div>
                        <div className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted">
                          <span className="min-w-0 truncate">
                            {o.customerName} · {ago(o.createdAt)}
                          </span>
                          <Button
                            variant="primary"
                            size="sm"
                            pending={move.isPending && move.variables?.id === o.id}
                            onClick={() => move.mutate({ id: o.id, status: stage.next, number: o.orderNumber })}
                          >
                            {t(stage.action)}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {s.count > 0 ? (
                  <Link href={`/admin/orders?status=${s.status}`} className="ad-link mt-1 inline-block text-xs">
                    {t("See all {n}", { n: s.count })}
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      <StatusLine message={line?.msg} tone={line?.tone} />
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// Top pieces, low stock, insights, alerts
// ---------------------------------------------------------------------------

function TopPieces({ range }: { range: { fromDate: string; toDate: string } }) {
  const { t, money, num, pct, lang } = useAdmin();
  const top = useQuery({ queryKey: ["admin", "overview", "top", range], queryFn: () => get<TopRow[]>("admin/analytics/top-products", { ...range, limit: 8 }), placeholderData: keepPreviousData });
  const rows = top.data ?? [];
  const total = rows.reduce((s, r) => s + r.revenueCents, 0);
  return (
    <TableCard title={t("Top pieces")} count={rows.length || undefined} className="lg:col-span-7 xl:col-span-8">
      {top.isPending ? (
        <div className="p-5">
          <SkeletonRows rows={5} />
        </div>
      ) : top.error ? (
        <div className="px-5">
          <ErrorLine error={top.error} />
        </div>
      ) : !rows.length ? (
        <Empty>{t("No sales in this period yet.")}</Empty>
      ) : (
        <table className="ad-table">
          <thead>
            <tr>
              <th>{t("Piece")}</th>
              <th className="text-end">{t("Sold")}</th>
              <th>{t("Share of sales")}</th>
              <th className="text-end">{t("Revenue")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.productId}>
                <td>
                  <Link href={`/admin/products/${r.productId}`} className="flex items-center gap-2.5 hover:underline">
                    <span className="w-4 text-xs text-muted tabular-nums">{i + 1}</span>
                    <span className="max-w-[18rem] truncate">{(lang === "ar" && r.nameAr) || r.name}</span>
                  </Link>
                </td>
                <td className="text-end tabular-nums">{num(r.sold)}</td>
                <td>
                  <Meter value={r.revenueCents} max={total} label={pct(total ? r.revenueCents / total : 0)} />
                </td>
                <td className="text-end font-semibold tabular-nums">{money(r.revenueCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TableCard>
  );
}

function LowStock() {
  const { t, lang } = useAdmin();
  const low = useQuery({ queryKey: ["admin", "lowstock"], queryFn: () => get<LowRow[]>("admin/inventory/low-stock") });
  return (
    <Panel title={t("Low stock")} action={low.data?.length ? <span className="rounded-full bg-ink/8 px-2 text-[11px] text-muted tabular-nums">{low.data.length}</span> : null}>
      {low.isPending ? (
        <SkeletonRows rows={3} />
      ) : low.error ? (
        <ErrorLine error={low.error} />
      ) : !low.data?.length ? (
        <Empty>{t("Everything is well stocked.")}</Empty>
      ) : (
        <ul className="divide-y divide-ink/8 dark:divide-white/6">
          {low.data.slice(0, 8).map((r) => (
            <li key={`${r.productId}-${r.variantId ?? ""}`} className="flex items-center justify-between gap-3 py-2.5">
              <Link href={`/admin/products/${r.productId}`} className="min-w-0">
                <span className="block truncate text-sm hover:underline">
                  {(lang === "ar" && r.nameAr) || r.name}
                  {r.variantLabel ? ` · ${r.variantLabel}` : ""}
                </span>
                <span className="ad-mono text-[11px] text-muted">{r.sku}</span>
              </Link>
              <Pill tone={r.stock <= 0 ? "danger" : "warning"}>{r.stock <= 0 ? t("Sold out") : t("{n} left", { n: r.stock })}</Pill>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Insights({ range }: { range: { fromDate: string; toDate: string } }) {
  const { t, lang } = useAdmin();
  const insights = useQuery({ queryKey: ["admin", "overview", "insights", range], queryFn: () => get<Insight[]>("admin/analytics/insights", { ...range, limit: 5 }) });
  const sev = { HIGH: ["Urgent", "danger"], MEDIUM: ["Watch", "warning"], INFO: ["Note", "muted"] } as const;
  return (
    <Panel title={t("Insights")}>
      {insights.isPending ? (
        <SkeletonRows rows={3} />
      ) : !insights.data?.length ? (
        <Empty>{t("Nothing needs your attention right now.")}</Empty>
      ) : (
        <ul className="divide-y divide-ink/8 dark:divide-white/6">
          {insights.data.slice(0, 5).map((i, idx) => (
            <li key={idx} className="py-3 first:pt-0 last:pb-0">
              <Pill tone={sev[i.severity][1]}>{t(sev[i.severity][0])}</Pill>
              <Link href={`/admin/products/${i.productId}`} className="mt-2 block text-sm font-semibold hover:underline">
                {i.title[lang]}
              </Link>
              <p className="mt-0.5 text-xs text-muted">{i.description[lang]}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function PushToggle() {
  const { t, lang } = useAdmin();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    pushState()
      .then(setState)
      .catch(() => setState("unsupported"));
  }, []);
  if (!state) return null;
  const note: Record<PushState, string> = {
    unsupported: "This browser can't show notifications.",
    "not-configured": "Notifications aren't set up on the server yet.",
    blocked: "Notifications are blocked for this site. Allow them in the browser settings.",
    off: "",
    on: "",
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/10 bg-panel px-5 py-4 dark:border-white/8">
      <p className="text-sm">{t("Alerts on this device for new orders, messages and low stock")}</p>
      {state === "on" || state === "off" ? (
        <Toggle
          label={t("Alerts on this device for new orders, messages and low stock")}
          hideLabel
          checked={state === "on"}
          disabled={busy}
          onChange={async (on) => {
            setBusy(true);
            setErr(null);
            try {
              setState(on ? await enablePush(lang) : await disablePush());
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : (
        <span className="text-sm text-muted">{t(note[state])}</span>
      )}
      {err ? <ErrorLine error={err} /> : null}
    </div>
  );
}

export default function OverviewPage() {
  const { t } = useAdmin();
  const [days, setDays] = useState<RangeDays>(30);
  const range = useMemo(() => lastDays(days), [days]);

  return (
    <>
      <PageTitle title={t("Overview")} aside={<RangePicker value={days} onChange={setDays} />} />
      <div className="grid gap-4">
        <VisitorsStrip range={range} days={days} />
        <Performance range={range} days={days} />
        <OrderQueue />
        <div className="grid gap-4 lg:grid-cols-12">
          <TopPieces range={range} />
          <div className="grid content-start gap-4 lg:col-span-5 xl:col-span-4">
            <LowStock />
            <Insights range={range} />
          </div>
        </div>
        <PushToggle />
      </div>
    </>
  );
}
