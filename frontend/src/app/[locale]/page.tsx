import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Hero } from '@/components/store/Hero';
import { ShopSection } from '@/components/store/shop/ShopSection';
import { RitualSection } from '@/components/store/RitualSection';
import { JournalSection } from '@/components/store/JournalSection';
import { MarqueeBand } from '@/components/store/MarqueeBand';
import { ExploreSection } from '@/components/store/ExploreSection';
import { StorySection } from '@/components/store/StorySection';
import { SiteFooter } from '@/components/store/SiteFooter';
import { isLocale, type Locale } from '@/lib/i18n';
import { SITE_URL, toJsonLd } from '@/lib/site';
import { getStoreCatalog } from '@/lib/storefront-products';

/** Every product with its price as schema.org Offers, so prices are readable without JavaScript */
async function ProductsJsonLd({ locale }: { locale: Locale }) {
  const catalog = await getStoreCatalog(locale);
  const productsLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    numberOfItems: catalog.length,
    itemListElement: catalog.map((p, i) => {
      const url = `${SITE_URL}/${locale}/products/${encodeURIComponent(p.slug)}`;
      return {
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Product',
          name: p.name,
          url,
          ...(p.images[0] ? { image: p.images[0].startsWith('http') ? p.images[0] : `${SITE_URL}${p.images[0]}` } : {}),
          brand: { '@id': `${SITE_URL}/#organization` },
          offers: {
            '@type': p.hasOptions ? 'AggregateOffer' : 'Offer',
            ...(p.hasOptions ? { lowPrice: p.priceValue } : { price: p.priceValue }),
            priceCurrency: 'EGP',
            availability: 'https://schema.org/InStock',
            url,
          },
        },
      };
    }),
  };

  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(productsLd) }} />;
}

export default async function HomePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <>
      <Suspense fallback={null}>
        <ProductsJsonLd locale={locale} />
      </Suspense>
      {/* Product-driven sections sit in Suspense: if the API is down at build time their data is
          short-lived and they stream in at request time instead of failing the prerender */}
      <Suspense fallback={null}>
        <Hero locale={locale} />
      </Suspense>
      <main id="main" className="store-main">
        {/* searchParams is passed down un-awaited so only the grid waits for it (the rest stays static) */}
        <ShopSection locale={locale} searchParams={searchParams} />
        <RitualSection locale={locale} />
        <JournalSection locale={locale} />
        <MarqueeBand locale={locale} />
        <Suspense fallback={null}>
          <ExploreSection locale={locale} />
        </Suspense>
        <StorySection locale={locale} />
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
