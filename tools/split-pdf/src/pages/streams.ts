import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFContext,
} from "@cantoo/pdf-lib"

const name = PDFName.of

const valueOf = (params: PDFDict | undefined, key: string, standard: number): number => {
  const value = params?.lookup(name(key))
  if (value === undefined) return standard
  if (value instanceof PDFNumber && Number.isInteger(value.asNumber())) return value.asNumber()
  throw new Error("The stream can't be read.")
}

const predicts = (params: unknown): boolean =>
  params instanceof PDFDict && valueOf(params, "Predictor", 1) !== 1

/** The parameters of the last filter, the only one whose prediction can be undone here. */
const paramsOf = ({ dict }: PDFRawStream): PDFDict | undefined => {
  const filter = dict.lookup(name("Filter"))
  const count = filter instanceof PDFArray ? filter.size() : 1
  const params = dict.lookup(name("DecodeParms"))
  const all =
    params instanceof PDFArray ? params.asArray().map((_, index) => params.lookup(index)) : [params]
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

const end = /^[\0\t\n\f\r ]*endstream/

/**
 * A view of a file whose parts are views too, and not copies, so that a stream that was read from it
 * says where in the file it was.
 */
export const traceable = (bytes: Uint8Array): Uint8Array => {
  const view = bytes.subarray()
  Object.defineProperty(view, "slice", { value: view.subarray.bind(view) })
  return view
}

/**
 * pdf-lib can't use a stream's length when that is an object of its own, and looks for where the
 * stream ends instead. It takes a last byte that looks like the end of a line for one, so a byte is
 * lost. This reads such streams again, now that their lengths are known.
 */
export const restoreLengths = (context: PDFContext, file: Uint8Array): void => {
  context.enumerateIndirectObjects().forEach(([ref, stream]) => {
    if (!(stream instanceof PDFRawStream)) return
    const { dict, contents } = stream
    if (!(dict.get(name("Length")) instanceof PDFRef) || contents.buffer !== file.buffer) return
    const length = dict.lookup(name("Length"))
    if (!(length instanceof PDFNumber) || length.asNumber() === contents.length) return
    const start = contents.byteOffset - file.byteOffset
    const stop = start + length.asNumber()
    const after = new TextDecoder("latin1").decode(file.subarray(stop, stop + 32))
    // A wrong length would be worse than the guess.
    if (end.test(after)) context.assign(ref, PDFRawStream.of(dict, file.subarray(start, stop)))
  })
}
