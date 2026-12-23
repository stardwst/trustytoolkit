import { describe, expect, it } from "@trustytoolkit/utils/test"

import { pageName, zipName } from "./names.ts"

describe("the names of the images", () => {
  it("say which page of which file each one is", () => {
    expect(pageName("Contract v1.2.PDF", 3, 9)).toBe("Contract v1.2-3.jpg")
  })

  it("have numbers of the same length, so that a folder keeps the pages in order", () => {
    expect(pageName("a.pdf", 2, 10)).toBe("a-02.jpg")
    expect(pageName("a.pdf", 10, 120)).toBe("a-010.jpg")
  })

  it("have no number when there is a single page", () => {
    expect(pageName("a.pdf", 1, 1)).toBe("a.jpg")
  })

  it("fall back to a word for a file that is all extension", () => {
    expect(zipName(".pdf")).toBe("document.zip")
  })
})
