"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { BarList, ColumnChart, TrendChart, type TrendPoint } from "@/components/admin/charts";
import {
  Avatar,
  Empty,
  ErrorLine,
  METHOD_LABEL,
  Meter,
  PageTitle,
  Panel,
  Pill,
  RangePicker,
  STATUS_LABEL,
  Segmented,
  Skeleton,
  SkeletonRows,
  TableCard,
  type RangeDays,
} from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { get } from "@/lib/admin/api";
import { lastDays } from "@/lib/admin/range";
import type { OrderStatus, PaymentMethod } from "@/lib/admin/types";

type Slice = { key: string; keyAr?: string | null; orders: number; cents: number; share: number };
type Breakdown = { byStatus: Slice[]; byMethod: Slice[]; byCategory: Slice[]; byGovernorate: Slice[]; byWeekday: Slice[] };
type Customers = {
  newCustomers: number;
  returningCustomers: number;
  repeatRate: number;
  guestShare: number;
  top: Array<{ identifier: string; name: string; email: string; hasAccount: boolean; orders: number; spentCents: number; lastOrderAt: string }>;
};
type Perf = {
  productId: string;
  name: string;
  nameAr: string | null;
  imageUrl: string | null;
  views: number;
  sold: number;
  conversion: number;
  revenueCents: number;
  profitCents: number | null;
  returns: number;
  stock: number;
  hidden: boolean;
  deleted: boolean;
};
type SortKey = "revenue" | "sold" | "conversion" | "views" | "returns";
type Group = "day" | "week" | "month";

const LIFECYCLE: OrderStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"];
/** ISO weekday (1 = Monday … 7 = Sunday) */
const WEEKDAY_EN = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const groupsFor = (days: number): Group[] => (days <= 31 ? ["day", "week"] : days <= 120 ? ["day", "week", "month"] : ["week", "month"]);
const defaultGroup = (days: number): Group => (days > 120 ? "month" : days > 31 ? "week" : "day");

export default function AnalyticsPage() {
  const { t, money, num, pct, lang, dateOnly } = useAdmin();
  const [days, setDays] = useState<RangeDays>(30);
  const [groupPick, setGroup] = useState<Group | null>(null);
  const [sortBy, setSortBy] = useState<SortKey>("revenue");
  const range = useMemo(() => lastDays(days), [days]);
  const groups = groupsFor(days);
  const group = groupPick && groups.includes(groupPick) ? groupPick : defaultGroup(days);

  const opts = { placeholderData: keepPreviousData };
  const trend = useQuery({
    queryKey: ["admin", "analytics", "trend", range, group],
    queryFn: () => get<{ granularity: string; points: TrendPoint[] }>("admin/analytics/sales-trend", { ...range, granularity: group }),
    ...opts,
  });
  const breakdown = useQuery({ queryKey: ["admin", "analytics", "breakdown", range], queryFn: () => get<Breakdown>("admin/analytics/breakdown", range), ...opts });
  const customers = useQuery({ queryKey: ["admin", "analytics", "customers", range], queryFn: () => get<Customers>("admin/analytics/customers", { ...range, limit: 10 }), ...opts });
  const perf = useQuery({
    queryKey: ["admin", "analytics", "perf", range, sortBy],
    queryFn: () => get<Perf[]>("admin/analytics/products-performance", { ...range, sortBy, order: "desc", limit: 100 }),
    ...opts,
  });

  const b = breakdown.data;
  const statusRows = LIFECYCLE.map((s) => b?.byStatus.find((r) => r.key === s)).filter(Boolean) as Slice[];
  const statusTotal = statusRows.reduce((s, r) => s + r.orders, 0);
  const weekdays = useMemo(() => {
    // Columns in the local week order: Saturday first in Arabic (Egypt), Monday first in English.
    const order = lang === "ar" ? [6, 7, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5, 6, 7];
    const fmt = (iso: number) => new Date(Date.UTC(2024, 0, iso)).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-EG", { weekday: "short", timeZone: "UTC" });
    return order.map((d) => {
      const row = b?.byWeekday.find((r) => Number(r.key) === d);
      return { key: String(d), label: fmt(d), long: lang === "ar" ? fmt(d) : WEEKDAY_EN[d], orders: row?.orders ?? 0, cents: row?.cents ?? 0 };
    });
  }, [b, lang]);
  const c = customers.data;
  const split = c ? c.newCustomers + c.returningCustomers : 0;
  const maxStock = Math.max(1, ...(perf.data ?? []).map((r) => r.stock));

  const card = (title: string, body: React.ReactNode, note?: string) => (
    <Panel title={title}>
      {note ? <p className="-mt-1 mb-4 text-xs text-muted">{note}</p> : null}
      {breakdown.isPending ? <SkeletonRows rows={4} /> : body}
    </Panel>
  );

  return (
    <>
      <PageTitle title={t("Analytics")} aside={<RangePicker value={days} onChange={setDays} />} />
      <ErrorLine error={breakdown.error ?? customers.error} />
      <div className="grid gap-4">
        <Panel
          title={t("Sales over time")}
          action={
            <Segmented
              label={t("Group by")}
              value={group}
              onChange={setGroup}
              options={groups.map((g) => ({ value: g, label: t({ day: "Day", week: "Week", month: "Month" }[g]) }))}
            />
          }
        >
          {trend.isPending ? (
            <Skeleton className="h-56 w-full" />
          ) : trend.error ? (
            <ErrorLine error={trend.error} />
          ) : !trend.data?.points.some((p) => p.revenueCents > 0) ? (
            <Empty>{t("No sales in this period yet.")}</Empty>
          ) : (
            <TrendChart points={trend.data.points} granularity={trend.data.granularity} />
          )}
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          {card(
            t("Orders by status"),
            !statusRows.length ? (
              <Empty>{t("No orders in this period yet.")}</Empty>
            ) : (
              <BarList
                caption={t("Orders by status")}
                rows={statusRows.map((r) => ({
                  key: r.key,
                  label: t(STATUS_LABEL[r.key as OrderStatus] ?? r.key),
                  value: r.orders,
                  valueText: num(r.orders),
                  sub: `${pct(statusTotal ? r.orders / statusTotal : 0)} · ${money(r.cents)}`,
                }))}
              />
            ),
            t("Every order placed in the period, paid or not."),
          )}
          {card(
            t("How customers pay"),
            !b?.byMethod.length ? (
              <Empty>{t("No sales in this period yet.")}</Empty>
            ) : (
              <BarList
                caption={t("How customers pay")}
                rows={b.byMethod.map((r) => ({
                  key: r.key,
                  label: t(METHOD_LABEL[r.key as PaymentMethod] ?? r.key),
                  value: r.cents,
                  valueText: money(r.cents),
                  sub: t("{n} orders · {p} of sales", { n: num(r.orders), p: pct(r.share) }),
                }))}
              />
            ),
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {card(
            t("Sales by category"),
            !b?.byCategory.length ? (
              <Empty>{t("No sales in this period yet.")}</Empty>
            ) : (
              <BarList
                caption={t("Sales by category")}
                rows={b.byCategory.map((r) => ({
                  key: r.key,
                  label: (lang === "ar" && r.keyAr) || t(r.key),
                  value: r.cents,
                  valueText: money(r.cents),
                  sub: t("{n} orders · {p}", { n: num(r.orders), p: pct(r.share) }),
                }))}
              />
            ),
          )}
          {card(
            t("Where orders go"),
            !b?.byGovernorate.length ? (
              <Empty>{t("No sales in this period yet.")}</Empty>
            ) : (
              <BarList
                caption={t("Where orders go")}
                rows={b.byGovernorate.map((r) => ({
                  key: r.key,
                  label: r.key === "null" ? t("Unknown") : r.key,
                  value: r.orders,
                  valueText: num(r.orders),
                  sub: money(r.cents),
                }))}
              />
            ),
          )}
          {card(
            t("Busiest days"),
            !weekdays.some((d) => d.orders) ? (
              <Empty>{t("No sales in this period yet.")}</Empty>
            ) : (
              <ColumnChart
                caption={t("Busiest days")}
                height="h-36"
                columns={weekdays.map((d) => ({ key: d.key, label: d.label, value: d.orders }))}
                describe={(i) => t("{d}: {n} orders · {m}", { d: weekdays[i].long, n: num(weekdays[i].orders), m: money(weekdays[i].cents) })}
              />
            ),
          )}
        </div>

        <h2 className="mt-4 text-sm font-semibold tracking-tight">{t("Customers")}</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel>
            {!c ? (
              <SkeletonRows rows={3} />
            ) : (
              <div className="grid gap-5">
                <div>
                  <p className="text-xs text-muted">{t("Came back to buy again")}</p>
                  <p className="mt-1 text-[clamp(1.25rem,1.9vw,1.6rem)] font-semibold tabular-nums">{pct(c.repeatRate)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">{t("Orders without an account")}</p>
                  <p className="mt-1 text-[clamp(1.25rem,1.9vw,1.6rem)] font-semibold tabular-nums">{pct(c.guestShare)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">{t("New vs returning")}</p>
                  <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-ink/10" aria-hidden>
                    <div className="h-full bg-brand dark:bg-pale" style={{ width: `${split ? (c.newCustomers / split) * 100 : 0}%` }} />
                    <div className="h-full bg-[#7b5cff]" style={{ width: `${split ? (c.returningCustomers / split) * 100 : 0}%` }} />
                  </div>
                  <p className="mt-2 flex justify-between text-xs tabular-nums">
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="size-1.5 rounded-full bg-brand dark:bg-pale" />
                      {t("{n} new", { n: num(c.newCustomers) })}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="size-1.5 rounded-full bg-[#7b5cff]" />
                      {t("{n} returning", { n: num(c.returningCustomers) })}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </Panel>
          <TableCard title={t("Top customers")} className="lg:col-span-2">
            {customers.isPending ? (
              <div className="p-5">
                <SkeletonRows rows={5} />
              </div>
            ) : !c?.top.length ? (
              <Empty>{t("No customers in this period yet.")}</Empty>
            ) : (
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>{t("Customer")}</th>
                    <th className="text-end">{t("Orders")}</th>
                    <th className="text-end">{t("Spent")}</th>
                    <th>{t("Last order")}</th>
                  </tr>
                </thead>
                <tbody>
                  {c.top.map((r) => (
                    <tr key={r.identifier}>
                      <td>
                        <Link href={`/admin/customers/${encodeURIComponent(r.identifier)}`} className="flex items-center gap-2.5 hover:underline">
                          <Avatar name={r.name || r.email} />
                          <span className="min-w-0">
                            <span className="block max-w-[14rem] truncate font-medium">{r.hasAccount ? r.name || r.email : r.email}</span>
                            {!r.hasAccount ? (
                              <Pill tone="muted" dot={false}>
                                {t("Guest")}
                              </Pill>
                            ) : null}
                          </span>
                        </Link>
                      </td>
                      <td className="text-end tabular-nums">{num(r.orders)}</td>
                      <td className="text-end font-semibold tabular-nums">{money(r.spentCents)}</td>
                      <td className="whitespace-nowrap text-muted">{dateOnly(r.lastOrderAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </TableCard>
        </div>

        <TableCard
          title={t("Performance by piece")}
          count={perf.data?.length}
          actions={
            <label className="flex items-center gap-2 text-xs text-muted">
              {t("Sort by")}
              <select className="ad-select !h-8 !w-auto" value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
                <option value="revenue">{t("Revenue")}</option>
                <option value="sold">{t("Sold")}</option>
                <option value="conversion">{t("Conversion")}</option>
                <option value="views">{t("Views")}</option>
                <option value="returns">{t("Returns / cancels")}</option>
              </select>
            </label>
          }
        >
          {perf.isPending ? (
            <div className="p-5">
              <SkeletonRows rows={6} />
            </div>
          ) : perf.error ? (
            <div className="px-5">
              <ErrorLine error={perf.error} />
            </div>
          ) : !perf.data?.length ? (
            <Empty>{t("No products yet.")}</Empty>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t("Piece")}</th>
                  <th className="text-end">{t("Views")}</th>
                  <th className="text-end">{t("Sold")}</th>
                  <th className="text-end">{t("Conversion")}</th>
                  <th className="text-end">{t("Revenue")}</th>
                  <th className="text-end">{t("Est. profit")}</th>
                  <th className="text-end">{t("Returns / cancels")}</th>
                  <th>{t("Stock")}</th>
                </tr>
              </thead>
              <tbody>
                {perf.data.map((r) => (
                  <tr key={r.productId}>
                    <td>
                      <Link href={`/admin/products/${r.productId}`} className="flex items-center gap-2.5 hover:underline">
                        {r.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={r.imageUrl} alt="" className="size-9 shrink-0 rounded-md border border-ink/10 object-cover" loading="lazy" />
                        ) : (
                          <span aria-hidden className="size-9 shrink-0 rounded-md bg-ink/6" />
                        )}
                        <span className="max-w-[16rem] truncate">{(lang === "ar" && r.nameAr) || r.name}</span>
                        {r.deleted ? <Pill tone="danger">{t("Deleted")}</Pill> : r.hidden ? <Pill tone="muted">{t("Hidden")}</Pill> : null}
                      </Link>
                    </td>
                    <td className="text-end tabular-nums">{num(r.views)}</td>
                    <td className="text-end tabular-nums">{num(r.sold)}</td>
                    <td className="text-end tabular-nums">{r.views ? pct(r.conversion) : "—"}</td>
                    <td className="text-end font-semibold tabular-nums">{money(r.revenueCents)}</td>
                    <td className="text-end tabular-nums">{r.profitCents === null ? "—" : money(r.profitCents)}</td>
                    <td className="text-end tabular-nums">{r.returns ? <span className="text-[#b02a26] dark:text-[#ff8f8a]">{num(r.returns)}</span> : "0"}</td>
                    <td>
                      <Meter value={r.stock} max={maxStock} label={r.stock <= 0 ? t("Sold out") : num(r.stock)} tone={r.stock <= 0 ? "danger" : r.stock <= 5 ? "warning" : "accent"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>
      </div>
    </>
  );
}
