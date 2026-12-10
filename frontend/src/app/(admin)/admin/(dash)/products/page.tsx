"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { useIsAdmin } from "@/components/admin/session";
import { ButtonLink, EmptyRow, ErrorLine, Meter, PageTitle, Pagination, Pill, Segmented, SkeletonRows, TableCard } from "@/components/admin/kit";
import { useAdmin } from "@/lib/admin-i18n";
import { get, getPage } from "@/lib/admin/api";
import type { Category, Product } from "@/lib/admin/types";
import { useDebounced, useUrlState } from "@/lib/admin/url-state";

function ProductsInner() {
  const { t, tn, money, lang } = useAdmin();
  const isAdmin = useIsAdmin();
  const url = useUrlState();
  const show = (url.get("show") || "all") as "all" | "active" | "hidden" | "deleted";
  const page = Number(url.get("page", "1")) || 1;
  const [search, setSearch] = useState(url.get("q"));
  const q = useDebounced(search);
  useEffect(() => {
    if (q !== url.get("q")) url.set({ q });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const query = { show, categoryId: url.get("category"), search: url.get("q"), page, limit: 20 };
  const products = useQuery({
    queryKey: ["admin", "products", query],
    queryFn: () => getPage<Product>("products/admin/all", query),
    placeholderData: keepPreviousData,
  });
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: () => get<Category[]>("categories/admin/all") });
  const counts = products.data?.meta?.counts;
  const docs = products.data?.data ?? [];

  return (
    <>
      <PageTitle
        title={t("Products")}
        aside={
          <>
            <span className="text-sm text-muted">{tn("{n} product|{n} products", counts?.all ?? 0)}</span>
            {isAdmin ? (
              <ButtonLink href="/admin/products/new" variant="primary">
                <Plus size={15} /> {t("New product")}
              </ButtonLink>
            ) : null}
          </>
        }
      />
      <ErrorLine error={products.error} />
      <TableCard
        title={t({ all: "All products", active: "In the store", hidden: "Hidden", deleted: "Deleted" }[show])}
        count={products.data?.meta?.totalDocs}
        toolbar={
          <>
            <Segmented
              label={t("Show")}
              value={show}
              onChange={(v) => url.set({ show: v === "all" ? null : v })}
              options={[
                { value: "all", label: t("All"), count: counts?.all ?? 0 },
                { value: "active", label: t("In the store"), count: counts?.active ?? 0 },
                { value: "hidden", label: t("Hidden"), count: counts?.hidden ?? 0 },
                { value: "deleted", label: t("Deleted"), count: counts?.deleted ?? 0 },
              ]}
            />
            <div className="relative min-w-[12rem] flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input type="search" aria-label={t("Search")} className="ad-input ps-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Name or SKU")} />
            </div>
            <select aria-label={t("Category")} className="ad-select !w-auto" value={query.categoryId} onChange={(e) => url.set({ category: e.target.value })}>
              <option value="">{t("All categories")}</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {(lang === "ar" && c.nameAr) || c.name}
                </option>
              ))}
            </select>
          </>
        }
        footer={(products.data?.meta?.totalPages ?? 1) > 1 ? <Pagination page={page} totalPages={products.data?.meta?.totalPages ?? 1} onPage={(p) => url.set({ page: p })} /> : undefined}
      >
        <div className={`transition-opacity ${products.isFetching || url.pending ? "opacity-60" : ""}`} aria-busy={products.isFetching}>
          {products.isPending ? (
            <div className="p-5">
              <SkeletonRows rows={8} />
            </div>
          ) : docs.length === 0 ? (
            <EmptyRow>{t("No products match these filters.")}</EmptyRow>
          ) : (
            <table className="ad-table">
              <thead>
                <tr>
                  <th>{t("Product")}</th>
                  <th>{t("Category")}</th>
                  <th className="text-end">{t("Price")}</th>
                  <th>{t("Stock")}</th>
                  <th>{t("State")}</th>
                  <th>
                    <span className="sr-only">{t("Edit")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {docs.map((p) => {
                  const cat = typeof p.categoryId === "object" ? p.categoryId : null;
                  const threshold = p.lowStockThreshold ?? 5;
                  const low = p.stock <= threshold;
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/admin/products/${p.id}`} className="flex items-center gap-3 hover:underline">
                          {p.imageUrls[0] ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.imageUrls[0]} alt="" className="size-10 shrink-0 rounded-lg border border-ink/10 object-cover" loading="lazy" />
                          ) : (
                            <span aria-hidden className="size-10 shrink-0 rounded-lg bg-ink/6" />
                          )}
                          <span className="min-w-0">
                            <span className="block max-w-[18rem] truncate font-medium">{(lang === "ar" && p.nameAr) || p.name}</span>
                            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                              {p.variants?.length ? tn("{n} version|{n} versions", p.variants.length) : p.sku}
                              {p.isFeatured ? <Pill tone="accent">{t("On the home page")}</Pill> : null}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="text-muted">{cat ? (lang === "ar" && cat.nameAr) || cat.name : "—"}</td>
                      <td className="text-end tabular-nums">
                        <span className="block font-semibold">{money(p.finalPriceCents)}</span>
                        {p.discountPercent > 0 ? <span className="text-xs text-muted line-through">{money(p.priceCents)}</span> : null}
                      </td>
                      <td>
                        <Meter
                          value={p.stock}
                          max={Math.max(threshold * 4, p.stock, 1)}
                          label={p.stock <= 0 ? t("Sold out") : low ? t("{n} · Low", { n: p.stock }) : String(p.stock)}
                          tone={p.stock <= 0 ? "danger" : low ? "warning" : "accent"}
                        />
                      </td>
                      <td>
                        {p.isDeleted ? <Pill tone="danger">{t("Deleted")}</Pill> : p.isActive ? <Pill tone="success">{t("In the store")}</Pill> : <Pill tone="muted">{t("Hidden")}</Pill>}
                      </td>
                      <td className="text-end">
                        <Link href={`/admin/products/${p.id}`} className="ad-btn ad-btn-sm">
                          {t("Edit")}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </TableCard>
    </>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={8} />}>
      <ProductsInner />
    </Suspense>
  );
}
