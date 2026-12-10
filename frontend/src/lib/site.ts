/** Canonical site facts shared by metadata, sitemap, robots and structured data */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export const SITE_NAME = 'DI BARISTA COFFEE';

/** Other spellings people type when searching for the brand (Organization.alternateName) */
export const SITE_ALT_NAMES = ['DI BARISTA', 'Di Barista Coffee', 'DIBARESTA', 'دي باريستا', 'دي باريستا كوفي'];

export const SITE_DESCRIPTION =
  'Specialty coffee from Cairo: coffee capsules, coffee beans and grinded coffee, delivered across Egypt.';

export const SITE_KEYWORDS = [
  'DI BARISTA',
  'DI BARISTA coffee',
  'دي باريستا',
  'specialty coffee Egypt',
  'coffee roastery Cairo',
  'Arabic coffee with cardamom',
  'قهوة بالهيل',
  'كبسولات قهوة',
  'محمصة قهوة القاهرة',
  'coffee beans Cairo',
  'buy coffee online Egypt',
  'coffee capsules Egypt',
  'Turkish coffee',
  'قهوة مختصة',
  'بن مختص القاهرة',
  'قهوة تركي',
  'شراء قهوة اونلاين مصر',
];

/** Serialize JSON-LD safely: `<` is escaped so data can never close the <script> tag */
export function toJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/**
 * Social accounts shown in the footer. Leave a value empty to hide it.
 * Set them with env vars so no code change is needed, e.g. NEXT_PUBLIC_INSTAGRAM_URL.
 */
export const SOCIAL_LINKS: Array<{ name: string; url: string }> = [
  { name: 'Instagram', url: process.env.NEXT_PUBLIC_INSTAGRAM_URL || '' },
  { name: 'TikTok', url: process.env.NEXT_PUBLIC_TIKTOK_URL || '' },
  { name: 'Facebook', url: process.env.NEXT_PUBLIC_FACEBOOK_URL || '' },
  { name: 'WhatsApp', url: process.env.NEXT_PUBLIC_WHATSAPP_URL || '' },
].filter((link) => /^https:\/\//.test(link.url));

/** Public contact inbox (shown on the contact page and in structured data) */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || 'contact@dibarista.com';

/** Public phone, taken from the WhatsApp link (https://wa.me/<digits>) so there is one source */
export const CONTACT_PHONE = (() => {
  const digits = (process.env.NEXT_PUBLIC_WHATSAPP_URL || '').match(/wa\.me\/(\d{8,15})/)?.[1];
  return digits ? `+${digits}` : '';
})();
