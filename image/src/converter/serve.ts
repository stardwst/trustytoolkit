import { downloadZip } from "client-zip"

import { knownIn } from "../neighbors.ts"
import { Refusal, type Conversion, type Converted, type Job, type Response } from "./protocol.ts"

export { Refusal, type Loss } from "./protocol.ts"

const reply = (response: Response) => postMessage(response)

const read = async (file: File): Promise<Uint8Array<ArrayBuffer>> => {
  try {
    return new Uint8Array(await file.arrayBuffer())
  } catch (error) {
    throw new Refusal(error instanceof RangeError ? "size" : "unread")
  }
}

const problemOf = (error: unknown) => {
  if (error instanceof Refusal) return error.problem
  // What browsers throw when they can't set aside enough memory.
  return error instanceof RangeError ? "size" : undefined
}

const conversionOf = async (
  file: File,
  convert: (bytes: Uint8Array<ArrayBuffer>) => Promise<Converted>,
): Promise<Conversion> => {
  let bytes: Uint8Array<ArrayBuffer> | undefined
  try {
    bytes = await read(file)
    return await convert(bytes)
  } catch (error) {
    const problem = problemOf(error)
    if (problem === undefined) throw error
    return { problem, found: problem === "format" && bytes ? knownIn(bytes) : undefined }
  }
}

const run = async (
  job: Job,
  convert: (bytes: Uint8Array<ArrayBuffer>) => Promise<Converted>,
): Promise<Response> => {
  if (job.type === "zip") {
    const files = job.entries.map(({ name, blob, modified }) => ({
      name,
      input: blob,
      lastModified: modified === undefined ? new Date() : new Date(modified),
    }))
    return { type: "zipped", blob: await downloadZip(files).blob() }
  }
  return { type: "converted", conversion: await conversionOf(job.file, convert) }
}

/** Makes a Web Worker out of what turns one file into pictures. The page sends one job at a time. */
export const serve = (convert: (bytes: Uint8Array<ArrayBuffer>) => Promise<Converted>) =>
  addEventListener("message", ({ data }: MessageEvent<Job>) => {
    run(data, convert)
      .catch((): Response => ({ type: "failed" }))
      .then(reply)
  })
