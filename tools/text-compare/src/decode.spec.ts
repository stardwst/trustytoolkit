import { describe, expect, it } from "@trustytoolkit/utils/test"

import { decode } from "./decode.ts"

const bytes = (text: string, encoding: BufferEncoding = "utf8") =>
  new Uint8Array(Buffer.from(text, encoding))

describe("decode", () => {
  it.each([
    ["UTF-8", bytes("é\r\n"), "é\r\n", "utf-8"],
    ["UTF-8 with a mark, which stays", bytes("\uFEFFa"), "\uFEFFa", "utf-8"],
    ["UTF-16 with a mark", bytes("\uFEFFé", "utf16le"), "\uFEFFé", "utf-16le"],
    ["UTF-16 the other way around", Uint8Array.from([0xfe, 0xff, 0, 0xe9]), "\uFEFFé", "utf-16be"],
    ["text with zero characters", bytes("a\0\0b\0c"), "a\0\0b\0c", "utf-8"],
    ["nothing", bytes(""), "", "utf-8"],
  ])("reads %s", (_, given, text, encoding) => {
    expect(decode(given)).toEqual({ text, encoding })
  })

  it.each([
    ["UTF-16 without a mark", bytes("name", "utf16le"), "wide"],
    ["other encodings", bytes("caf\u00E9", "latin1"), "other"],
    ["a picture", Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d]), "other"],
  ])("turns down %s", (_, given, problem) => {
    expect(decode(given)).toEqual({ problem })
  })
})
