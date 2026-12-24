import wasm from "libheif-js/libheif-wasm/libheif.wasm?url"

import { startLibheif, type Libheif } from "./heic.ts"

const load = async (): Promise<Libheif> => {
  const response = await fetch(wasm)
  if (!response.ok) throw new Error("The decoder couldn't be loaded.")
  return startLibheif(await response.arrayBuffer())
}

let libheif: Promise<Libheif> | undefined

/** Loads libheif, once. */
export const loadLibheif = (): Promise<Libheif> => (libheif ??= load())
