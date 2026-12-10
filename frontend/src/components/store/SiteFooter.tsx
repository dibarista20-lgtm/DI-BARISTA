import Link from 'next/link';
import { cacheLife } from 'next/cache';
import { getDictionary, type Locale } from '@/lib/i18n';
import { CONTACT_EMAIL, CONTACT_PHONE, SOCIAL_LINKS } from '@/lib/site';
import { CATEGORY_PAGES } from '@/lib/storefront-products';
import { ContactForm } from './ContactForm';
import { FooterActions } from './FooterActions';
import { BrandLogo } from './BrandLogo';

async function currentYear() {
  'use cache';
  cacheLife('days');
  return new Date().getFullYear();
}

/** Brand slogan: kept in English in both languages, like the logo */
const SLOGAN = 'Loved coffee all along';
const UAE_STORE_URL = 'https://dibarista.ae';

const GALLERY = ['/media/story/social-1.webp', '/media/story/social-2.webp', '/media/story/social-3.webp'];

export async function SiteFooter({ locale }: { locale: Locale }) {
  const dict = getDictionary(locale);
  const t = dict.footer;
  const tabs = dict.shop.tabs;
  const year = await currentYear();
  const instagram = SOCIAL_LINKS.find((s) => s.name === 'Instagram')?.url;

  return (
    <footer className="site-footer" data-nav="page" aria-label={t.label}>
      <div className="footer-cols" data-social={SOCIAL_LINKS.length > 0}>
        <nav className="footer-col" aria-label={t.help}>
          <h2 className="footer-h ui-caps">{t.help}</h2>
          <ul>
            <li>
              <Link href={`/${locale}/track-order`}>{t.trackOrder}</Link>
            </li>
            <li>
              <Link href={`/${locale}/contact`}>{t.contactUs}</Link>
            </li>
            <li>
              <Link href={`/${locale}/about`}>{dict.info.about}</Link>
            </li>
            <li>
              <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr">{CONTACT_EMAIL}</a>
            </li>
            {CONTACT_PHONE && (
              <li>
                <a href={`tel:${CONTACT_PHONE}`} dir="ltr">{CONTACT_PHONE}</a>
              </li>
            )}
            <FooterActions searchLabel={t.search} bagLabel={t.bag} />
          </ul>
        </nav>

        <nav className="footer-col" aria-label={t.shop}>
          <h2 className="footer-h ui-caps">{t.shop}</h2>
          <ul>
            <li>
              <Link href={`/${locale}#catalog`}>{t.allCoffee}</Link>
            </li>
            {CATEGORY_PAGES.map((c) => (
              <li key={c.slug}>
                <Link href={`/${locale}/shop/${c.slug}`}>{tabs[c.tab]}</Link>
              </li>
            ))}
          </ul>
        </nav>

        {SOCIAL_LINKS.length > 0 && (
          <nav className="footer-col" aria-label={t.social}>
            <h2 className="footer-h ui-caps">{t.social}</h2>
            <ul>
              {SOCIAL_LINKS.map((s) => (
                <li key={s.name}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer">
                    {s.name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="footer-col footer-contact">
          <h2 className="footer-h ui-caps">{t.contactTitle}</h2>
          <ContactForm locale={locale} />
          <div className="footer-gallery">
            {GALLERY.map((src, i) => {
              // eslint-disable-next-line @next/next/no-img-element
              const img = <img src={src} alt="" width={300} height={300} loading="lazy" decoding="async" />;
              return instagram ? (
                <a key={src} href={instagram} target="_blank" rel="noopener noreferrer" aria-label={`Instagram ${i + 1}`}>
                  {img}
                </a>
              ) : (
                <span key={src}>{img}</span>
              );
            })}
          </div>
        </div>
      </div>

      <a className="footer-uae" href={UAE_STORE_URL} target="_blank" rel="noopener">
        <span className="footer-uae-text">
          <span className="footer-uae-eyebrow ui-caps">{t.uaeEyebrow}</span>
          <span className="footer-uae-title">{t.uaeTitle}</span>
        </span>
        <span className="footer-uae-cta">
          <span dir="ltr">dibarista.ae</span>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
            <path d="M5 11 11 5M6 5h5v5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </a>

      {/* Sign-off: the brand logo (bean + DI BARISTA) in the brand colour, the slogan under it */}
      <div className="footer-signoff">
        <BrandLogo className="footer-logo" />
        <p className="footer-slogan" dir="ltr" lang="en">
          {SLOGAN}
        </p>
      </div>

      <p className="footer-legal">{t.rights(year)}</p>
    </footer>
  );
}
