import { defineConfig } from "vitest/config"

// The repository's own scripts. Each package runs its own tests through Turborepo.
export default defineConfig({
  test: {
    include: ["devscripts/**/*.spec.mts"],
    // Making the fonts of four scripts takes two seconds, and several times that on a busy machine.
    testTimeout: 30_000,
  },
})
