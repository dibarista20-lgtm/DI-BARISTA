'use client';

import { useEffect } from 'react';
import type { Locale } from '@/lib/i18n';

type ToolResult = { content: Array<{ type: 'text'; text: string }> };
type ModelContext = {
  registerTool?: (tool: {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    execute: (input: Record<string, unknown>) => Promise<ToolResult>;
  }) => unknown;
  unregisterTool?: (name: string) => void;
};

const TOOL = 'search_products';

/**
 * WebMCP: lets an AI agent in the visitor's browser search the catalog
 * (navigator.modelContext.registerTool). Read-only; does nothing where the API is missing.
 */
export function AgentTools({ locale }: { locale: Locale }) {
  useEffect(() => {
    const mc = (navigator as Navigator & { modelContext?: ModelContext }).modelContext;
    if (!mc?.registerTool) return;
    try {
      mc.registerTool({
        name: TOOL,
        description:
          'Search DI BARISTA coffee products by name or flavour. Returns each match with its price in EGP and page URL.',
        inputSchema: {
          type: 'object',
          properties: { query: { type: 'string', description: 'What to look for, e.g. "cardamom" or "espresso beans"' } },
          required: ['query'],
        },
        async execute(input) {
          const q = String(input.query ?? '').trim().slice(0, 80);
          const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&locale=${locale}`);
          const json = (await res.json()) as { data?: Array<{ name: string; price: string; slug: string; hasOptions: boolean }> };
          const items = (json.data ?? []).map((p) => ({
            name: p.name,
            price: p.price,
            priceIsFrom: p.hasOptions,
            url: `${location.origin}/${locale}/products/${encodeURIComponent(p.slug)}`,
          }));
          return { content: [{ type: 'text', text: JSON.stringify(items) }] };
        },
      });
    } catch {
      // Already registered (e.g. after a language switch) or an older draft of the API
    }
    return () => {
      try {
        mc.unregisterTool?.(TOOL);
      } catch {}
    };
  }, [locale]);

  return null;
}
