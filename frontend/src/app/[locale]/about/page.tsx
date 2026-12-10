import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/store/PageHeader';
import { SiteFooter } from '@/components/store/SiteFooter';
import { StorySection } from '@/components/store/StorySection';
import { getDictionary, isLocale } from '@/lib/i18n';
import { SITE_NAME, SITE_URL, toJsonLd } from '@/lib/site';

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return { robots: { index: false } };
  const t = getDictionary(locale);
  return {
    title: t.info.about,
    description: t.info.aboutMeta,
    alternates: {
      canonical: `/${locale}/about`,
      languages: { en: '/en/about', ar: '/ar/about', 'x-default': '/en/about' },
    },
    openGraph: { type: 'website', siteName: SITE_NAME, url: `/${locale}/about`, images: [`/${locale}/opengraph-image`], title: t.info.about, description: t.info.aboutMeta },
  };
}

/** About us: the brand story plus delivery facts, linked from the footer */
export default async function AboutPage({ params }: Params) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    url: `${SITE_URL}/${locale}/about`,
    name: t.info.about,
    inLanguage: locale,
    about: { '@id': `${SITE_URL}/#organization` },
    isPartOf: { '@id': `${SITE_URL}/#website` },
  };

  return (
    <>
      <PageHeader title={t.info.about} locale={locale} />
      <main id="main" className="category-page" data-nav="page">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />
        <StorySection locale={locale} />
        <p className="category-intro">{t.info.delivery}</p>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
