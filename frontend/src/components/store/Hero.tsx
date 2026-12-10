import { Suspense } from 'react';
import { getDictionary, type Locale } from '@/lib/i18n';
import { getHeroProducts } from '@/lib/storefront-products';
import { AnnouncementStrip } from './AnnouncementStrip';
import { HeroMedia } from './HeroMedia';
import { HeroProductCard } from './HeroProductCard';
import { Logo3D } from './Logo3D';

/** Brand wordmark: kept in Latin in both languages, like the logo */
export const WORDMARK = 'DI BARISTA';

/** true: the 3D brand logo (bean + DI BARISTA) on the hero; false: the flat text wordmark */
const LOGO_3D = true;

/** The featured-coffee card: the only part of the hero that needs the catalog */
async function HeroProducts({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const products = await getHeroProducts(locale);
  if (products.length === 0) return null;
  return (
    <HeroProductCard
      products={products}
      t={t.hero}
      roastNames={t.roast}
      addingLabel={t.cart.adding}
      locale={locale}
    />
  );
}

/** The hero frame, video and wordmark are static, so they are always in the first HTML;
    only the product card waits for the catalog */
export function Hero({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);

  return (
    <header className="hero-frame" data-nav="dark">
      <AnnouncementStrip locale={locale} />
      <div className="hero-stage">
        <HeroMedia t={t.hero} />
        <div className="hero-shade" aria-hidden="true" />

        <h1 className="hero-wordmark" data-logo3d={LOGO_3D || undefined}>
          <span className="sr-only">{t.hero.heading}</span>
          {LOGO_3D ? (
            <Logo3D />
          ) : (
            <>
              {/* textLength spreads the letters edge to edge at any screen width */}
              <svg
                viewBox="0 0 1400 118"
                role="presentation"
                aria-hidden="true"
                focusable="false"
              >
                <text
                  x="0"
                  y="118"
                  textLength="1400"
                  lengthAdjust="spacing"
                  direction="ltr"
                >
                  {WORDMARK}
                </text>
              </svg>
            </>
          )}
        </h1>

        <Suspense fallback={null}>
          <HeroProducts locale={locale} />
        </Suspense>
      </div>
    </header>
  );
}
