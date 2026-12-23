/**
 * The npm packages that reach the browser, in part or as a whole. The build compares this list with
 * what it put in the site, and fails if a package is missing here or no longer ships.
 */
export const packages = [
  "@ark-ui/react",
  "@astrojs/react-renderer",
  "@cantoo/pdf-lib",
  "@floating-ui/core",
  "@floating-ui/dom",
  "@floating-ui/utils",
  "@fontsource-variable/google-sans",
  "@fontsource/caveat",
  "@jsquash/jpeg",
  "@jsquash/oxipng",
  "@jsquash/webp",
  "@zag-js/anatomy",
  "@zag-js/auto-resize",
  "@zag-js/checkbox",
  "@zag-js/collection",
  "@zag-js/core",
  "@zag-js/dismissable",
  "@zag-js/dom-query",
  "@zag-js/file-upload",
  "@zag-js/file-utils",
  "@zag-js/focus-visible",
  "@zag-js/i18n-utils",
  "@zag-js/interact-outside",
  "@zag-js/popper",
  "@zag-js/presence",
  "@zag-js/progress",
  "@zag-js/radio-group",
  "@zag-js/react",
  "@zag-js/select",
  "@zag-js/types",
  "@zag-js/utils",
  "client-zip",
  "clsx",
  "culori",
  "fflate",
  "html-entities",
  "libheif-js",
  "libimagequant-wasm",
  "mupdf",
  "node-html-better-parser",
  "opentype.js",
  "pdfjs-dist",
  "perfect-freehand",
  "react",
  "react-dom",
  "rolldown",
  "scheduler",
  "tailwind-merge",
  "tslib",
  "vite",
]

/** These reach it too, but in a way the bundler doesn't report: a script and styles in the pages. */
export const unreported = ["astro", "tailwindcss"]

/** What the app and the tools depend on without any of it reaching the browser. */
export const buildOnly = ["@astrojs/react", "@astrojs/sitemap", "@tailwindcss/vite"]
