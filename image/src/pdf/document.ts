import type { Layout, Matrix } from "./layout.ts"
import type { Bytes, Picture } from "./picture.ts"

export type Sheet = { picture: Picture; page: Layout["page"]; matrix: Matrix }

const numbers = (values: number[]): string =>
  values.map((value) => String(Number(value.toFixed(3)))).join(" ")

const hex = (bytes: Uint8Array): string =>
  [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("")

const spaces = { gray: "/DeviceGray", rgb: "/DeviceRGB", cmyk: "/DeviceCMYK" }
const channels = { gray: 1, rgb: 3, cmyk: 4, palette: 1 }

const encoding = ({ encoding: kind, color, bits, width }: Picture): string =>
  kind === "jpeg"
    ? "/Filter /DCTDecode"
    : `/Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${channels[color.space]} /BitsPerComponent ${bits} /Columns ${width} >>`

const catalog = 1
const tree = 2

/**
 * Writes a PDF with one image to a page. Each image goes straight into a `Blob`, which the browser
 * can keep on disk, so that a hundred photos don't have to fit into memory at once.
 */
export const createWriter = () => {
  const parts: BlobPart[] = []
  const offsets = new Map<number, number>()
  const pages: number[] = []
  let size = 0
  let last = tree

  const write = (...added: (string | Blob | Bytes)[]) => {
    for (const part of added) {
      const blob = part instanceof Blob ? part : new Blob([part])
      parts.push(blob)
      size += blob.size
    }
  }

  const object = (id: number, ...content: (string | Blob | Bytes)[]) => {
    offsets.set(id, size)
    write(`${id} 0 obj\n`, ...content, "\nendobj\n")
    return id
  }

  const next = () => {
    last += 1
    return last
  }

  const stream = (entries: string, data: Blob | Bytes) => {
    const length = data instanceof Blob ? data.size : data.length
    return object(next(), `<< ${entries} /Length ${length} >>\nstream\n`, data, "\nendstream")
  }

  const colorSpace = (color: Picture["color"]): string => {
    const base = color.space === "palette" ? "rgb" : color.space
    const device = spaces[base]
    const based = ({ data, deflated }: { data: Bytes; deflated: boolean }) => {
      const filter = deflated ? " /Filter /FlateDecode" : ""
      const profile = stream(`/N ${channels[base]} /Alternate ${device}${filter}`, data)
      return `[/ICCBased ${profile} 0 R]`
    }
    const space = color.profile ? based(color.profile) : device
    if (color.space !== "palette") return space
    const { palette } = color
    return `[/Indexed ${space} ${Math.floor(palette.length / 3) - 1} <${hex(palette)}>]`
  }

  write("%PDF-1.7\n", new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  return {
    add: ({ picture, page, matrix }: Sheet) => {
      const image = stream(
        [
          `/Type /XObject /Subtype /Image /Width ${picture.width} /Height ${picture.height}`,
          `/ColorSpace ${colorSpace(picture.color)} /BitsPerComponent ${picture.bits}`,
          encoding(picture),
          ...(picture.inverted ? ["/Decode [1 0 1 0 1 0 1 0]"] : []),
        ].join(" "),
        picture.data,
      )
      const content = stream("", new TextEncoder().encode(`q ${numbers(matrix)} cm /Image Do Q`))
      pages.push(
        object(
          next(),
          `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${numbers([page.width, page.height])}]`,
          ` /Resources << /XObject << /Image ${image} 0 R >> >> /Contents ${content} 0 R >>`,
        ),
      )
    },

    finish: (): Blob => {
      const kids = pages.map((id) => `${id} 0 R`).join(" ")
      object(catalog, `<< /Type /Catalog /Pages ${tree} 0 R >>`)
      object(tree, `<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>`)
      const table = size
      const entries = Array.from({ length: last }, (_, index) =>
        String(offsets.get(index + 1)).padStart(10, "0"),
      )
      write(
        `xref\n0 ${last + 1}\n0000000000 65535 f \n`,
        ...entries.map((offset) => `${offset} 00000 n \n`),
        `trailer\n<< /Size ${last + 1} /Root ${catalog} 0 R >>\nstartxref\n${table}\n%%EOF\n`,
      )
      return new Blob(parts, { type: "application/pdf" })
    },
  }
}
