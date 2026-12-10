"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Mail, MessageCircle, Phone } from "lucide-react";
import { Avatar, Empty, EmptyRow, ErrorLine, PageTitle, Panel, Pill, SkeletonRows, StatusBadge, TableCard } from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { get } from "@/lib/admin/api";
import type { OrderStatus } from "@/lib/admin/types";

type Detail = {
  identifier: string;
  name: string;
  email: string;
  phone: string | null;
  hasAccount: boolean;
  since: string | null;
  lastOrderAt: string | null;
  orders: number;
  spentCents: number;
  averageOrderCents: number;
  loyaltyPoints: number;
  addresses: Array<{ id: string; governorate?: string | null; city: string; street: string; building?: string; isDefault: boolean }>;
  orderList: Array<{ id: string; orderNumber: string; status: OrderStatus; totalCents: number; createdAt: string }>;
};

function wa(phone: string) {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("01") && d.length === 11) d = `2${d}`;
  return `https://wa.me/${d}`;
}

export default function CustomerPage() {
  const { identifier } = useParams<{ identifier: string }>();
  const key = decodeURIComponent(identifier);
  const { t, money, num, dateOnly } = useAdmin();
  const c = useQuery({ queryKey: ["admin", "customers", "detail", key], queryFn: () => get<Detail>(`admin/customers/${encodeURIComponent(key)}`) });

  if (c.isPending) return <SkeletonRows rows={8} />;
  if (c.error || !c.data) return <ErrorLine error={c.error ?? "No customer with these details"} />;
  const d = c.data;
  const kpis: Array<[string, string, string?]> = [
    [t("Orders"), num(d.orders), t("Last order {d}", { d: dateOnly(d.lastOrderAt) })],
    [t("Spent"), money(d.spentCents)],
    [t("Average order"), money(d.averageOrderCents)],
    [t("Points"), num(d.loyaltyPoints), t("Customer since {d}", { d: dateOnly(d.since) })],
  ];
  return (
    <>
      <Link href="/admin/customers" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden /> {t("All customers")}
      </Link>
      <PageTitle
        title={
          <span className="flex items-center gap-3">
            <Avatar name={d.name || d.email} className="!size-10 text-sm" />
            {d.name || d.email}
          </span>
        }
        aside={<Pill tone={d.hasAccount ? "success" : "muted"}>{d.hasAccount ? t("Account") : t("Guest")}</Pill>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map(([label, value, sub]) => (
          <div key={label} className="rounded-xl border border-ink/10 bg-panel p-4 dark:border-white/8">
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 text-[clamp(1.25rem,1.9vw,1.6rem)] font-semibold tabular-nums">{value}</p>
            {sub ? <p className="mt-0.5 text-[11px] text-muted">{sub}</p> : null}
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <TableCard
          title={t("Their orders")}
          count={d.orderList.length}
          actions={
            <Link className="ad-link text-xs" href={`/admin/orders?customer=${encodeURIComponent(d.identifier)}`}>
              {t("Open in Orders")}
            </Link>
          }
        >
          {d.orderList.length === 0 ? (
            <EmptyRow>{t("No orders yet.")}</EmptyRow>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t("Order")}</th>
                  <th>{t("Date")}</th>
                  <th>{t("Status")}</th>
                  <th className="text-end">{t("Total")}</th>
                </tr>
              </thead>
              <tbody>
                {d.orderList.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link href={`/admin/orders/${o.id}`} dir="ltr" className="ad-mono font-semibold hover:underline">
                        {o.orderNumber}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap text-muted">{dateOnly(o.createdAt)}</td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="text-end font-semibold tabular-nums">{money(o.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TableCard>
        <div className="grid content-start gap-4">
          <Panel title={t("Contact")}>
            <p dir="ltr" className="truncate text-sm rtl:text-right">
              {d.email}
            </p>
            {d.phone ? (
              <p className="text-sm text-muted" dir="ltr">
                {d.phone}
              </p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="ad-btn ad-btn-sm" href={`mailto:${d.email}`}>
                <Mail className="size-3.5" aria-hidden /> {t("Email")}
              </a>
              {d.phone ? (
                <a className="ad-btn ad-btn-sm" href={`tel:${d.phone}`}>
                  <Phone className="size-3.5" aria-hidden /> {t("Call")}
                </a>
              ) : null}
              {d.phone ? (
                <a className="ad-btn ad-btn-sm" href={wa(d.phone)} target="_blank" rel="noopener">
                  <MessageCircle className="size-3.5" aria-hidden /> WhatsApp
                </a>
              ) : null}
            </div>
          </Panel>
          <Panel title={t("Addresses")}>
            {!d.hasAccount ? <p className="mb-2 text-xs text-muted">{t("Ordered as a guest, without an account")}</p> : null}
            {d.addresses.length === 0 ? (
              <Empty>{t("No saved address.")}</Empty>
            ) : (
              <ul className="grid gap-2">
                {d.addresses.map((a) => (
                  <li key={a.id} className="rounded-lg border border-ink/10 p-3 text-sm dark:border-white/8">
                    {[a.governorate, a.city].filter(Boolean).join(" · ")}
                    <span className="block text-muted">{a.street}</span>
                    {a.isDefault ? (
                      <span className="mt-1.5 inline-block">
                        <Pill tone="accent">{t("Default")}</Pill>
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
