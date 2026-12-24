import { four, join, latin, two } from "@trustytoolkit/image/clean/bytes"
import * as make from "@trustytoolkit/image/clean/fixtures"
import { context, describe, expect, it } from "@trustytoolkit/utils/test"

import { inspect } from "./photo.ts"

const { secret, segment, exifWith } = make

const fraction = (...values: [number, number][]): Uint8Array =>
  join(...values.flatMap(([whole, part]) => [four(whole), four(part)]))

const found = async (photo: Uint8Array) =>
  (await inspect(photo)).found.map(({ type, values }) => [type, ...values].join(" "))

const ofExif = (...exif: Parameters<typeof exifWith>) =>
  found(make.withSegments(segment(0xe1, "Exif\0\0", exifWith(...exif))))

const words = (tag: number, value: string): make.Tag => [
  tag,
  2,
  value.length + 1,
  latin(`${value}\0`),
]
const north = words(1, "N")
const west = words(3, "W")
const latitude = (...values: [number, number][]): make.Tag => [
  2,
  5,
  values.length,
  fraction(...values),
]
const longitude = (...values: [number, number][]): make.Tag => [
  4,
  5,
  values.length,
  fraction(...values),
]

const ofPlace = (...tags: make.Tag[]) => ofExif([], 0x8825, tags)

describe("the place in a photo", () => {
  it("is shown if only the seconds are missing, as some cameras write 0/0 for them", async () => {
    const place = [
      north,
      latitude([33, 1], [51, 1], [0, 0]),
      west,
      longitude([70, 1], [40, 1], [0, 0]),
    ]
    expect(await ofPlace(...place)).toEqual(["location 33.8500, -70.6667"])
  })

  it.each<[string, make.Tag[]]>([
    ["only its latitude is there", [latitude([33, 1], [51, 1], [0, 1])]],
    ["only its height is there", [[6, 5, 1, fraction([120, 1])]]],
    ["only what the camera pointed at is there", [[0x14, 5, 1, fraction([33, 1])]]],
    [
      "it isn't on any map",
      [latitude([133, 1], [51, 1], [0, 1]), longitude([270, 1], [40, 1], [0, 1])],
    ],
  ])("is said to be there if %s", async (_, tags) => {
    expect(await ofPlace(...tags)).toEqual(["location"])
  })

  it("isn't made up if the camera had no signal", async () => {
    const none = [north, latitude([0, 0], [0, 0], [0, 0]), west, longitude([0, 0], [0, 0], [0, 0])]
    expect(await ofPlace(...none)).toEqual(["other"])
  })
})

describe("details that few programs show", () => {
  it("are named", async () => {
    const host = words(0x013c, "Ann's iPhone")
    const own = [words(0xa420, secret), words(0x9011, "+02:00")]
    expect(await ofExif([host], 0x8769, own)).toEqual(["zone +02:00", "host Ann's iPhone", "id"])
  })

  it("are said to be there if they have no name", async () => {
    expect(await ofExif([words(0x010f, "Trusted"), words(0xc7a1, secret)])).toEqual([
      "camera Trusted",
      "other",
    ])
  })
})

describe("details of the small picture inside of a photo", () => {
  it("are listed with the photo's own", async () => {
    const inner = join(
      make.plainJpeg.subarray(0, 2),
      segment(
        0xe1,
        "Exif\0\0",
        exifWith([words(0x013b, "Ann Lee"), words(0x0132, "2024:05:03 14:05:09")], 0x8769, [
          words(0xa431, secret),
        ]),
      ),
      make.plainJpeg.subarray(2),
    )
    const inside = make.withSegments(segment(0xe1, "Exif\0\0", make.exif({ thumbnail: inner })))
    expect(await found(inside)).toContain("person Ann Lee")
    const expected = ["date 2024-05-03T14:05:00Z", "serial", "person Ann Lee", "picture"]
    expect(await found(join(make.plainJpeg, inner))).toEqual(expected)
  })
})

describe("details in XMP", () => {
  const ofXmp = (xmp: string | Uint8Array) =>
    found(make.withSegments(segment(0xe1, "http://ns.adobe.com/xap/1.0/\0", xmp)))
  const property = (name: string, value = secret) => make.xmp(`<${name}>${value}</${name}>`)

  it.each([
    ["photoshop:Country", "location"],
    ["Iptc4xmpExt:CountryName", "location"],
    ["Iptc4xmpCore:CountryCode", "location"],
    ["other:GPSLatitude", "location"],
    ["Iptc4xmpCore:CiEmailWork", "person"],
    ["xmpRights:Owner", "person"],
    ["aux:OwnerName", "person"],
    ["aux:SerialNumber", "serial"],
    ["exifEX:LensModel", "lens"],
    ["exif:FNumber", "settings"],
    ["zqxx:Unheard", "other"],
  ])("are named: %s", async (name, type) => {
    expect(await ofXmp(property(name))).toEqual([type])
  })

  it("include the date of the last change", async () => {
    const changed = property("xmp:ModifyDate", "2024-05-03T14:05:09+02:00")
    expect(await ofXmp(changed)).toEqual(["date 2024-05-03T14:05:00Z"])
  })

  context("when they are written with two bytes to a letter", () => {
    it("are named as well", async () => {
      const wide = join(
        ...Array.from(property("photoshop:Country"), (letter) => two(letter.charCodeAt(0))),
      )
      expect(await ofXmp(wide)).toEqual(["location"])
    })
  })
})
