import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  integrations: [tailwind(), sitemap()],
  site: 'https://www.benoit-guelin.fr',
  // The CSP in public/_headers blocks inline scripts and styles: always emit files.
  vite: { build: { assetsInlineLimit: 0 } },
});
