import address from "../../data/pdf-data.bin?url&no-inline"
import { createLibrary, type Library } from "./library.ts"

/**
 * What pdf.js needs to draw some PDFs: fonts for text that brings none, character maps for East Asian
 * text, and decoders for pictures. Which of them a PDF needs says something about it, so every PDF
 * loads all of them, as one file. A tool calls `start` once pdf.js itself is there, and again with each
 * new PDF, in case the last try failed. Neither may depend on what is in the PDF.
 *
 * XFA forms are off. They would pick letters by their number in Liberation Sans 1, and most have
 * another number in version 2. Check that before turning them on.
 */
export const createAssets = (failed?: () => void): Library =>
  createLibrary(async () => {
    const response = await fetch(address)
    if (!response.ok || response.body === null) throw new Error(`${address} couldn't be loaded.`)
    // The build zips the file itself, so its size doesn't depend on the server.
    return response.body.pipeThrough(new DecompressionStream("gzip"))
  }, failed)
