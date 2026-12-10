import { getDictionary, type Locale } from '@/lib/i18n';
import { CONTACT_EMAIL, CONTACT_PHONE, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site';
import { CATEGORY_PAGES, getStoreCatalog } from '@/lib/storefront-products';

/**
 * A plain Markdown summary of the store for AI agents: served as /llms.txt and as the
 * homepage when a client sends `Accept: text/markdown`. Built from the live catalog.
 */
export async function buildSiteMarkdown(locale: Locale): Promise<string> {
  const dict = getDictionary(locale);
  const catalog = await getStoreCatalog(locale);
  const base = `${SITE_URL}/${locale}`;
  const other = locale === 'en' ? 'ar' : 'en';

  const lines = [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    dict.info.delivery,
    '',
    '## Pages',
    '',
    `- [Home](${base})`,
    ...CATEGORY_PAGES.map((c) => `- [${dict.category.pages[c.tab].title}](${base}/shop/${c.slug})`),
    `- [${dict.info.about}](${base}/about)`,
    `- [${dict.info.contact}](${base}/contact)`,
    `- [${dict.footer.trackOrder}](${base}/track-order)`,
    `- [${other === 'ar' ? 'العربية' : 'English'}](${SITE_URL}/${other})`,
    `- [Sitemap](${SITE_URL}/sitemap.xml)`,
    '',
    '## Products',
    '',
    ...catalog.map((p) => {
      const price = `${p.hasOptions ? `${dict.shop.from} ` : ''}${p.price}`;
      const notes = p.notes ? ` · ${p.notes}` : '';
      return `- [${p.name}](${base}/products/${encodeURIComponent(p.slug)}): ${price}${notes}`;
    }),
    '',
    '## Contact',
    '',
    `- ${dict.info.email}: ${CONTACT_EMAIL}`,
    ...(CONTACT_PHONE ? [`- ${dict.info.phone}: ${CONTACT_PHONE}`] : []),
    '',
  ];
  return lines.join('\n');
}
