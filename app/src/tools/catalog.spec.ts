import { context, describe, expect, it } from "@trustytoolkit/utils/test"
import type { Tool } from "@trustytoolkit/utils/tool"

import { cardsOf, createCatalog, pagesOf } from "./catalog.ts"

const tool = (slug: string): Tool => ({
  slug,
  messages: { en: { title: `The ${slug}`, description: `About ${slug}` } },
})

/** `import.meta.glob`'s two results for tools in these folders. */
const found = (...folders: string[]) =>
  [
    Object.fromEntries(folders.map((name) => [`../../../tools/${name}/src/tool.ts`, tool(name)])),
    Object.fromEntries(folders.map((name) => [`../../../tools/${name}/src/Tool.astro`, name])),
  ] as const

describe("createCatalog", () => {
  context("when there are no tools", () => {
    it("is empty", () => {
      expect(createCatalog({}, {})).toEqual([])
    })
  })

  context("when there are several tools", () => {
    it("joins each with its view, in order of address", () => {
      const catalog = createCatalog(...found("split-pdf", "merge-pdf"))
      expect(catalog.map(({ tool: { slug }, View }) => [slug, View])).toEqual([
        ["merge-pdf", "merge-pdf"],
        ["split-pdf", "split-pdf"],
      ])
    })
  })

  context("when a tool's address isn't its folder", () => {
    it("fails", () => {
      const [, views] = found("merge")
      const tools = { "../../../tools/merge/src/tool.ts": tool("merge-pdf") }
      expect(() => createCatalog(tools, views)).toThrow('tools/merge calls itself "merge-pdf"')
    })
  })

  context("when an address is malformed or the shell's own", () => {
    it.each(["api", "en", "404", "licenses", "Merge", "merge_pdf"])("refuses %s", (slug) => {
      expect(() => createCatalog(...found(slug))).toThrow("can't be a tool's address")
    })
  })

  context("when a tool has no view", () => {
    it("fails", () => {
      const [tools] = found("merge-pdf")
      expect(() => createCatalog(tools, {})).toThrow("has no src/Tool.astro")
    })
  })

  context("when a view has no tool", () => {
    it("fails", () => {
      const [, views] = found("merge-pdf")
      expect(() => createCatalog({}, views)).toThrow("tools/merge-pdf has no src/tool.ts")
    })
  })
})

describe("pagesOf", () => {
  context("when only one tool has an illustration", () => {
    it("gives it to that tool and still builds the other page", () => {
      const catalog = createCatalog(...found("split-pdf", "merge-pdf"), {
        "../../../tools/merge-pdf/src/Illustration.astro": "stack of documents",
      })
      expect(pagesOf(catalog).map(({ props }) => [props.View, props.Illustration])).toEqual([
        ["merge-pdf", "stack of documents"],
        ["split-pdf", undefined],
      ])
    })
  })

  context("when a tool is in the default language", () => {
    it("gives its page no language prefix", () => {
      const pages = pagesOf(createCatalog(...found("merge-pdf")))
      expect(pages.map(({ params }) => params)).toEqual([{ locale: undefined, tool: "merge-pdf" }])
    })
  })
})

describe("cardsOf", () => {
  it("links to each tool", () => {
    expect(cardsOf(createCatalog(...found("merge-pdf")), "en")).toEqual([
      { title: "The merge-pdf", description: "About merge-pdf", href: "/merge-pdf" },
    ])
  })
})
