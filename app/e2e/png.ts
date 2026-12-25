import { crc32, deflateSync } from "node:zlib"

import type { Upload } from "./images.ts"

const four = (value: number): Buffer => {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}

const chunk = (name: string, data: Buffer): Buffer => {
  const content = Buffer.concat([Buffer.from(name), data])
  return Buffer.concat([four(data.length), content, four(crc32(content))])
}

type Picture = {
  width: number
  height: number
  /** Red, green, blue and opacity of each pixel. */
  at: (left: number, top: number) => readonly [number, number, number, number]
  /** A color profile, `sRGB` for the short way to say that, or only an exponent for the brightness. */
  colors?: Buffer | "sRGB" | number
}

/** A PNG with exactly these numbers in it, which no browser had a part in. */
export const pngOf = (name: string, { width, height, at, colors }: Picture): Upload => {
  const rows = Buffer.alloc(height * (1 + width * 4))
  for (let top = 0; top < height; top += 1)
    for (let left = 0; left < width; left += 1)
      rows.set(at(left, top), top * (1 + width * 4) + 1 + left * 4)
  const tagsOf = () => {
    if (colors === undefined) return []
    if (colors === "sRGB") return [chunk("sRGB", Buffer.of(0))]
    if (typeof colors === "number") return [chunk("gAMA", four(Math.round(colors * 100_000)))]
    return [chunk("iCCP", Buffer.concat([Buffer.from("a\0\0"), deflateSync(colors)]))]
  }
  const buffer = Buffer.concat([
    Buffer.from("\u0089PNG\r\n\u001a\n", "latin1"),
    chunk("IHDR", Buffer.concat([four(width), four(height), Buffer.of(8, 6, 0, 0, 0)])),
    ...tagsOf(),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ])
  return { name, mimeType: "image/png", buffer }
}

const fixed = (value: number): Buffer => {
  const bytes = Buffer.alloc(4)
  bytes.writeInt32BE(Math.round(value * 65536))
  return bytes
}

type Colors = Record<"red" | "green" | "blue", [number, number, number]>

const profileOf = ({ red, green, blue }: Colors): Buffer => {
  const place = (...values: number[]) =>
    Buffer.concat([Buffer.from("XYZ \0\0\0\0"), ...values.map(fixed)])
  const curve = Buffer.concat([
    Buffer.from("para\0\0\0\0\0\u0003\0\0"),
    ...[2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045].map(fixed),
  ])
  const name = Buffer.alloc(100)
  name.write("desc")
  name.writeUInt32BE(7, 8)
  name.write("Colors", 12)
  const parts: [string, Buffer][] = [
    ["desc", name],
    ["cprt", Buffer.from("text\0\0\0\0none\0\0\0\0")],
    ["wtpt", place(0.9642, 1, 0.8249)],
    ["rXYZ", place(...red)],
    ["gXYZ", place(...green)],
    ["bXYZ", place(...blue)],
    ["rTRC", curve],
    ["gTRC", curve],
    ["bTRC", curve],
  ]
  const start = 132 + parts.length * 12
  const length = parts.reduce((sum, [, data]) => sum + data.length, start)
  const head = Buffer.alloc(128)
  head.writeUInt32BE(length)
  head.writeUInt32BE(0x02100000, 8)
  head.write("mntrRGB XYZ ", 12)
  head.write("acsp", 36)
  Buffer.concat([fixed(0.9642), fixed(1), fixed(0.8249)]).copy(head, 68)
  let next = start
  const list = parts.map(([tag, data]) => {
    const entry = Buffer.concat([Buffer.from(tag), four(next), four(data.length)])
    next += data.length
    return entry
  })
  return Buffer.concat([head, four(parts.length), ...list, ...parts.map(([, data]) => data)])
}

/** The profile of a screen, or of a picture, with the wider colors of newer phones: Display P3. */
export const displayP3 = (): Buffer =>
  profileOf({
    red: [0.5151, 0.2412, -0.0011],
    green: [0.292, 0.6922, 0.0419],
    blue: [0.1571, 0.0666, 0.7841],
  })

/** The one that says what goes without saying, as many programs put it into a picture. */
export const srgbProfile = (): Buffer =>
  profileOf({
    red: [0.4361, 0.2225, 0.0139],
    green: [0.3851, 0.7169, 0.0971],
    blue: [0.1431, 0.0606, 0.7141],
  })

/** A profile that also has tables, as one for a scanner does. No page here can work with those. */
export const withTables = (): Buffer => {
  const profile = displayP3()
  profile.write("A2B0", profile.indexOf("cprt"))
  return profile
}
