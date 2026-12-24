declare module "libheif-js/libheif-wasm/libheif.js" {
  import type { Libheif } from "./heic.ts"

  const load: (options: {
    wasmBinary: ArrayBuffer | Uint8Array
    onRuntimeInitialized: () => void
    print: (text: string) => void
    printErr: (text: string) => void
  }) => Libheif
  export default load
}
