"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Avatar, EmptyRow, ErrorLine, PageTitle, Pagination, Pill, SkeletonRows, TableCard } from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { getPage } from "@/lib/admin/api";
import { useDebounced, useUrlState } from "@/lib/admin/url-state";

type Customer = {
  identifier: string;
  name: string;
  email: string;
  phone: string;
  hasAccount: boolean;
  since: string;
  orders: number;
  spentCents: number;
  lastOrderAt: string;
  loyaltyPoints: number;
};

function CustomersInner() {
  const { t, tn, money, dateOnly, num } = useAdmin();
  const url = useUrlState();
  const page = Number(url.get("page", "1")) || 1;
  const [search, setSearch] = useState(url.get("q"));
  const q = useDebounced(search);
  useEffect(() => {
    if (q !== url.get("q")) url.set({ q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  const query = { search: url.get("q"), page, limit: 20 };
  const list = useQuery({
    queryKey: ["admin", "customers", query],
    queryFn: () => getPage<Customer>("admin/customers", query),
    placeholderData: keepPreviousData,
  });
  const docs = list.data?.data ?? [];

  return (
    <>
      <PageTitle title={t("Customers")} aside={<span className="text-sm text-muted">{tn("{n} customer|{n} customers", list.data?.meta?.totalDocs ?? 0)}</span>} />
      <ErrorLine error={list.error} />
      <TableCard
        title={t("All customers")}
        count={list.data?.meta?.totalDocs}
        toolbar={
          <div className="relative min-w-[14rem] flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" aria-label={t("Search")} className="ad-input ps-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Name, email or phone")} />
          </div>
        }
        footer={(list.data?.meta?.totalPages ?? 1) > 1 ? <Pagination page={page} totalPages={list.data?.meta?.totalPages ?? 1} onPage={(p) => url.set({ page: p })} /> : undefined}
      >
        <div className={`transition-opacity ${list.isFetching || url.pending ? "opacity-60" : ""}`}>
          {list.isPending ? (
            <div className="p-5">
              <SkeletonRows rows={8} />
            </div>
          ) : docs.length === 0 ? (
            <EmptyRow>{query.search ? t("No customers match this search.") : t("Customers appear here after their first order.")}</EmptyRow>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t("Customer")}</th>
                  <th className="text-end">{t("Orders")}</th>
                  <th className="text-end">{t("Spent")}</th>
                  <th className="text-end">{t("Points")}</th>
                  <th>{t("Last order")}</th>
                  <th>
                    <span className="sr-only">{t("View orders")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {docs.map((c) => (
                  <tr key={c.identifier}>
                    <td>
                      <Link href={`/admin/customers/${encodeURIComponent(c.identifier)}`} className="flex items-center gap-3">
                        <Avatar name={c.name || c.email} />
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className="max-w-[16rem] truncate font-medium hover:underline">{c.name || c.email}</span>
                            <Pill tone={c.hasAccount ? "success" : "muted"} dot={false}>
                              {c.hasAccount ? t("Account") : t("Guest")}
                            </Pill>
                          </span>
                          <span dir="ltr" className="block max-w-[18rem] truncate text-xs text-muted rtl:text-right">
                            {c.email}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="text-end tabular-nums">{num(c.orders)}</td>
                    <td className="text-end font-semibold tabular-nums">{money(c.spentCents)}</td>
                    <td className="text-end tabular-nums">{num(c.loyaltyPoints)}</td>
                    <td className="whitespace-nowrap text-muted">{dateOnly(c.lastOrderAt)}</td>
                    <td className="text-end">
                      <Link className="ad-btn ad-btn-sm" href={`/admin/orders?customer=${encodeURIComponent(c.identifier)}`}>
                        {t("View orders")}
                      </Link>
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

export default function CustomersPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={8} />}>
      <CustomersInner />
    </Suspense>
  );
}
