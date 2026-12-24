import { readFile } from "node:fs/promises"

import type { Page } from "@playwright/test"

import { add, draw, type Upload } from "./images.ts"
import { anyScreen, context, describe, expect, it, openTool } from "./test.ts"

const kinds = ["jpeg", "png", "webp", "heic", "avif", "gif", "svg", "pdf", "text"] as const
type Kind = (typeof kinds)[number]

const names: Record<Kind, string> = {
  jpeg: "a JPG",
  png: "a PNG",
  webp: "a WebP image",
  heic: "a HEIC photo",
  avif: "an AVIF image",
  gif: "a GIF",
  svg: "an SVG drawing",
  pdf: "a PDF",
  text: "text, not a picture",
}
const endings: Record<Kind, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  heic: "heic",
  avif: "avif",
  gif: "gif",
  svg: "svg",
  pdf: "pdf",
  text: "txt",
}

type Tool = {
  takes: Kind[]
  /** The tools that the page sends each of the others to. Those it leaves out have nowhere to go. */
  sends: Partial<Record<Kind, string[]>>
}

const pages = { pdf: ["pdf-to-jpg"] }
const already = { pdf: ["merge-pdf"] }
const smaller = { pdf: ["compress-pdf"] }

const tools: Record<string, Tool> = {
  "heic-to-jpg": {
    takes: ["heic"],
    sends: { png: ["png-to-jpg"], webp: ["webp-to-jpg"], ...pages },
  },
  "webp-to-jpg": {
    takes: ["webp"],
    sends: { png: ["png-to-jpg"], heic: ["heic-to-jpg"], ...pages },
  },
  "png-to-jpg": {
    takes: ["png"],
    sends: { webp: ["webp-to-jpg"], heic: ["heic-to-jpg"], ...pages },
  },
  "heic-to-png": {
    takes: ["heic"],
    sends: { jpeg: ["jpg-to-png"], webp: ["webp-to-png"], ...pages },
  },
  "webp-to-png": {
    takes: ["webp"],
    sends: { jpeg: ["jpg-to-png"], heic: ["heic-to-png"], ...pages },
  },
  "jpg-to-png": {
    takes: ["jpeg"],
    sends: { webp: ["webp-to-png"], heic: ["heic-to-png"], ...pages },
  },
  "jpg-to-pdf": { takes: ["jpeg", "png", "webp"], sends: { heic: ["heic-to-jpg"], ...already } },
  "png-to-pdf": {
    takes: ["png"],
    sends: { jpeg: ["jpg-to-pdf"], webp: ["jpg-to-pdf"], heic: ["heic-to-png"], ...already },
  },
  "webp-to-pdf": {
    takes: ["webp"],
    sends: {
      jpeg: ["jpg-to-pdf"],
      png: ["jpg-to-pdf"],
      heic: ["heic-to-jpg", "jpg-to-pdf"],
      ...already,
    },
  },
  "compress-image": {
    takes: ["jpeg", "png", "webp"],
    sends: { heic: ["heic-to-jpg"], ...smaller },
  },
  "compress-jpg": {
    takes: ["jpeg"],
    sends: { png: ["compress-png"], webp: ["compress-image"], heic: ["heic-to-jpg"], ...smaller },
  },
  "compress-png": {
    takes: ["png"],
    sends: { jpeg: ["compress-jpg"], webp: ["compress-image"], heic: ["heic-to-jpg"], ...smaller },
  },
  "resize-image": { takes: ["jpeg", "png", "webp"], sends: { heic: ["heic-to-jpg"], ...pages } },
}

const fixture = (name: string) => readFile(new URL(`../../image/fixtures/${name}`, import.meta.url))

const contents = async (page: Page): Promise<Record<Kind, Buffer>> => {
  const size = { width: 12, height: 8 }
  return {
    jpeg: (await draw(page, "a.jpg", size)).buffer,
    png: (await draw(page, "a.png", size)).buffer,
    webp: await fixture("transparent.webp"),
    heic: await fixture("heic/arrow.heic"),
    avif: Buffer.from("\0\0\0\x1cftypavif\0\0\0\0mif1avifmiaf", "latin1"),
    gif: Buffer.from("GIF89a\x01\0\x01\0", "latin1"),
    svg: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'),
    pdf: Buffer.from("%PDF-1.7\n"),
    text: Buffer.from("Bread, butter, two apples"),
  }
}

/** The endings that a file gets: its own, those of the pictures that the tools take, and none. */
const suffixes = (kind: Kind) => [
  ...new Set([`.${endings[kind]}`, ".jpg", ".png", ".webp", ".heic", ""]),
]

describe("Files whose names say something else", () => {
  it("are never sent to a tool that doesn't take them", anyScreen, () => {
    for (const { sends } of Object.values(tools)) {
      for (const [kind, [first = ""]] of Object.entries(sends)) {
        if (kind !== "pdf") expect(tools[first]?.takes).toContain(kind)
      }
    }
  })

  for (const [tool, { takes, sends }] of Object.entries(tools)) {
    context(`when any kind of file with any ending is added to ${tool}`, () => {
      it(
        "takes what it can by its content, and says what the others are",
        anyScreen,
        async ({ page }) => {
          await openTool(page, `/${tool}`)
          const bytes = await contents(page)
          const files = kinds.flatMap((kind) =>
            suffixes(kind).map((suffix) => ({
              kind,
              suffix: suffix.slice(1),
              upload: { name: `my-${kind}${suffix}`, mimeType: "", buffer: bytes[kind] } as Upload,
            })),
          )
          const others = files.filter(({ kind }) => !takes.includes(kind))
          await add(page, ...files.map(({ upload }) => upload))
          const refusals = page.locator("output > span.text-danger")
          await expect(refusals).toHaveCount(others.length)
          await expect(page.getByRole("button", { name: "Remove my-" })).toHaveCount(
            files.length - others.length,
          )
          const said = await refusals.evaluateAll((spans) =>
            spans.map((span) => ({
              text: span.textContent,
              links: Array.from(span.querySelectorAll("a"), (link) => link.getAttribute("href")),
            })),
          )
          for (const { kind, suffix, upload } of others) {
            const { text, links } =
              said.find((one) => one.text.startsWith(`${upload.name} is`)) ?? {}
            expect(text?.replace(" already ", " ")).toContain(`${upload.name} is ${names[kind]}`)
            expect(links).toEqual((sends[kind] ?? []).map((name) => `/${name}`))
            const right = endings[kind]
            const isWrong = suffix !== "" && suffix !== right && kind !== "text"
            const advice = `Its name should end in .${right}, not .${suffix}.`
            if (isWrong) expect(text).toContain(advice)
            else expect(text).not.toContain("Its name should")
          }
        },
      )
    })
  }
})
