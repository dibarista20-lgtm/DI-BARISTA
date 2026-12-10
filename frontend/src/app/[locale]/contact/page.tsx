import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/store/PageHeader';
import { SiteFooter } from '@/components/store/SiteFooter';
import { getDictionary, isLocale } from '@/lib/i18n';
import { CONTACT_EMAIL, CONTACT_PHONE, SITE_NAME, SITE_URL, SOCIAL_LINKS, toJsonLd } from '@/lib/site';

type Params = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return { robots: { index: false } };
  const t = getDictionary(locale);
  return {
    title: t.info.contact,
    description: t.info.contactMeta,
    alternates: {
      canonical: `/${locale}/contact`,
      languages: { en: '/en/contact', ar: '/ar/contact', 'x-default': '/en/contact' },
    },
    openGraph: { type: 'website', siteName: SITE_NAME, url: `/${locale}/contact`, images: [`/${locale}/opengraph-image`], title: t.info.contact, description: t.info.contactMeta },
  };
}

/** Contact us: email, phone, WhatsApp, and a link to the footer's message form */
export default async function ContactPage({ params }: Params) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const whatsapp = SOCIAL_LINKS.find((s) => s.name === 'WhatsApp')?.url;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    url: `${SITE_URL}/${locale}/contact`,
    name: t.info.contact,
    inLanguage: locale,
    about: { '@id': `${SITE_URL}/#organization` },
    isPartOf: { '@id': `${SITE_URL}/#website` },
  };

  return (
    <>
      <PageHeader title={t.info.contact} locale={locale} />
      <main id="main" className="category-page contact-page" data-nav="page">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: toJsonLd(jsonLd) }} />
        <p className="category-intro">{t.info.contactIntro}</p>
        <dl className="contact-details">
          <dt>{t.info.email}</dt>
          <dd>
            <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr">{CONTACT_EMAIL}</a>
          </dd>
          {CONTACT_PHONE && (
            <>
              <dt>{t.info.phone}</dt>
              <dd>
                <a href={`tel:${CONTACT_PHONE}`} dir="ltr">{CONTACT_PHONE}</a>
              </dd>
            </>
          )}
          {whatsapp && (
            <>
              <dt>{t.info.whatsapp}</dt>
              <dd>
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" dir="ltr">{CONTACT_PHONE || 'WhatsApp'}</a>
              </dd>
            </>
          )}
        </dl>
        <p className="category-intro">{t.info.delivery}</p>
        {/* The message form is in the footer below (one form per page keeps its ids unique) */}
        <a href="#contact" className="story-link">
          {t.footer.contactTitle}
        </a>
      </main>
      <SiteFooter locale={locale} />
    </>
  );
}
