import react from "@astrojs/react"
import sitemap from "@astrojs/sitemap"
import tailwindcss from "@tailwindcss/vite"
import { defaultLocale, locales } from "@trustytoolkit/utils/i18n"
import { defineConfig } from "astro/config"

import { checkNotices } from "./src/notices/integration.ts"
import { site } from "./src/site.ts"

export default defineConfig({
  site: site.url,
  // Workers serves merge-pdf.html at /merge-pdf, which is how every link is written.
  trailingSlash: "never",
  build: { format: "file" },
  i18n: { defaultLocale, locales: [...locales] },
  integrations: [react(), sitemap(), checkNotices()],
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
    // A WebAssembly module may wait for its code to load at its top level, which a worker can only
    // do as an ES module. Vite's default, "iife", fails to build it.
    worker: { format: "es" },
  },
})
