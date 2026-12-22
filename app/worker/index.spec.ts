import { describe, expect, it } from "vitest"

import worker from "./index.ts"

const get = (path: string) => worker.fetch(new Request(`https://trustytoolkit.com${path}`))

describe("the API", () => {
  it("reports that it is up", async () => {
    const response = get("/api/health")
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok" })
  })

  it("answers an unknown path with a 404", () => {
    expect(get("/api/nothing").status).toBe(404)
  })
})
