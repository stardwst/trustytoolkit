import { serve } from "@trustytoolkit/utils/worker"

import { check, sign, type Drawing } from "./pdf.ts"

const read = async (file: File): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer())

const jobs = {
  check: async (file: File) => check(await read(file)),
  sign: async ({ file, drawings }: { file: File; drawings: Drawing[] }) =>
    new Blob([await sign(await read(file), drawings)], { type: "application/pdf" }),
}

export type Jobs = typeof jobs

serve(jobs)
