import type { Tool } from "@trustytoolkit/utils/tool"
import { describe, expect, it } from "vitest"

import { cardsOf, createCatalog, pagesOf } from "./catalog.ts"

const tool = (slug: string): Tool => ({
  slug,
  messages: { en: { title: `The ${slug}`, description: `About ${slug}` } },
})
const definition = (folder: string) => `../../../tools/${folder}/src/tool.ts`
const view = (folder: string) => `../../../tools/${folder}/src/Tool.astro`

describe("createCatalog", () => {
  it("joins each tool with its view, in order of address", () => {
    const catalog = createCatalog(
      {
        [definition("split-pdf")]: tool("split-pdf"),
        [definition("merge-pdf")]: tool("merge-pdf"),
      },
      { [view("split-pdf")]: "split", [view("merge-pdf")]: "merge" },
    )
    expect(catalog.map(({ tool: { slug }, View }) => [slug, View])).toEqual([
      ["merge-pdf", "merge"],
      ["split-pdf", "split"],
    ])
  })

  it("is empty without tools", () => {
    expect(createCatalog({}, {})).toEqual([])
  })

  it("refuses a tool whose address isn't its folder", () => {
    expect(() =>
      createCatalog({ [definition("merge")]: tool("merge-pdf") }, { [view("merge")]: "" }),
    ).toThrow('tools/merge calls itself "merge-pdf"')
  })

  it.each(["api", "en", "404", "Merge", "merge_pdf"])("refuses the address %s", (slug) => {
    expect(() => createCatalog({ [definition(slug)]: tool(slug) }, { [view(slug)]: "" })).toThrow(
      "can't be a tool's address",
    )
  })

  it("refuses a tool without a view", () => {
    expect(() => createCatalog({ [definition("merge-pdf")]: tool("merge-pdf") }, {})).toThrow(
      "has no src/Tool.astro",
    )
  })
})

describe("a catalog's pages and cards", () => {
  const catalog = createCatalog(
    { [definition("merge-pdf")]: tool("merge-pdf") },
    { [view("merge-pdf")]: "view" },
  )

  it("gives the default language's page no prefix", () => {
    expect(pagesOf(catalog).map(({ params }) => params)).toEqual([
      { locale: undefined, tool: "merge-pdf" },
    ])
  })

  it("links to each tool", () => {
    expect(cardsOf(catalog, "en")).toEqual([
      { title: "The merge-pdf", description: "About merge-pdf", href: "/merge-pdf" },
    ])
  })
})
