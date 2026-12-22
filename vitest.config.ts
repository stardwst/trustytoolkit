import { defineConfig } from "vitest/config"

// The repository's own scripts. Each package runs its own tests through Turborepo.
export default defineConfig({
  test: { include: ["devscripts/**/*.spec.mts"] },
})
