import { canvasProblem } from "@trustytoolkit/utils/canvas"
import {
  getDocument,
  GlobalWorkerOptions,
  PasswordException,
  PermissionFlag,
  VerbosityLevel,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs"

import { folder } from "./assets.ts"
import { Canvases, Filters } from "./canvas.ts"
import { lasting } from "./fonts.ts"
import { added, Unloaded, watch, type Parser } from "./parser.ts"
// The linter looks for a default export in the file itself, but Vite adds it.
// oxlint-disable-next-line import/default
import ParserWorker from "./parser.worker.ts?worker"
import { withoutNotes } from "./png.ts"
import { resolutions, scaleFor, withResolution } from "./resolution.ts"
import type { Format, Settings } from "./settings.ts"

/** Why a file can't be converted. */
export type Problem =
  | "format"
  | "password"
  | "certificate"
  | "form"
  | "portfolio"
  | "damaged"
  /** The browser puts noise into what a page draws. */
  | "blocked"
  /** The browser is too old to draw off the page. */
  | "unsupported"

export type Check = { problem: Problem } | { pages: number }

export type Picture = { image: Blob; thumbnail: Blob; reduced: boolean }

class Unusable extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.problem = problem
  }
}

/** A page that can't be drawn, though the rest of the tool works. */
export class Undrawable extends Error {
  readonly page: number

  constructor(page: number, options: ErrorOptions) {
    super(`Page ${page} can't be drawn.`, options)
    this.page = page
  }
}

/** A PDF may have other data before its header, but readers only look this far. */
const headerRange = 1024

const isPdf = async (file: Blob): Promise<boolean> =>
  new TextDecoder("latin1").decode(await file.slice(0, headerRange).arrayBuffer()).includes("%PDF-")

const problemOf = (error: unknown): Problem => {
  if (error instanceof PasswordException) return "password"
  // pdf.js only knows protection by password. It has no other name for the rest.
  const certificate = error instanceof Error && error.message.includes("unknown encryption method")
  return certificate ? "certificate" : "damaged"
}

let library: MessagePort | undefined
let parser: Parser | undefined

/** Where to read what pdf.js needs. Has to be known before the first file. */
export const useLibrary = (port: MessagePort): void => {
  library = port
}

/**
 * Reading the file goes on in a worker of its own while this one draws. If it can't be loaded, the
 * page ends this worker too, so the next try starts with a new one.
 */
const ready = (): Parser => {
  if (library === undefined) throw new Error("The page didn't lend its library.")
  parser ??= watch(new ParserWorker(), library)
  return parser
}

const load = async (file: Blob) => {
  const { port, losses, unloaded } = ready()
  // Only now, so that the server is asked for the same whatever the file is.
  if (!(await isPdf(file))) throw new Unusable("format")
  GlobalWorkerOptions.workerPort = port
  const before = losses()
  const data = new Uint8Array(await file.arrayBuffer())
  const task = getDocument({
    data,
    // It loads what it needs itself, which lets it use its engine for color profiles.
    useWorkerFetch: true,
    cMapUrl: folder,
    standardFontDataUrl: folder,
    wasmUrl: folder,
    // The same standard fonts everywhere. Which ones a device has differs a lot.
    useSystemFonts: false,
    // This is a worker, which has fonts but no document.
    ownerDocument: { fonts: lasting } as unknown as HTMLDocument,
    CanvasFactory: Canvases,
    FilterFactory: Filters,
    verbosity: VerbosityLevel.ERRORS,
  })
  try {
    const doc = await Promise.race([task.promise, unloaded])
    /** Whether everything pdf.js asked for came. */
    const complete = () => losses() === before
    return { doc, complete, close: () => task.destroy() }
  } catch (error) {
    // A worker that never came can't answer a goodbye either.
    if (error instanceof Unloaded) throw error
    await task.destroy()
    throw new Unusable(problemOf(error))
  }
}

type Info = { IsXFAPresent?: boolean; IsAcroFormPresent?: boolean; IsCollectionPresent?: boolean }

const refuse = async (doc: PDFDocumentProxy): Promise<void> => {
  // An author can let people open a file, but not take its content.
  const permissions = await doc.getPermissions()
  if (permissions && !permissions.has(PermissionFlag.COPY)) throw new Unusable("password")
  const info = (await doc.getMetadata()).info as Info
  if (info.IsCollectionPresent) throw new Unusable("portfolio")
  // Its only page asks for another reader.
  if (info.IsXFAPresent && !info.IsAcroFormPresent) throw new Unusable("form")
}

/** Opens a file for as long as `use` takes. */
const withDocument = async <Result>(
  file: Blob,
  use: (doc: PDFDocumentProxy, complete: () => boolean) => Promise<Result>,
): Promise<Result> => {
  const { doc, complete, close } = await load(file)
  try {
    return await use(doc, complete)
  } finally {
    await close()
  }
}

/** Finds out whether a file can be converted, and how many pages it has. */
export const check = async (file: Blob): Promise<Check> => {
  const problem = canvasProblem()
  if (problem !== undefined) return { problem }
  // Heard once pdf.js is there, and then all that it could need starts to load.
  ready().port.postMessage(added)
  try {
    return await withDocument(file, async (doc) => {
      await refuse(doc)
      // A file can be so broken that it opens, but has nothing to show.
      await doc.getPage(1)
      return { pages: doc.numPages }
    })
  } catch (error) {
    if (error instanceof Unloaded) throw error
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}

const imageQuality = 0.9
const thumbnailSide = 240

const types: Record<Format, string> = { jpg: "image/jpeg", png: "image/png" }

export type Look = { format: Format; settings: Settings }

const shrink = (page: OffscreenCanvas, isTransparent: boolean): Promise<Blob> => {
  const scale = Math.min(1, thumbnailSide / Math.max(page.width, page.height))
  const width = Math.max(1, Math.round(page.width * scale))
  const height = Math.max(1, Math.round(page.height * scale))
  const small = new OffscreenCanvas(width, height)
  const context = small.getContext("2d", { alpha: isTransparent })
  if (context === null) throw new Error("There is no canvas to draw on.")
  context.imageSmoothingQuality = "high"
  context.drawImage(page, 0, 0, width, height)
  return small.convertToBlob({ type: isTransparent ? types.png : types.jpg, quality: 0.8 })
}

const draw = async (
  page: PDFPageProxy,
  { format, settings: { quality, background } }: Look,
): Promise<Picture> => {
  const isTransparent = background === "transparent"
  const { scale, reduced } = scaleFor(page.getViewport({ scale: 1 }), quality)
  const viewport = page.getViewport({ scale })
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(viewport.width)),
    Math.max(1, Math.round(viewport.height)),
  )
  // On one that can't be transparent, as pdf.js asks for, browsers smooth letters for the dots of a
  // screen, and black text gets colored edges. A canvas keeps the first kind that it has.
  canvas.getContext("2d", { willReadFrequently: true })
  try {
    // pdf.js draws on either kind of canvas, but its types only know the one in a document.
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      viewport,
      background: isTransparent ? "rgba(0, 0, 0, 0)" : "#fff",
    }).promise
  } catch (error) {
    throw new Undrawable(page.pageNumber, { cause: error })
  }
  const thumbnail = await shrink(canvas, isTransparent)
  const type = types[format]
  const drawn = await canvas.convertToBlob({ type, quality: imageQuality })
  // What a browser can't write, it writes as a PNG.
  if (drawn.type !== type) throw new Error(`The browser can't write ${type}.`)
  const bytes = new Uint8Array(await drawn.arrayBuffer())
  Object.assign(canvas, { width: 0, height: 0 })
  const resolution = reduced ? Math.round(scale * 72) : resolutions[quality]
  const image = withResolution(format === "png" ? withoutNotes(bytes) : bytes, format, resolution)
  return { image: new Blob([image], { type }), thumbnail, reduced }
}

/** Something needed to draw a page isn't there, so its image would be wrong. */
export class Lacking extends Error {}

/** Draws every page, one after another. `report` gets the share that is done, from 0 to 1. */
export const convert = (
  file: Blob,
  look: Look,
  report: (share: number) => void,
): Promise<Picture[]> =>
  withDocument(file, async (doc, complete) => {
    const pictures: Picture[] = []
    for (let number = 1; number <= doc.numPages; number += 1) {
      try {
        // One at a time, on purpose: only one page is in memory.
        // oxlint-disable-next-line no-await-in-loop
        const page = await doc.getPage(number).catch((error: unknown) => {
          throw new Undrawable(number, { cause: error })
        })
        // oxlint-disable-next-line no-await-in-loop
        pictures.push(await draw(page, look))
        page.cleanup()
      } catch (error) {
        // What didn't come explains more than the page it was needed for.
        throw complete() ? error : new Lacking()
      }
      if (!complete()) throw new Lacking()
      report(number / doc.numPages)
    }
    return pictures
  })
