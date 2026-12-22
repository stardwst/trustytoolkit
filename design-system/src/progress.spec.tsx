import { render, screen } from "@testing-library/react"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { Progress } from "./progress.tsx"

const value = () =>
  screen.getByRole("progressbar", { name: "Compressing" }).getAttribute("aria-valuenow")

describe("Progress", () => {
  context("when the job's progress is known", () => {
    it("announces it", () => {
      render(<Progress label="Compressing" value={42} />)
      expect(value()).toBe("42")
    })
  })

  context("when the job's progress can't be told", () => {
    it("announces no value", () => {
      render(<Progress label="Compressing" value={null} />)
      expect(value()).toBeNull()
    })
  })
})
