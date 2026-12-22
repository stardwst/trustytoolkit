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
  vite: { plugins: [tailwindcss()] },
})
