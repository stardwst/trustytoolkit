import { render, screen } from "@testing-library/react"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { Card } from "./card.tsx"

describe("Card", () => {
  context("when it is given an element", () => {
    it("becomes that element", () => {
      render(
        <Card asChild>
          <article>Merge PDF</article>
        </Card>,
      )
      expect(screen.getByRole("article").classList.contains("bg-surface")).toBe(true)
    })
  })
})
