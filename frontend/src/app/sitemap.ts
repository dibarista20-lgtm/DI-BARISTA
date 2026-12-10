import type { MetadataRoute } from 'next';
import { LOCALES } from '@/lib/i18n';
import { SITE_URL } from '@/lib/site';
import { CATEGORY_PAGES, getStoreCatalog } from '@/lib/storefront-products';

/** Home, the coffee category pages, about/contact and every product page, in both languages with hreflang alternates */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pairs = (path: string) =>
    Object.fromEntries(LOCALES.map((l) => [l, `${SITE_URL}/${l}${path}`]));

  const catalog = await getStoreCatalog('en');
  // lastmod: each product's own last edit; list pages change when any product does
  const productDate = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso) : undefined);
  const newest = catalog
    .map((p) => productDate(p.updatedAt))
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.getTime() - a.getTime())[0];
  const listDate = newest ? { lastModified: newest } : {};

  const home: MetadataRoute.Sitemap = LOCALES.map((locale) => ({
    url: `${SITE_URL}/${locale}`,
    ...listDate,
    changeFrequency: 'daily',
    priority: 1,
    alternates: { languages: pairs('') },
  }));

  const categories: MetadataRoute.Sitemap = CATEGORY_PAGES.flatMap((c) =>
    LOCALES.map((locale) => ({
      url: `${SITE_URL}/${locale}/shop/${c.slug}`,
      ...listDate,
      changeFrequency: 'weekly' as const,
      priority: 0.9,
      alternates: { languages: pairs(`/shop/${c.slug}`) },
    })),
  );

  const info: MetadataRoute.Sitemap = ['/about', '/contact'].flatMap((path) =>
    LOCALES.map((locale) => ({
      url: `${SITE_URL}/${locale}${path}`,
      changeFrequency: 'monthly' as const,
      priority: 0.5,
      alternates: { languages: pairs(path) },
    })),
  );

  const products: MetadataRoute.Sitemap = catalog.flatMap((p) =>
    LOCALES.map((locale) => ({
      url: `${SITE_URL}/${locale}/products/${encodeURIComponent(p.slug)}`,
      ...(productDate(p.updatedAt) ? { lastModified: productDate(p.updatedAt) } : {}),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
      alternates: { languages: pairs(`/products/${encodeURIComponent(p.slug)}`) },
      images: p.images.slice(0, 4).map((u) => (u.startsWith('http') ? u : `${SITE_URL}${u}`)),
    })),
  );

  return [...home, ...categories, ...info, ...products];
}
