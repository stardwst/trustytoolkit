import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "@trustytoolkit/utils/test"
import { afterEach, beforeEach } from "vitest"

import { contents, vendored } from "./contents.ts"
import { copyrightIn, gather, joined, packageNotice, webAddress, type Notice } from "./gather.ts"
import { buildOnly, packages, unreported } from "./packages.ts"

const root = fileURLToPath(new URL("../../../", import.meta.url))

const mit = `MIT License

Copyright (c) 2020 Ann Lee

Permission is hereby granted, free of charge, to any
person obtaining a copy of this software`

describe("webAddress", () => {
  it.each([
    "lee/pages",
    "github:lee/pages",
    "https://github.com/lee/pages",
    "git+https://github.com/lee/pages.git",
    "git+ssh://git@github.com/lee/pages.git",
    "git@github.com:lee/pages.git",
    "https://github.com/lee/pages/tree/main/packages/one",
  ])("understands %s", (url) => {
    expect(webAddress(url)).toBe("https://github.com/lee/pages")
    expect(webAddress({ url })).toBe("https://github.com/lee/pages")
  })

  it("doesn't guess", () => {
    expect(webAddress(undefined)).toBeUndefined()
    expect(webAddress("https://example.com/pages.git")).toBeUndefined()
  })
})

describe("copyrightIn", () => {
  it("finds each line once, without what is around it", () => {
    const text =
      " * Copyright (c) 2020 Ann Lee\n// Copyright 2021 Bo\n(C) 1995 Cy\nCopyright 2021 Bo"
    expect(copyrightIn(text)).toEqual([
      "Copyright (c) 2020 Ann Lee",
      "Copyright 2021 Bo",
      "(C) 1995 Cy",
    ])
  })

  it("finds names that are on the next line or in a sentence", () => {
    const text = [
      "Digitized data copyright (c) 2010 Ann Lee",
      "Copyright (c) 2016--2023",
      "    Bo and others",
      "Copyright © 1993,2004 Cy or",
      "Copyright © 2003-2011 Di",
      "The sorting (src/sort.c) is Copyright © 2011",
      "Ed and is licensed under an MIT-style license.",
      "Copyright Flo, Inc. and others. All rights reserved.",
    ]
    expect(copyrightIn(text.join("\n"))).toEqual([
      "Copyright (c) 2010 Ann Lee",
      "Copyright (c) 2016--2023 Bo and others",
      "Copyright © 1993,2004 Cy",
      "Copyright © 2003-2011 Di",
      "Copyright © 2011 Ed",
      "Copyright Flo, Inc. and others. All rights reserved.",
    ])
  })

  it("leaves out who wrote the license, blanks, and other sentences", () => {
    const text = [
      "Copyright (C) 2007 Free Software Foundation, Inc.",
      "Copyright [yyyy] [name of copyright owner]",
      "(c) You must retain all copyright notices",
      "copyright notice and this permission notice",
    ]
    expect(copyrightIn(text.join("\n"))).toEqual([])
  })
})

describe("joined", () => {
  const notice = (name: string, text: string): Notice => ({
    names: [name],
    license: "MIT",
    copyright: ["Copyright 2020 Ann Lee"],
    source: "https://github.com/lee/pages",
    text,
    fullTexts: [],
    parts: [],
  })

  it("puts together what differs in the name only", () => {
    const notices = [notice("one 1.0.0", "a"), notice("two 1.0.0", "b"), notice("three 1.0.0", "a")]
    expect(joined(notices).map(({ names }) => names)).toEqual([
      ["one 1.0.0", "three 1.0.0"],
      ["two 1.0.0"],
    ])
  })
})

describe("packageNotice", () => {
  let folder = ""
  const read = (file: string) => readFileSync(join(folder, file), "utf8")

  const install = (manifest: object, license?: string) => {
    writeFileSync(
      join(folder, "package.json"),
      JSON.stringify({ version: "1.2.3", license: "MIT", repository: "lee/pages", ...manifest }),
    )
    if (license !== undefined) writeFileSync(join(folder, "LICENSE"), license)
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "notices-"))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true })
  })

  it("takes everything from the package", () => {
    install({}, mit)
    expect(packageNotice("pages", folder, undefined, read)).toEqual({
      names: ["pages 1.2.3"],
      license: "MIT",
      copyright: ["Copyright (c) 2020 Ann Lee"],
      source: "https://github.com/lee/pages",
      text: mit,
      fullTexts: [],
      parts: [],
    })
  })

  it("fails without a license file", () => {
    install({})
    expect(() => packageNotice("pages", folder, undefined, read)).toThrow("has no license file")
  })

  it("fails when the file isn't the license that the label says", () => {
    install({ license: "ISC" }, mit)
    expect(() => packageNotice("pages", folder, undefined, read)).toThrow("doesn't say ISC")
  })

  it("fails for a license that nobody has looked at", () => {
    install({}, mit)
    const known = { reviewed: "1.2.3", license: "MIT AND GPL-2.0-only" }
    expect(() => packageNotice("pages", folder, known, read)).toThrow("is under GPL-2.0-only")
  })

  it("fails when nobody is named", () => {
    install({}, mit.replace(/Copyright.*/, ""))
    expect(() => packageNotice("pages", folder, undefined, read)).toThrow("whose work it is")
  })

  it("fails when the package has changed since its contents were reviewed", () => {
    install({}, mit)
    expect(() => packageNotice("pages", folder, { reviewed: "1.2.2" }, read)).toThrow(
      "pages is 1.2.3 now, and its contents were reviewed in 1.2.2",
    )
  })
})

describe("the notices", () => {
  const { notices, texts } = gather(root)

  it("have a license text and somebody's name for every work", () => {
    for (const notice of notices.flatMap((one) => [one, ...one.parts])) {
      expect(notice.copyright, notice.names[0]).not.toEqual([])
      expect(Boolean(notice.text) || notice.fullTexts.length > 0, notice.names[0]).toBe(true)
    }
    for (const { text } of texts) expect(text.length).toBeGreaterThan(1000)
  })

  it("name what is inside of WebAssembly files", () => {
    const partsOf = (name: string) =>
      notices.find(({ names }) => names[0]?.startsWith(name))?.parts.flatMap(({ names }) => names)
    expect(partsOf("mupdf")).toContain("FreeType 2.14.3")
    expect(partsOf("libheif-js")).toContain("libde265 1.0.15")
    expect(partsOf("libimagequant-wasm")).toContain("libimagequant 4.4.1")
  })

  it("name whose code is in single files of a library that has other terms", () => {
    const named = (name: string) =>
      notices
        .flatMap(({ parts }) => parts)
        .filter(({ names }) => names[0]?.startsWith(name))
        .map(({ copyright }) => copyright.join())
    expect(named("Gumbo")).toEqual([expect.stringContaining("Bjoern Hoehrmann")])
    expect(named("Smaller parts of MuPDF")).toEqual([expect.stringContaining("Michael Amprimo")])
    const openJpeg = expect.stringMatching(/Aous Naman.*Kakadu Software.*New South Wales/)
    expect(named("OpenJPEG")).toEqual([openJpeg, openJpeg])
  })

  it("use every text there is", () => {
    const used = Object.values({
      ...contents,
      vendored: { reviewed: "", works: Object.values(vendored) },
    })
      .flatMap(({ works = [] }) => works)
      .flatMap(({ text, shared }) => [text, shared])
    const files = readdirSync(new URL("texts", import.meta.url)).map((name) => name.slice(0, -4))
    const shown = new Set<string | undefined>([...used, ...texts.map(({ id }) => id)])
    expect(files.filter((file) => !shown.has(file))).toEqual([])
  })

  // A package with styles only isn't in the bundler's report. This is where it is noticed.
  it("know every package that the app and the tools depend on", () => {
    const workspaces = ["app", "design-system", "image", "pdf", "utils"].concat(
      readdirSync(join(root, "tools")).map((tool) => `tools/${tool}`),
    )
    const needed = workspaces.flatMap((folder) =>
      Object.keys(
        JSON.parse(readFileSync(join(root, folder, "package.json"), "utf8")).dependencies ?? {},
      ),
    )
    const known = new Set([...packages, ...unreported, ...buildOnly])
    const others = needed.filter((name) => !name.startsWith("@trustytoolkit/"))
    expect(others.filter((name) => !known.has(name))).toEqual([])
  })
})
