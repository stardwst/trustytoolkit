import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { kindsOf, knownIn, offered, wrongEnding } from "./neighbors.ts"

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

describe("telling what a file is", () => {
  it("knows each kind of picture by its content", () => {
    expect(knownIn(bytes("\xff\xd8\xff\xe0"))).toBe("jpeg")
    expect(knownIn(bytes("\x89PNG\r\n\x1a\n"))).toBe("png")
    expect(knownIn(bytes("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp")
    expect(knownIn(bytes("GIF89a\x01\0"))).toBe("gif")
    expect(knownIn(bytes("%PDF-1.7\n%\xe2\xe3"))).toBe("pdf")
  })

  it("tells HEIC and AVIF apart, which are the same kind of file", () => {
    const family = (...brands: string[]) =>
      knownIn(bytes(`\0\0\0${String.fromCharCode(12 + brands.length * 4)}ftyp${brands.join("")}`))
    expect(family("heic", "\0\0\0\0", "mif1")).toBe("heic")
    expect(family("avif", "\0\0\0\0", "mif1", "miaf")).toBe("avif")
    expect(family("mif1", "\0\0\0\0", "mif1", "avif")).toBe("avif")
    expect(family("mif1", "\0\0\0\0", "mif1", "heic")).toBe("heic")
    expect(family("mif1", "\0\0\0\0")).toBe("heic")
    // A video.
    expect(family("mp42", "\0\0\0\0", "isom")).toBeUndefined()
  })

  it("knows a drawing and other text", () => {
    expect(knownIn(bytes('<?xml version="1.0"?>\n<!-- logo -->\n<svg width="9">'))).toBe("svg")
    expect(knownIn(bytes("<!doctype html><html><body><svg></svg>"))).toBe("text")
    expect(knownIn(new TextEncoder().encode("Zażółć gęślą jaźń ".repeat(100)))).toBe("text")
  })

  it("says nothing about what it doesn't know", () => {
    expect(knownIn(bytes("RIFF\0\0\0\0WAVE"))).toBeUndefined()
    expect(knownIn(bytes("\xfe\xed\xfa\xce"))).toBeUndefined()
    expect(knownIn(bytes(""))).toBeUndefined()
  })

  it("needs only the start of a file", async () => {
    const long = new Blob([bytes("\x89PNG\r\n\x1a\n"), new Uint8Array(100_000)])
    // A letter that the look cuts in two is still text.
    const text = new Blob(["a", "ż".repeat(5000)])
    expect(await kindsOf([long, text])).toEqual(["png", "text"])
  })

  context("when one of several files can't be read", () => {
    it("says so for that one, and keeps the order", async () => {
      const gone = new Blob(["gone"])
      gone.slice = () => {
        throw new Error("It was moved.")
      }
      const gif = new Blob([bytes("GIF89a")])
      expect(await kindsOf([gone, gif, new Blob()])).toEqual(["unread", "gif", undefined])
    })
  })
})

describe("the ending of a name", () => {
  it("is wrong if it belongs to something else, and right otherwise", () => {
    expect(wrongEnding("photo.JPG", "png")).toEqual({ right: "png", wrong: "JPG" })
    expect(wrongEnding("photo.of.png.jpeg", "jpeg")).toBeUndefined()
    expect(wrongEnding("IMG_0001.HEIF", "heic")).toBeUndefined()
  })

  context("when there is none, or it says nothing", () => {
    it("isn't called wrong", () => {
      expect(wrongEnding("photo", "png")).toBeUndefined()
      expect(wrongEnding(".png", "jpeg")).toBeUndefined()
      expect(wrongEnding("Meeting. With all of us", "png")).toBeUndefined()
      expect(wrongEnding("data.csv", "text")).toBeUndefined()
    })
  })
})

describe("what the picker shows", () => {
  it("has other endings too, but HEIC only where it is asked for", () => {
    expect(offered(["png"])).toContain(".jpg")
    expect(offered(["png"])).not.toContain("hei")
    expect(offered(["heic"])).toContain(".heic")
  })
})
