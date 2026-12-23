import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  type PDFRawStream,
} from "@cantoo/pdf-lib"

const name = PDFName.of

const valueOf = (params: PDFDict | undefined, key: string, standard: number): number => {
  const value = params?.lookup(name(key))
  if (value === undefined) return standard
  if (value instanceof PDFNumber && Number.isInteger(value.asNumber())) return value.asNumber()
  throw new Error("The stream can't be read.")
}

/** The parameters of the last filter, the only one whose prediction can be undone here. */
const paramsOf = ({ dict }: PDFRawStream): PDFDict | undefined => {
  const filter = dict.lookup(name("Filter"))
  const count = filter instanceof PDFArray ? filter.size() : 1
  const params = dict.lookup(name("DecodeParms"))
  const all =
    params instanceof PDFArray ? params.asArray().map((_, index) => params.lookup(index)) : [params]
  const predicts = (value: unknown) =>
    value instanceof PDFDict && valueOf(value, "Predictor", 1) !== 1
  // One set of parameters for several filters doesn't say which it belongs to.
  const isUnclear = count > 1 && !(params instanceof PDFArray)
  if (isUnclear ? all.some(predicts) : all.slice(0, count - 1).some(predicts)) {
    throw new Error("The stream can't be read.")
  }
  const last = all[count - 1]
  return last instanceof PDFDict ? last : undefined
}

/** Closest to what the three bytes around a byte suggest. */
const paeth = (left: number, up: number, corner: number): number => {
  const guess = left + up - corner
  const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)]
  if (a <= b && a <= c) return left
  return b <= c ? up : corner
}

/** Undoes PNG's way of storing each byte as the difference to its neighbours. */
const unpredict = (bytes: Uint8Array, params: PDFDict | undefined): Uint8Array => {
  const colors = valueOf(params, "Colors", 1)
  const bits = valueOf(params, "BitsPerComponent", 8)
  const columns = valueOf(params, "Columns", 1)
  const step = Math.ceil((colors * bits) / 8)
  const width = Math.ceil((colors * bits * columns) / 8)
  if (!(width > 0 && step > 0) || bytes.length % (width + 1) !== 0) {
    throw new Error("The stream can't be read.")
  }
  const rows = bytes.length / (width + 1)
  const out = new Uint8Array(rows * width)
  for (let row = 0; row < rows; row += 1) {
    const kind = bytes[row * (width + 1)] ?? 0
    if (kind > 4) throw new Error("The stream can't be read.")
    for (let column = 0; column < width; column += 1) {
      const at = row * width + column
      const left = column < step ? 0 : (out[at - step] ?? 0)
      const up = row === 0 ? 0 : (out[at - width] ?? 0)
      const corner = row === 0 || column < step ? 0 : (out[at - width - step] ?? 0)
      const added = [0, left, up, (left + up) >> 1, paeth(left, up, corner)][kind] ?? 0
      // A byte array keeps only the lowest eight bits, which is what is wanted.
      out[at] = (bytes[row * (width + 1) + 1 + column] ?? 0) + added
    }
  }
  return out
}

/** What a stream holds. Throws if that can't be told for certain, rather than guess. */
export const decode = (stream: PDFRawStream): Uint8Array => {
  // What it holds is in another file.
  if (stream.dict.has(name("F"))) throw new Error("The stream can't be read.")
  const params = paramsOf(stream)
  const predictor = valueOf(params, "Predictor", 1)
  const bytes = decodePDFRawStream(stream).decode()
  if (predictor === 1) return bytes
  if (predictor < 10 || predictor > 15) throw new Error("The stream can't be read.")
  return unpredict(bytes, params)
}
