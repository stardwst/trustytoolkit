import type { Tool } from "@trustytoolkit/utils/tool"
import type { AstroComponentFactory } from "astro/runtime/server/index.js"

import { createCatalog } from "./catalog.ts"

/** Every tool in `tools/`. A new folder there needs no change here. */
export const catalog = createCatalog(
  import.meta.glob<Tool>("../../../tools/*/src/tool.ts", { eager: true, import: "default" }),
  import.meta.glob<AstroComponentFactory>("../../../tools/*/src/Tool.astro", {
    eager: true,
    import: "default",
  }),
  import.meta.glob<AstroComponentFactory>("../../../tools/*/src/Illustration.astro", {
    eager: true,
    import: "default",
  }),
)
