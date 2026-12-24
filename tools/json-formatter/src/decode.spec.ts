import { describe, expect, it } from "@trustytoolkit/utils/test"

import { decode } from "./decode.ts"

describe("decode", () => {
  it.each([
    ["UTF-8", [0x22, 0xc3, 0xa9, 0x22]],
    ["UTF-8 with a mark", [0xef, 0xbb, 0xbf, 0x22, 0xc3, 0xa9, 0x22]],
    ["UTF-16, little end first", [0xff, 0xfe, 0x22, 0, 0xe9, 0, 0x22, 0]],
    ["UTF-16, big end first", [0xfe, 0xff, 0, 0x22, 0, 0xe9, 0, 0x22]],
  ])("reads %s", (_, bytes) => {
    const file = decode(Uint8Array.from(bytes))
    expect("text" in file && file.text.replace("\uFEFF", "")).toBe('"é"')
  })

  it("fails instead of changing a text in another encoding", () => {
    expect(decode(Uint8Array.from([0x22, 0xe9, 0x22]))).toEqual({ problem: "other" })
  })

  it.each([
    ["UTF-16, little end first", [0x5b, 0, 0x5d, 0]],
    ["UTF-16, big end first", [0, 0x5b, 0, 0x5d]],
    ["UTF-32 with a mark", [0xff, 0xfe, 0, 0, 0x5b, 0, 0, 0]],
    ["UTF-32, big end first", [0, 0, 0, 0x5b]],
  ])("knows %s without a mark for it", (_, bytes) => {
    expect(decode(Uint8Array.from(bytes))).toEqual({ problem: "wide" })
  })
})
