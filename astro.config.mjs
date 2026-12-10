// @ts-check
import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';
import tailwindcss from '@tailwindcss/vite';
import pwaAssets from './src/integrations/pwa-assets.mjs';

export default defineConfig({
  output: 'static',
  compressHTML: true,
  integrations: [preact(), pwaAssets()],
  vite: {
    plugins: [tailwindcss()],
  },
  build: {
    format: 'directory',
  },
});
