import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFContext,
} from "@cantoo/pdf-lib"

import { readLeniently } from "./lenient.ts"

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

/** The bytes that a stream of this length has in a file from `start`, if it ends there. */
const contentsAt = (file: Uint8Array, start: number, length: unknown): Uint8Array | undefined => {
  if (!(length instanceof PDFNumber)) return undefined
  const stop = start + length.asNumber()
  const after = new TextDecoder("latin1").decode(file.subarray(stop, stop + 32))
  return end.test(after) ? file.subarray(start, stop) : undefined
}

/**
 * pdf-lib can't use a stream's length when that is an object of its own, and looks for where the
 * stream ends instead. It takes a last byte that looks like the end of a line for one, so a byte is
 * lost. This reads such streams again, now that their lengths are known.
 */
const restoreLengths = (context: PDFContext, file: Uint8Array): void => {
  context.enumerateIndirectObjects().forEach(([ref, stream]) => {
    if (!(stream instanceof PDFRawStream)) return
    const { dict, contents } = stream
    if (!(dict.get(name("Length")) instanceof PDFRef) || contents.buffer !== file.buffer) return
    const length = dict.lookup(name("Length"))
    if (!(length instanceof PDFNumber) || length.asNumber() === contents.length) return
    // A wrong length would be worse than the guess.
    const exact = contentsAt(file, contents.byteOffset - file.byteOffset, length)
    if (exact !== undefined) context.assign(ref, PDFRawStream.of(dict, exact))
  })
}

/** Where a stream's text begins, after its dictionary. */
const keyword = />>[\0\t\n\f\r ]*stream *(?:\r\n|\r|\n)/
const objectStream = /\/Type[\0\t\n\f\r ]*\/ObjStm\b/

/** What is before the last `endstream`, for a stream whose length is wrong or isn't there. */
const contentsIn = (rest: Uint8Array): Uint8Array | undefined => {
  const text = new TextDecoder("latin1").decode(rest)
  const [found] = /(?:\r\n|\r|\n)?endstream(?![^]*endstream)/.exec(text) ?? []
  return found === undefined ? undefined : rest.subarray(0, text.lastIndexOf(found))
}

/**
 * pdf-lib keeps an object that it can't read as it is. That may be one with an odd value in it, or a
 * stream whose text has a word such as "stream" in it, with a length that is an object of its own,
 * so that pdf-lib can't find its end. This reads them after all. Says false if objects were lost:
 * those of an object stream that pdf-lib stopped reading somewhere in the middle.
 */
const restoreUnread = (context: PDFContext, file: Uint8Array): boolean =>
  context.enumerateIndirectObjects().every(([ref, object]) => {
    if (!(object instanceof PDFInvalidObject)) return true
    // pdf-lib keeps it to itself, but it is what says where in the file the object is.
    const { data } = object as unknown as { data: Uint8Array }
    const match = keyword.exec(new TextDecoder("latin1").decode(data))
    // One letter is one byte here, so places in the text are places in the file.
    const head = match === null ? data : data.subarray(0, match.index + 2)
    if (match !== null && objectStream.test(new TextDecoder("latin1").decode(head))) return false
    const read = readLeniently(head, context)
    if (read === undefined) return true
    if (match === null) {
      context.assign(ref, read)
      return true
    }
    if (!(read instanceof PDFDict) || data.buffer !== file.buffer) return true
    const start = match.index + match[0].length
    const contents =
      contentsAt(file, data.byteOffset - file.byteOffset + start, read.lookup(name("Length"))) ??
      contentsIn(data.subarray(start))
    if (contents !== undefined) context.assign(ref, PDFRawStream.of(read, contents))
    return true
  })

/**
 * Reads again what pdf-lib got wrong in the first pass through a file, which has to be `traceable`.
 * Says false if a part of the file can't be read, so that using it would lose that part.
 */
export const readAgain = (context: PDFContext, file: Uint8Array): boolean => {
  restoreLengths(context, file)
  return restoreUnread(context, file)
}
