import { downloadZip } from "client-zip"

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

type Tool = {
  /**
   * Loads all that any file may need. Fails if it doesn't come. Left out where the worker's own code
   * is all there is.
   */
  load?: () => Promise<unknown>
  convert: (bytes: Uint8Array<ArrayBuffer>) => Promise<Converted>
}

const conversionOf = async (file: File, { load, convert }: Tool): Promise<Conversion> => {
  // First, and whatever is wrong with the file. The worker ends with the last one, and a request that
  // is cut off, or never made, would tell the server that a file was refused.
  await load?.()
  try {
    return await convert(await read(file))
  } catch (error) {
    const problem = problemOf(error)
    if (problem === undefined) throw error
    return { problem }
  }
}

const run = async (job: Job, tool: Tool): Promise<Response> => {
  if (job.type === "zip") {
    const files = job.entries.map(({ name, blob, modified }) => ({
      name,
      input: blob,
      lastModified: modified === undefined ? new Date() : new Date(modified),
    }))
    return { type: "zipped", blob: await downloadZip(files).blob() }
  }
  return { type: "converted", conversion: await conversionOf(job.file, tool) }
}

/** Makes a Web Worker out of what turns one file into pictures. The page sends one job at a time. */
export const serve = (tool: Tool) =>
  addEventListener("message", ({ data }: MessageEvent<Job>) => {
    run(data, tool)
      .catch((): Response => ({ type: "failed" }))
      .then(reply)
  })
