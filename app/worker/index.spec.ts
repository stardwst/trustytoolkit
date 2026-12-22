import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import worker from "./index.ts"

const get = (path: string) => worker.fetch(new Request(`https://trustytoolkit.com${path}`))

describe("the Worker", () => {
  context("when asked for its health", () => {
    it("reports that it is up", async () => {
      const response = get("/api/health")
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ status: "ok" })
    })
  })

  context("when the path is unknown", () => {
    it("answers with a 404", () => {
      expect(get("/api/nothing").status).toBe(404)
    })
  })
})
