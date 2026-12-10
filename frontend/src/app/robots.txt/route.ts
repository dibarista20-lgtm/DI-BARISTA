import { SITE_URL } from '@/lib/site';

/**
 * robots.txt as plain text so it can carry a Content-Signal line
 * (https://contentsignals.org): search engines and AI answers may use the content,
 * training AI models on it is not allowed.
 */
export function GET() {
  const body = [
    'User-Agent: *',
    'Content-Signal: search=yes, ai-input=yes, ai-train=no',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /en/checkout',
    'Disallow: /ar/checkout',
    'Disallow: /checkout',
    '',
    `Host: ${SITE_URL}`,
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
