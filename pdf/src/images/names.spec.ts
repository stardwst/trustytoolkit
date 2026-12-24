import { describe, expect, it } from "@trustytoolkit/utils/test"

import { pageName, zipName } from "./names.ts"

describe("the names of the images", () => {
  it("say which page of which file each one is", () => {
    expect(pageName("Contract v1.2.PDF", { page: 3, count: 9, format: "jpg" })).toBe(
      "Contract v1.2-3.jpg",
    )
  })

  it("have numbers of the same length, so that a folder keeps the pages in order", () => {
    expect(pageName("a.pdf", { page: 2, count: 10, format: "jpg" })).toBe("a-02.jpg")
    expect(pageName("a.pdf", { page: 10, count: 120, format: "jpg" })).toBe("a-010.jpg")
  })

  it("have no number when there is a single page", () => {
    expect(pageName("a.pdf", { page: 1, count: 1, format: "jpg" })).toBe("a.jpg")
  })

  it("end as the images' format says", () => {
    expect(pageName("a.pdf", { page: 1, count: 1, format: "png" })).toBe("a.png")
  })

  it("fall back to a word for a file that is all extension", () => {
    expect(zipName(".pdf")).toBe("document.zip")
  })
})
