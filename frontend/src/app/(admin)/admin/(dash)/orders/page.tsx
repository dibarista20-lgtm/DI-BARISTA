"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useId, useState } from "react";
import { Search, X } from "lucide-react";
import {
  Avatar,
  EmptyRow,
  ErrorLine,
  METHOD_LABEL,
  PAYMENT_LABEL,
  PageTitle,
  Pagination,
  PaymentText,
  STATUS_LABEL,
  Skeleton,
  StatusBadge,
  TableCard,
} from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { getPage } from "@/lib/admin/api";
import type { Order, OrderStatus, PaymentMethod, PaymentStatus } from "@/lib/admin/types";
import { useDebounced, useUrlState } from "@/lib/admin/url-state";

const STATUSES: OrderStatus[] = ["PENDING_PAYMENT", "CONFIRMED", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"];

function OrdersInner() {
  const { t, tn, money, dateOnly, time } = useAdmin();
  const router = useRouter();
  const url = useUrlState();
  const uid = useId();
  const status = url.get("status");
  const page = Number(url.get("page", "1")) || 1;
  const [search, setSearch] = useState(url.get("q"));
  const q = useDebounced(search.trim());

  useEffect(() => {
    if (q !== url.get("q")) url.set({ q });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to typing
  }, [q]);

  const query = {
    status,
    paymentStatus: url.get("payment"),
    paymentMethod: url.get("method"),
    search: url.get("q"),
    fromDate: url.get("from"),
    toDate: url.get("to"),
    customer: url.get("customer"),
    page,
    limit: 20,
    withCounts: "1",
  };
  const orders = useQuery({
    queryKey: ["admin", "orders", query],
    queryFn: () => getPage<Order>("orders", query),
    placeholderData: keepPreviousData,
  });
  const counts = orders.data?.meta?.counts ?? {};
  const docs = orders.data?.data ?? [];
  const total = orders.data?.meta?.totalDocs ?? 0;
  const filtered = Boolean(status || query.paymentStatus || query.paymentMethod || query.search || query.fromDate || query.toDate || query.customer);
  const customerName = query.customer ? docs[0]?.customerName ?? query.customer : null;
  const customerKey = (o: Order) => o.userId || o.customerEmail;

  return (
    <>
      <PageTitle title={t("Orders")} aside={orders.data ? <p className="text-sm text-muted">{tn("{n} order|{n} orders", total)}</p> : null} />

      <div role="tablist" aria-label={t("Order status")} className="ad-tabs mb-4 max-w-full overflow-x-auto">
        {["", ...STATUSES].map((s) => (
          <button key={s || "all"} type="button" role="tab" aria-selected={status === s} className="ad-tab" onClick={() => url.set({ status: s })}>
            {s ? t(STATUS_LABEL[s as OrderStatus]) : t("All")}
            <span className="ad-count">{counts[s || "ALL"] ?? 0}</span>
          </button>
        ))}
      </div>

      {query.customer ? (
        <p className="mb-4 inline-flex items-center gap-3 rounded-lg border border-brand/30 bg-brand/10 px-3 py-1.5 text-sm">
          <span>{t("Orders from {name}", { name: customerName ?? "" })}</span>
          <button type="button" className="ad-btn-ghost !h-6 !px-1.5" aria-label={t("Show all orders")} onClick={() => url.set({ customer: null })}>
            <X className="size-3.5" aria-hidden />
          </button>
        </p>
      ) : null}

      <ErrorLine error={orders.error} />

      <TableCard
        title={status ? t(STATUS_LABEL[status as OrderStatus]) : t("All orders")}
        count={orders.data ? total : undefined}
        toolbar={
          <>
            <div className="relative min-w-[14rem] flex-1">
              <label htmlFor={`${uid}-q`} className="sr-only">
                {t("Search")}
              </label>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                id={`${uid}-q`}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("Order number, name, email or phone")}
                className="ad-input ps-9"
              />
            </div>
            <select aria-label={t("Payment")} className="ad-select !w-auto" value={query.paymentStatus} onChange={(e) => url.set({ payment: e.target.value })}>
              <option value="">{t("Any payment")}</option>
              {(Object.keys(PAYMENT_LABEL) as PaymentStatus[]).map((s) => (
                <option key={s} value={s}>
                  {t(PAYMENT_LABEL[s])}
                </option>
              ))}
            </select>
            <select aria-label={t("Method")} className="ad-select !w-auto" value={query.paymentMethod} onChange={(e) => url.set({ method: e.target.value })}>
              <option value="">{t("Any method")}</option>
              {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {t(METHOD_LABEL[m])}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-muted">
              {t("From")}
              <input type="date" className="ad-input !w-auto" value={query.fromDate} onChange={(e) => url.set({ from: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted">
              {t("To")}
              <input type="date" className="ad-input !w-auto" value={query.toDate} onChange={(e) => url.set({ to: e.target.value })} />
            </label>
            {filtered ? (
              <button
                type="button"
                className="ad-btn-ghost"
                onClick={() => {
                  setSearch("");
                  url.set({ status: null, payment: null, method: null, q: null, from: null, to: null, customer: null });
                }}
              >
                <X className="size-3.5" aria-hidden /> {t("Clear")}
              </button>
            ) : null}
          </>
        }
        footer={
          (orders.data?.meta?.totalPages ?? 1) > 1 ? (
            <Pagination page={page} totalPages={orders.data?.meta?.totalPages ?? 1} onPage={(p) => url.set({ page: p })} />
          ) : undefined
        }
      >
        <div className={`transition-opacity ${orders.isFetching || url.pending ? "opacity-60" : ""}`} aria-busy={orders.isFetching || url.pending}>
          {orders.isPending ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : docs.length === 0 ? (
            <EmptyRow>{filtered ? t("No orders match these filters.") : t("No orders yet. They appear here as soon as customers check out.")}</EmptyRow>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t("Order")}</th>
                  <th>{t("Date")}</th>
                  <th>{t("Customer")}</th>
                  <th className="text-end">{t("Pieces")}</th>
                  <th className="text-end">{t("Total")}</th>
                  <th>{t("Payment")}</th>
                  <th>{t("Status")}</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((o) => (
                  <tr key={o.id} className="cursor-pointer" onClick={() => router.push(`/admin/orders/${o.id}`)}>
                    <td>
                      <Link href={`/admin/orders/${o.id}`} dir="ltr" className="ad-mono font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">
                      {dateOnly(o.createdAt)} · {time(o.createdAt)}
                    </td>
                    <td className="max-w-[16rem]">
                      <div className="flex items-center gap-3">
                        <Avatar name={o.customerName} />
                        <div className="min-w-0">
                          <Link
                            href={`/admin/customers/${encodeURIComponent(customerKey(o))}`}
                            className="block truncate font-medium hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {o.customerName}
                          </Link>
                          <span dir="ltr" className="block truncate text-xs text-muted rtl:text-right">
                            {o.customerEmail}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="text-end tabular-nums">{o.itemsCount ?? 0}</td>
                    <td className="text-end font-semibold tabular-nums">{money(o.totalCents)}</td>
                    <td>
                      <span className="grid">
                        <span className="text-xs">{t(METHOD_LABEL[o.paymentMethod])}</span>
                        <PaymentText status={o.paymentStatus} />
                      </span>
                    </td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </TableCard>
    </>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <OrdersInner />
    </Suspense>
  );
}
