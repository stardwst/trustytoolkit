import {
  getDocument,
  GlobalWorkerOptions,
  PasswordException,
  PermissionFlag,
  VerbosityLevel,
  type PDFDocumentProxy,
  type PDFPageProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs"
// The linter looks for a default export in the file itself, but Vite adds it.
// oxlint-disable-next-line import/default
import Parser from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker"

import { createAssets } from "./assets.ts"
import { Canvases, Filters } from "./canvas.ts"
import { resolutions, scaleFor, withResolution, type Quality } from "./resolution.ts"

/** Why a file can't be converted. */
export type Problem = "format" | "password" | "form" | "portfolio" | "damaged"

export type Check = { problem: Problem } | { pages: number }

export type Picture = { image: Blob; thumbnail: Blob; reduced: boolean }

class Unusable extends Error {
  readonly problem: Problem

  constructor(problem: Problem) {
    super(problem)
    this.problem = problem
  }
}

/** A PDF may have other data before its header, but readers only look this far. */
const headerRange = 1024

const isPdf = async (file: Blob): Promise<boolean> =>
  new TextDecoder("latin1").decode(await file.slice(0, headerRange).arrayBuffer()).includes("%PDF-")

const load = async (file: Blob) => {
  if (!(await isPdf(file))) throw new Unusable("format")
  // Reading the file goes on in a worker of its own while this one draws.
  GlobalWorkerOptions.workerPort ??= new Parser()
  const data = new Uint8Array(await file.arrayBuffer())
  const assets = createAssets()
  const task = getDocument({
    data,
    BinaryDataFactory: assets.Factory,
    useWorkerFetch: false,
    // The same standard fonts everywhere. Which ones a device has differs a lot.
    useSystemFonts: false,
    // This is a worker, which has fonts but no document.
    ownerDocument: globalThis as unknown as HTMLDocument,
    CanvasFactory: Canvases,
    FilterFactory: Filters,
    verbosity: VerbosityLevel.ERRORS,
  })
  try {
    return { doc: await task.promise, assets, close: () => task.destroy() }
  } catch (error) {
    await task.destroy()
    throw new Unusable(error instanceof PasswordException ? "password" : "damaged")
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

type Assets = ReturnType<typeof createAssets>

/** Opens a file for as long as `use` takes. */
const withDocument = async <Result>(
  file: Blob,
  use: (doc: PDFDocumentProxy, assets: Assets) => Promise<Result>,
): Promise<Result> => {
  const { doc, assets, close } = await load(file)
  try {
    return await use(doc, assets)
  } finally {
    await close()
  }
}

/** Finds out whether a file can be converted, and how many pages it has. */
export const check = async (file: Blob): Promise<Check> => {
  try {
    return await withDocument(file, async (doc) => {
      await refuse(doc)
      // A file can be so broken that it opens, but has nothing to show.
      await doc.getPage(1)
      return { pages: doc.numPages }
    })
  } catch (error) {
    return { problem: error instanceof Unusable ? error.problem : "damaged" }
  }
}

const imageQuality = 0.9
const thumbnailSide = 240

const jpegOf = (canvas: OffscreenCanvas, quality: number): Promise<Blob> =>
  canvas.convertToBlob({ type: "image/jpeg", quality })

const shrink = (page: OffscreenCanvas): Promise<Blob> => {
  const scale = Math.min(1, thumbnailSide / Math.max(page.width, page.height))
  const width = Math.max(1, Math.round(page.width * scale))
  const height = Math.max(1, Math.round(page.height * scale))
  const small = new OffscreenCanvas(width, height)
  const context = small.getContext("2d", { alpha: false })
  if (context === null) throw new Error("There is no canvas to draw on.")
  context.imageSmoothingQuality = "high"
  context.drawImage(page, 0, 0, width, height)
  return jpegOf(small, 0.8)
}

const draw = async (page: PDFPageProxy, quality: Quality): Promise<Picture> => {
  const { scale, reduced } = scaleFor(page.getViewport({ scale: 1 }), quality)
  const viewport = page.getViewport({ scale })
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(viewport.width)),
    Math.max(1, Math.round(viewport.height)),
  )
  // pdf.js draws on either kind of canvas, but its types only know the one in a document.
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise
  const thumbnail = await shrink(canvas)
  const jpeg = new Uint8Array(await (await jpegOf(canvas, imageQuality)).arrayBuffer())
  Object.assign(canvas, { width: 0, height: 0 })
  const image = withResolution(jpeg, reduced ? Math.round(scale * 72) : resolutions[quality])
  return { image: new Blob([image], { type: "image/jpeg" }), thumbnail, reduced }
}

/** Draws every page, one after another. `report` gets the share that is done, from 0 to 1. */
export const convert = (
  file: Blob,
  quality: Quality,
  report: (share: number) => void,
): Promise<Picture[]> =>
  withDocument(file, async (doc, assets) => {
    const pictures: Picture[] = []
    for (let number = 1; number <= doc.numPages; number += 1) {
      // One at a time, on purpose: only one page is in memory.
      // oxlint-disable-next-line no-await-in-loop
      const page = await doc.getPage(number)
      // oxlint-disable-next-line no-await-in-loop
      pictures.push(await draw(page, quality))
      page.cleanup()
      if (!assets.complete()) throw new Error("Something needed to draw the page is missing.")
      report(number / doc.numPages)
    }
    return pictures
  })
