import { render, screen } from "@testing-library/react"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { LinkedText } from "./linked-text.tsx"

const props = { href: "/jpg-to-pdf", newTab: "opens in a new tab" }
const message = "{file} is a JPG. <link>JPG to PDF</link> takes it."

describe("LinkedText", () => {
  it("puts the link where the sentence has it", () => {
    const { container } = render(
      <LinkedText {...props} message={message} values={{ file: "cat.jpg" }} />,
    )
    const link = screen.getByRole("link", { name: "JPG to PDF (opens in a new tab)" })
    expect(link.getAttribute("href")).toBe("/jpg-to-pdf")
    expect(link.getAttribute("target")).toBe("_blank")
    expect(container.textContent).toMatch(/^cat\.jpg is a JPG\. JPG to PDF .* takes it\.$/)
  })

  context("when a file's name looks like a link", () => {
    it("shows the name as it is", () => {
      const file = "<link>free money</link>.jpg"
      const { container } = render(<LinkedText {...props} message={message} values={{ file }} />)
      expect(screen.getAllByRole("link")).toHaveLength(1)
      expect(container.textContent?.startsWith(`${file} is a JPG.`)).toBe(true)
    })
  })

  context("when a sentence has no link", () => {
    it("is only text", () => {
      const { container } = render(
        <LinkedText {...props} message="{file} is damaged." values={{ file: "cat.jpg" }} />,
      )
      expect(container.innerHTML).toBe("cat.jpg is damaged.")
    })
  })
})
