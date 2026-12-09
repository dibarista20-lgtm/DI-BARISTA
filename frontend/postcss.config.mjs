/**
 * Tailwind for webpack builds (`npm run build`, the production build used on Hostinger and Vercel).
 * Turbopack (`npm run dev`, `npm run build:turbopack`) uses the @tailwindcss/turbopack loader in next.config.ts instead,
 * so the plugin is switched on by TAILWIND_POSTCSS to avoid running Tailwind twice.
 * Hostinger's build servers stop the separate worker process Turbopack runs that loader in.
 */
const config = {
  plugins: process.env.TAILWIND_POSTCSS === '1' ? { '@tailwindcss/postcss': {} } : {},
};

export default config;
