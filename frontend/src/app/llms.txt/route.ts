import { NextRequest } from 'next/server';
import { isLocale } from '@/lib/i18n';
import { buildSiteMarkdown } from '@/lib/agent-markdown';

/**
 * GET /llms.txt: a Markdown summary of the store for AI agents (llmstxt.org).
 * ?lang=ar gives the Arabic version; the proxy also uses it to answer
 * `Accept: text/markdown` requests for the homepage.
 */
export async function GET(request: NextRequest) {
  // Set by the proxy when it answers a homepage request that asked for Markdown
  const negotiatedLang = request.headers.get('x-markdown-lang');
  const lang = negotiatedLang || request.nextUrl.searchParams.get('lang');
  const body = await buildSiteMarkdown(isLocale(lang) ? lang : 'en');
  // Answering for the homepage URL: never let a shared cache hand this Markdown to browsers
  const negotiated = Boolean(negotiatedLang);
  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': negotiated ? 'private, no-store' : 'public, max-age=300',
      Vary: 'Accept',
    },
  });
}
