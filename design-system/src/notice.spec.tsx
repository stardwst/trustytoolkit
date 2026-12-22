import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "@trustytoolkit/utils/test"

import { Notice } from "./notice.tsx"

describe("Notice", () => {
  it("is read out as its text alone when it is in an output", () => {
    render(
      <output>
        <Notice tone="danger">a.pdf can't be used</Notice>
      </output>,
    )
    expect(screen.getByRole("status").textContent).toBe("a.pdf can't be used")
    expect(screen.queryByRole("img")).toBeNull()
  })
})
