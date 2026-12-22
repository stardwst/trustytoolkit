import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import tailwindcss from "@tailwindcss/vite"
import { defaultLocale, locales } from "@trustytoolkit/utils/i18n"
import { defineConfig } from "astro/config"

import { site } from "./src/site.ts"

export default defineConfig({
  site: site.url,
  // Workers serves merge-pdf.html at /merge-pdf, which is how every link is written.
  trailingSlash: "never",
  build: { format: "file" },
  i18n: { defaultLocale, locales: [...locales] },
  integrations: [react(), sitemap()],
  // What may run on a page. Astro adds a hash for each script and style it writes into the page.
  // Where a page may send data is in public/_headers, which covers Web Workers too.
  security: {
    csp: {
      scriptDirective: { resources: ["'self'", "'wasm-unsafe-eval'"] },
      styleDirective: {
        // Ark UI places and sizes its elements with style attributes.
        resources: ["'self'", { resource: "'unsafe-inline'", kind: "attribute" }],
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
    // public/_headers doesn't let a page use a font that is written into its styles.
    build: { assetsInlineLimit: (file) => (file.endsWith(".woff2") ? false : undefined) },
  },
})
