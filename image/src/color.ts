/**
 * What a picture says about its colors in numbers, as an ICC profile that says the same. A JPG can
 * carry that, and the pixels stay as they are.
 */

export type Vector = [number, number, number]
export type Matrix = [Vector, Vector, Vector]
/** Where a color is in the CIE 1931 diagram. */
export type Point = [x: number, y: number]
export type Primaries = [red: Point, green: Point, blue: Point, white: Point]

const d65: Point = [0.3127, 0.329]
const illuminantC: Point = [0.31, 0.316]

/** BT.709 has the same. */
export const srgbPrimaries: Primaries = [[0.64, 0.33], [0.3, 0.6], [0.15, 0.06], d65]

const primariesOf = new Map<number, Primaries>([
  [1, srgbPrimaries],
  [4, [[0.67, 0.33], [0.21, 0.71], [0.14, 0.08], illuminantC]],
  [5, [[0.64, 0.33], [0.29, 0.6], [0.15, 0.06], d65]],
  [6, [[0.63, 0.34], [0.31, 0.595], [0.155, 0.07], d65]],
  [7, [[0.63, 0.34], [0.31, 0.595], [0.155, 0.07], d65]],
  [8, [[0.681, 0.319], [0.243, 0.692], [0.145, 0.049], illuminantC]],
  // BT.2020
  [9, [[0.708, 0.292], [0.17, 0.797], [0.131, 0.046], d65]],
  // DCI-P3, as in cinemas, and Display P3.
  [
    11,
    [
      [0.68, 0.32],
      [0.265, 0.69],
      [0.15, 0.06],
      [0.314, 0.351],
    ],
  ],
  [12, [[0.68, 0.32], [0.265, 0.69], [0.15, 0.06], d65]],
  [22, [[0.63, 0.34], [0.295, 0.605], [0.155, 0.077], d65]],
])

/** An ICC curve from stored numbers to light: a type and its parameters. */
export type Curve = { type: 0 | 3; parameters: number[] }

export const gamma = (value: number): Curve => ({ type: 0, parameters: [value] })

export const srgb: Curve = {
  type: 3,
  parameters: [2.4, 1 / 1.055, 0.055 / 1.055, 1 / 12.92, 0.04045],
}

const curveOf = new Map<number, Curve>([
  // Video's curve, BT.709 and its kin, is shown like sRGB's for still pictures, as is one left open.
  ...[1, 2, 6, 7, 11, 12, 13, 14, 15].map((number): [number, Curve] => [number, srgb]),
  [4, gamma(2.2)],
  [5, gamma(2.8)],
  [8, gamma(1)],
])

/** Ways of storing colors that libheif doesn't turn back into red, green and blue correctly. */
const unreadable = new Set([10, 11, 13, 14])

/** Brightness curves of HDR pictures, PQ and HLG. */
export const isHdrCurve = (transfer: number): boolean => transfer === 16 || transfer === 18

const unspecified = 2

/** s15Fixed16Number, the numbers of an ICC profile. */
const fixed = (...values: number[]): number[] => values.flatMap((v) => long(Math.round(v * 65536)))

const long = (value: number): number[] => [24, 16, 8, 0].map((shift) => (value >> shift) & 0xff)

const ascii = (text: string): number[] => [...text].map((letter) => letter.charCodeAt(0))

const times = (matrix: Matrix, [x, y, z]: Vector): Vector =>
  matrix.map(([a, b, d]) => a * x + b * y + d * z) as Vector

export const product = (left: Matrix, right: Matrix): Matrix => {
  const columns = [0, 1, 2].map((at) => times(left, right.map((row) => row[at]) as Vector))
  return [0, 1, 2].map((row) => columns.map((column) => column[row])) as Matrix
}

export const inverse = ([[a, b, c], [d, e, f], [g, h, i]]: Matrix): Matrix => {
  const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  const rows: Matrix = [
    [e * i - f * h, c * h - b * i, b * f - c * e],
    [f * g - d * i, a * i - c * g, c * d - a * f],
    [d * h - e * g, b * g - a * h, a * e - b * d],
  ]
  return rows.map((row) => row.map((value) => value / determinant)) as Matrix
}

const scale = ([x, y, z]: Vector): Matrix => [
  [x, 0, 0],
  [0, y, 0],
  [0, 0, z],
]

const xyz = ([x, y]: Point): Vector => [x / y, 1, (1 - x - y) / y]

/** The white that ICC profiles are relative to. */
const d50: Vector = [0.9642, 1, 0.8249]

const bradford: Matrix = [
  [0.8951, 0.2664, -0.1614],
  [-0.7502, 1.7135, 0.0367],
  [0.0389, -0.0685, 1.0296],
]

/**
 * An ICC profile that describes a screen by its three colors, its white and its curve, which can also
 * be a finished part from another profile.
 */
export const screenProfile = (
  [red, green, blue, white]: Primaries,
  curve: Curve | Uint8Array,
): Uint8Array<ArrayBuffer> => {
  const colors = [red, green, blue].map(xyz)
  const columns = [0, 1, 2].map((row) => colors.map((color) => color[row])) as Matrix
  // How much of each color it takes to make the white.
  const toWhite = product(columns, scale(times(inverse(columns), xyz(white))))
  const from = times(bradford, xyz(white))
  const to = times(bradford, d50)
  const gains = to.map((value, at) => value / (from[at] ?? 1)) as Vector
  const adaption = product(inverse(bradford), product(scale(gains), bradford))
  const adapted = product(adaption, toWhite)
  const column = (at: number) => adapted.map((row) => row[at] ?? 0)

  const text = (value: string): number[] => [
    ...ascii("mluc"),
    ...long(0),
    ...long(1),
    ...long(12),
    ...ascii("enUS"),
    ...long(value.length * 2),
    ...long(28),
    ...ascii(value).flatMap((letter) => [0, letter]),
  ]
  const position = (values: number[]) => [...ascii("XYZ "), ...long(0), ...fixed(...values)]
  const tone =
    curve instanceof Uint8Array
      ? [...curve]
      : [...ascii("para"), ...long(0), 0, curve.type, 0, 0, ...fixed(...curve.parameters)]
  const tags: [string, number[]][] = [
    ["desc", text("Colors of the photo")],
    ["cprt", text("No copyright")],
    ["wtpt", position(d50)],
    ["chad", [...ascii("sf32"), ...long(0), ...fixed(...adaption.flat())]],
    ["rXYZ", position(column(0))],
    ["gXYZ", position(column(1))],
    ["bXYZ", position(column(2))],
    ["rTRC", tone],
    ["gTRC", tone],
    ["bTRC", tone],
  ]

  let offset = 128 + 4 + tags.length * 12
  const table: number[] = []
  const content: number[][] = []
  for (const [name, data] of tags) {
    table.push(...ascii(name), ...long(offset), ...long(data.length))
    // Each starts at a multiple of four.
    const padded = [...data, ...Array<number>((4 - (data.length % 4)) % 4).fill(0)]
    content.push(padded)
    offset += padded.length
  }

  const header = new Uint8Array(128)
  header.set(long(offset), 0)
  header.set([4, 0x30, 0, 0], 8)
  header.set(ascii("mntrRGB XYZ "), 12)
  // Year, month and day: a date that says nothing about the photo.
  header.set([0x07, 0xe8, 0, 1, 0, 1], 24)
  header.set(ascii("acsp"), 36)
  header.set(fixed(...d50), 68)
  return Uint8Array.from([...header, ...long(tags.length), ...table, ...content.flat()])
}

/**
 * What it takes for a JPG to show the colors that these numbers from ITU-T H.273 stand for, which a
 * HEIC has as "nclx" and a PNG as "cICP": an ICC profile, or nothing where they are sRGB's, which is
 * what a JPG without a profile has. `unknown` means that the colors can't be carried over.
 */
export const profileFor = (
  primaries: number,
  transfer: number,
  matrix: number,
): Uint8Array<ArrayBuffer> | undefined | "unknown" => {
  if (unreadable.has(matrix)) return "unknown"
  // HDR can't be shown in a JPG at all, which is said in its own words.
  if (isHdrCurve(transfer)) return undefined
  const colors = primariesOf.get(primaries === unspecified ? 1 : primaries)
  const curve = curveOf.get(transfer)
  if (!colors || !curve) return "unknown"
  if (colors === primariesOf.get(1) && curve === srgb) return undefined
  return screenProfile(colors, curve)
}
