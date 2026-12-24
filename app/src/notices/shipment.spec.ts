import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { emptyShipment, note, noteCopied, problemsOf } from "./shipment.ts"

const root = "/work/site/"

const noted = (...ids: string[]) => {
  const shipment = emptyShipment()
  for (const id of ids) note(shipment, id, root)
  return {
    packages: [...shipment.packages],
    files: [...shipment.files],
    unknown: [...shipment.unknown],
  }
}

describe("note", () => {
  it("finds the package that a module is from", () => {
    const pnpm = `${root}node_modules/.pnpm/@lee+pages@1.0.0/node_modules/@lee/pages/a.js?url`
    expect(noted(pnpm, `${root}node_modules/clsx/index.js`)).toEqual({
      packages: ["@lee/pages", "clsx"],
      files: [],
      unknown: [],
    })
  })

  it("keeps the names of files that hide what is in them", () => {
    expect(noted("../node_modules/pages/dist/pages.wasm", `${root}utils/fonts/a.ttf`)).toEqual({
      packages: ["pages"],
      files: ["pages/dist/pages.wasm", "utils/fonts/a.ttf"],
      unknown: [],
    })
  })

  it("keeps the names of text files that code loads", () => {
    const list = `${root}tools/dice/words/list.txt?url&no-inline`
    expect(noted(list).files).toEqual(["tools/dice/words/list.txt"])
  })

  it("finds the package that a font was made from", () => {
    expect(noted(`${root}design-system/fonts/google-sans-latin.woff2`)).toEqual({
      packages: ["@fontsource-variable/google-sans"],
      files: ["@fontsource-variable/google-sans/files/google-sans-latin.woff2"],
      unknown: [],
    })
  })

  it("knows what the bundler adds, and leaves out what is ours", () => {
    const ids = ["\0vite/preload-helper.js", "\0rolldown/runtime.js", `${root}app/src/site.ts`]
    expect(noted(...ids)).toEqual({ packages: ["vite", "rolldown"], files: [], unknown: [] })
  })

  it("understands paths on Windows", () => {
    const shipment = emptyShipment()
    const windows = "C:\\work\\site\\"
    note(shipment, "C:/work/site/app/src/site.ts", windows)
    note(shipment, "C:\\work\\site\\utils\\fonts\\a.ttf", windows)
    note(shipment, "C:\\work\\site\\node_modules\\pages\\pages.wasm", windows)
    expect(shipment).toEqual({
      packages: new Set(["pages"]),
      files: new Set(["utils/fonts/a.ttf", "pages/pages.wasm"]),
      unknown: new Set(),
    })
  })

  it("keeps what it can't place", () => {
    expect(noted("\0somebody/helper.js").unknown).toEqual(["\0somebody/helper.js"])
  })
})

describe("noteCopied", () => {
  it("keeps what somebody else could have made", () => {
    const shipment = emptyShipment()
    for (const name of ["a.wasm", "lib/b.min.js", "c.woff2", "d.css", "favicon.svg", "robots.txt"])
      noteCopied(shipment, `app/public/${name}`)
    expect([...shipment.files]).toEqual([
      "app/public/a.wasm",
      "app/public/lib/b.min.js",
      "app/public/c.woff2",
      "app/public/d.css",
    ])
  })
})

describe("problemsOf", () => {
  const work = { name: "Pages", license: "MIT", source: "https://example.com" }
  const known = {
    packages: ["clsx", "pages"],
    contents: { pages: { reviewed: "1.0.0", works: [{ ...work, files: ["dist/*.wasm"] }] } },
    vendored: { "utils/fonts/one": { ...work, files: ["*.ttf"] } },
  }
  const shipment = (packages: string[], files: string[], unknown: string[] = []) => ({
    packages: new Set(packages),
    files: new Set(files),
    unknown: new Set(unknown),
  })
  const all = ["pages/dist/pages.wasm", "utils/fonts/one/a.ttf"]

  context("when the notices match", () => {
    it("finds none", () => {
      expect(problemsOf(shipment(["clsx", "pages"], all), known)).toEqual([])
    })
  })

  context("when something has no notice", () => {
    it("names the package", () => {
      expect(problemsOf(shipment(["clsx", "pages", "new"], all), known)).toEqual([
        "new reaches the browser without a notice. Add it to packages.ts.",
      ])
    })

    it("names the file", () => {
      const files = [...all, "pages/fonts/old.ttf", "utils/fonts/two/b.ttf"]
      expect(problemsOf(shipment(["clsx", "pages"], files), known)).toEqual([
        "pages/fonts/old.ttf reaches the browser, and contents.ts doesn't say what is in it.",
        "utils/fonts/two/b.ttf reaches the browser, and contents.ts doesn't say what is in it.",
      ])
    })

    it("names a module of unknown origin", () => {
      expect(problemsOf(shipment(["clsx", "pages"], all, ["\0odd"]), known)).toHaveLength(1)
    })
  })

  context("when a notice is about something that is gone", () => {
    it("says so", () => {
      expect(problemsOf(shipment(["pages"], ["pages/dist/pages.wasm"]), known)).toEqual([
        "clsx has a notice, but doesn't reach the browser. Take it out.",
        "contents.ts describes utils/fonts/one/*.ttf, which doesn't reach the browser.",
      ])
    })
  })
})
