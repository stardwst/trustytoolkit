import { readFileSync } from "node:fs"

import { context, describe, expect, it } from "../../test.mts"
import { requiredSections, verifyDescription, verifyPullRequest, verifyTitle } from "./verify.mts"

describe("pull request verification", () => {
  context("when the title follows Conventional Commits", () => {
    it.each([
      "feat: add release planning",
      "fix(api): validate responses",
      "feat!: replace storage",
      "build(deps): update Electron",
    ])("accepts %s", (title) => {
      expect(verifyTitle(title)).toEqual([])
    })

    it.each(["feature: add release planning", "feat add release planning", "feat:"])(
      "rejects %s",
      (title) => {
        expect(verifyTitle(title)).toHaveLength(1)
      },
    )
  })

  context("when required description sections are missing", () => {
    it("reports each exact heading", () => {
      expect(verifyDescription("## What\nDone", ["What", "Why", "Impact"])).toEqual([
        "Add a ## Why heading.",
        "Add a ## Impact heading.",
      ])
    })

    it("exempts only Dependabot's generated description", () => {
      expect(requiredSections("dependabot[bot]")).toEqual([])
      expect(requiredSections("contributor")).toEqual(["What", "Why", "Impact"])
      expect(verifyPullRequest("build(deps): update Electron", "", [])).toEqual({
        descriptionErrors: [],
        titleErrors: [],
      })
    })
  })

  context("when a section is there but empty", () => {
    it("asks for its text", () => {
      const template = readFileSync(".github/pull_request_template.md", "utf8")
      expect(verifyDescription(template, ["What", "Why", "Impact"])).toEqual([
        "Write something under ## What.",
        "Write something under ## Why.",
        "Write something under ## Impact.",
      ])
    })
  })

  context("when every section is written", () => {
    it("accepts it, with either kind of line ending", () => {
      const body = "## What\nA\n\n## Why\nB\n\n### Detail\n\n## Impact\nC\n"
      const sections = ["What", "Why", "Impact"]
      expect(verifyDescription(body, sections)).toEqual([])
      expect(verifyDescription(body.replaceAll("\n", "\r\n"), sections)).toEqual([])
    })
  })

  it("reports title and description results together", () => {
    expect(verifyPullRequest("invalid", "")).toEqual({
      descriptionErrors: [
        "Add a ## What heading.",
        "Add a ## Why heading.",
        "Add a ## Impact heading.",
      ],
      titleErrors: ["Use type(optional-scope): concise imperative summary."],
    })
  })
})
