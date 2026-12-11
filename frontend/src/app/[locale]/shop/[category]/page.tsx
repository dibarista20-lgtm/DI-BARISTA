import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/store/PageHeader';
import { SiteFooter } from '@/components/store/SiteFooter';
import { ProductTile } from '@/components/store/shop/ProductTile';
import { RevealHere } from '@/components/store/motion/RevealHere';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { SITE_NAME, SITE_URL, toJsonLd } from '@/lib/site';
import { CATEGORY_PAGES, categoryPageBySlug, getStoreCatalog } from '@/lib/storefront-products';

type Params = { params: Promise<{ locale: string; category: string }> };

/** One page per coffee category, in both languages: /en/shop/coffee-capsules, /ar/shop/grinded… */
export function generateStaticParams() {
  return CATEGORY_PAGES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, category } = await params;
  const page = categoryPageBySlug(category);
  if (!isLocale(locale) || !page) return { robots: { index: false } };
  const t = getDictionary(locale).category.pages[page.tab];
  const path = `/shop/${page.slug}`;
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: {
      canonical: `/${locale}${path}`,
      languages: { en: `/en${path}`, ar: `/ar${path}`, 'x-default': `/en${path}` },
    },
    openGraph: { type: 'website', siteName: SITE_NAME, url: `/${locale}${path}`, images: [`/${locale}/opengraph-image`], title: t.metaTitle, description: t.metaDescription },
  };
}

/** The category's products and their structured data (needs the live catalog) */
async function CategoryProducts({ locale, slug }: { locale: Locale; slug: string }) {
  const page = categoryPageBySlug(slug)!;
  const dict = getDictionary(locale);
  const t = dict.category.pages[page.tab];
  const catalog = await getStoreCatalog(locale);
  const products = catalog.filter((p) => p.categorySlugs.includes(page.slug));
  const url = `${SITE_URL}/${locale}/shop/${page.slug}`;

  // Category list + breadcrumb for Google
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${url}#page`,
        url,
        name: t.title,
        description: t.metaDescription,
        inLanguage: locale,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: products.length,
          itemListElement: products.map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `${SITE_URL}/${locale}/products/${encodeURIComponent(p.slug)}`,
            name: p.name,
          })),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${SITE_URL}/${locale}` },
          { '@type': 'ListItem', position: 2, name: t.title, item: url },
        ],
      },
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />
      {products.length === 0 ? (
        <p className="shop-empty">{dict.shop.empty}</p>
      ) : (
        <ul className="shop-grid" data-reveal-group>
          {products.map((product) => (
            <li key={product.id}>
            <ProductTile product={product} locale={locale} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default async function CategoryPage({ params }: Params) {
  const { locale, category } = await params;
  const page = categoryPageBySlug(category);
  if (!isLocale(locale) || !page) notFound();
  const dict = getDictionary(locale);
  const t = dict.category.pages[page.tab];

  return (
    <>
      <PageHeader title={t.title} locale={locale} />
      <main id="main" className="category-page" data-nav="page">
        <RevealHere watch={page.slug} />
        <nav className="category-crumbs" aria-label="Breadcrumb">
          <Link href={`/${locale}`}>{dict.category.breadcrumbHome}</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page">{t.title}</span>
        </nav>
        <p className="category-intro">{t.intro}</p>

        {/* Products sit in Suspense so a build without the API streams them instead of failing */}
        <Suspense fallback={null}>
          <CategoryProducts locale={locale} slug={page.slug} />
        </Suspense>

        <nav className="category-more" aria-label={dict.category.otherCategories}>
          <h2 className="footer-h ui-caps">{dict.category.otherCategories}</h2>
          <ul>
            {CATEGORY_PAGES.filter((c) => c.slug !== page.slug).map((c) => (
              <li key={c.slug}>
                <Link href={`/${locale}/shop/${c.slug}`}>{dict.category.pages[c.tab].title}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}

