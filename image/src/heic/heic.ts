// libheif exports its C functions with an underscore in front.
/* oxlint-disable no-underscore-dangle */
import loadLibheif from "libheif-js/libheif-wasm/libheif.js"

/// <reference path="./libheif.d.ts" />
import { rgbOnly, type Picture } from "../converter/picture.ts"
import { Refusal } from "../converter/protocol.ts"
import { isHdrCurve, profileFor } from "./color.ts"
import { uprightDetails } from "./exif.ts"

/** An address in the memory of WebAssembly. */
type Pointer = number

/** The parts of libheif's C interface used here. `error` is where a call leaves its outcome. */
export type Libheif = {
  /** Replaced whenever the memory grows, so it is read anew each time. */
  HEAPU8: Uint8Array<ArrayBuffer>
  _malloc: (size: number) => Pointer
  _free: (at: Pointer) => void
  _heif_context_alloc: () => Pointer
  _heif_context_free: (context: Pointer) => void
  _heif_context_read_from_memory_without_copy: (
    error: Pointer,
    context: Pointer,
    bytes: Pointer,
    size: number,
    options: Pointer,
  ) => void
  _heif_context_get_number_of_top_level_images: (context: Pointer) => number
  _heif_context_get_list_of_top_level_image_IDs: (
    context: Pointer,
    ids: Pointer,
    count: number,
  ) => number
  _heif_context_get_image_handle: (
    error: Pointer,
    context: Pointer,
    id: number,
    handle: Pointer,
  ) => void
  _heif_image_handle_release: (handle: Pointer) => void
  _heif_image_handle_is_primary_image: (handle: Pointer) => number
  _heif_image_handle_get_raw_color_profile_size: (handle: Pointer) => number
  _heif_image_handle_get_raw_color_profile: (error: Pointer, handle: Pointer, to: Pointer) => void
  _heif_image_handle_get_nclx_color_profile: (error: Pointer, handle: Pointer, to: Pointer) => void
  _heif_nclx_color_profile_free: (profile: Pointer) => void
  _heif_image_handle_get_list_of_metadata_block_IDs: (
    handle: Pointer,
    type: Pointer,
    ids: Pointer,
    count: number,
  ) => number
  _heif_image_handle_get_metadata_size: (handle: Pointer, id: number) => number
  _heif_image_handle_get_metadata: (
    error: Pointer,
    handle: Pointer,
    id: number,
    to: Pointer,
  ) => void
  _heif_decoding_options_alloc: () => Pointer
  _heif_decoding_options_free: (options: Pointer) => void
  _heif_decode_image: (
    error: Pointer,
    handle: Pointer,
    image: Pointer,
    colorspace: number,
    chroma: number,
    options: Pointer,
  ) => void
  _heif_image_release: (image: Pointer) => void
  _heif_image_get_width: (image: Pointer, channel: number) => number
  _heif_image_get_height: (image: Pointer, channel: number) => number
  _heif_image_get_plane_readonly: (image: Pointer, channel: number, stride: Pointer) => Pointer
}

// libheif's own numbers, from heif_error.h and heif_image.h.
const outOfMemory = 6
const overLimit = 1000
/** There is no statement of colors in numbers, which is no fault. */
const noProfile = 10
const rgb = 1
const interleavedRgba = 11
const interleaved = 10
/** Where `strict_decoding` is in libheif's decoding options, which only ever grow at the end. */
const strictDecoding = 21

/** Starts libheif. It takes over the memory it is given, so one that fails isn't used again. */
export const startLibheif = (wasm: ArrayBuffer | Uint8Array): Promise<Libheif> =>
  new Promise((resolve) => {
    const libheif = loadLibheif({
      wasmBinary: wasm,
      // It may call this before it has returned.
      onRuntimeInitialized: () => queueMicrotask(() => resolve(libheif)),
      print: () => {},
      printErr: () => {},
    })
  })

const brand = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4))

/** Whether a file says that it is a HEIC. AVIF files are built alike, but say something else. */
export const isHeic = (bytes: Uint8Array): boolean => {
  if (brand(bytes, 4) !== "ftyp") return false
  const size = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0)
  const end = Math.min(size, bytes.length)
  const brands = [brand(bytes, 8)]
  for (let at = 16; at + 4 <= end; at += 4) brands.push(brand(bytes, at))
  if (brands.some((name) => /^he[iv][cxms]$/.test(name))) return true
  return brands.some((name) => name === "mif1") && !brands.some((name) => name.startsWith("av"))
}

export const isJpeg = (bytes: Uint8Array): boolean => bytes[0] === 0xff && bytes[1] === 0xd8

export type HeicPicture = Picture & {
  /** Made for screens that go brighter than white, which a JPG can't say. */
  hdr: boolean
  /** Its colors are stated in a way that can't be carried over to a JPG. */
  offColors: boolean
}

/**
 * Decodes the pictures in a HEIC, the main one first, and hands over one at a time. Its pixels
 * are only there until `use` is done, as they stay where they were decoded.
 */
export const decodeHeic = async (
  libheif: Libheif,
  bytes: Uint8Array<ArrayBuffer>,
  use: (picture: HeicPicture) => Promise<void>,
): Promise<void> => {
  if (isJpeg(bytes)) throw new Refusal("already")
  if (!isHeic(bytes)) throw new Refusal("format")

  /** What to undo at the end, in reverse. */
  const cleanup: (() => void)[] = []
  const allocate = (size: number): Pointer => {
    const at = libheif._malloc(size)
    if (at === 0) throw new Refusal("size")
    cleanup.push(() => libheif._free(at))
    return at
  }
  const number = (at: Pointer): number => new DataView(libheif.HEAPU8.buffer).getUint32(at, true)
  const copy = (at: Pointer, size: number): Uint8Array<ArrayBuffer> =>
    libheif.HEAPU8.slice(at, at + size)

  try {
    // An outcome is a code, a more precise code and a text's address.
    const error = allocate(12)
    /** Where calls leave a number or an address. */
    const out = allocate(4)
    const succeeded = () => number(error) === 0
    const demand = () => {
      if (succeeded()) return
      const isTooBig = number(error) === outOfMemory || number(error + 4) === overLimit
      throw new Refusal(isTooBig ? "size" : "damaged")
    }

    const file = allocate(bytes.length)
    libheif.HEAPU8.set(bytes, file)
    const context = libheif._heif_context_alloc()
    cleanup.push(() => libheif._heif_context_free(context))
    libheif._heif_context_read_from_memory_without_copy(error, context, file, bytes.length, 0)
    demand()

    const count = libheif._heif_context_get_number_of_top_level_images(context)
    // Only a film strip is in there.
    if (count === 0) throw new Refusal("animated")
    const list = allocate(count * 4)
    libheif._heif_context_get_list_of_top_level_image_IDs(context, list, count)
    const handles = Array.from({ length: count }, (_, index) => {
      libheif._heif_context_get_image_handle(error, context, number(list + index * 4), out)
      demand()
      const handle = number(out)
      cleanup.push(() => libheif._heif_image_handle_release(handle))
      return handle
    })

    const profileOf = (handle: Pointer) => {
      const size = libheif._heif_image_handle_get_raw_color_profile_size(handle)
      if (size === 0) return undefined
      const at = allocate(size)
      libheif._heif_image_handle_get_raw_color_profile(error, handle, at)
      return succeeded() ? rgbOnly(copy(at, size)) : undefined
    }

    /** The colors as numbers, where the file states them that way. */
    const nclxOf = (handle: Pointer) => {
      libheif._heif_image_handle_get_nclx_color_profile(error, handle, out)
      // libheif also fails on numbers that it doesn't know.
      if (!succeeded()) return number(error) === noProfile ? undefined : "unknown"
      const at = number(out)
      // A version comes first, then these three, four bytes each.
      const nclx = {
        primaries: number(at + 4),
        transfer: number(at + 8),
        matrix: number(at + 12),
      }
      libheif._heif_nclx_color_profile_free(at)
      return nclx
    }

    const kind = allocate(5)
    libheif.HEAPU8.set(new TextEncoder().encode("Exif\0"), kind)
    const detailsOf = (handle: Pointer) => {
      if (libheif._heif_image_handle_get_list_of_metadata_block_IDs(handle, kind, out, 1) === 0) {
        return undefined
      }
      const id = number(out)
      const size = libheif._heif_image_handle_get_metadata_size(handle, id)
      const at = allocate(size)
      libheif._heif_image_handle_get_metadata(error, handle, id, at)
      return succeeded() ? uprightDetails(copy(at, size)) : undefined
    }

    // Without this, a photo that was only half downloaded would come out partly gray.
    const options = libheif._heif_decoding_options_alloc()
    cleanup.push(() => libheif._heif_decoding_options_free(options))
    libheif.HEAPU8[options + strictDecoding] = 1

    const show = async (handle: Pointer) => {
      const own = profileOf(handle)
      const details = detailsOf(handle)
      const nclx = nclxOf(handle)
      // A profile of its own says more about the colors than the numbers do.
      const stated =
        own || nclx === undefined
          ? undefined
          : nclx === "unknown"
            ? nclx
            : profileFor(nclx.primaries, nclx.transfer, nclx.matrix)
      const profile = own ?? (stated === "unknown" ? undefined : stated)
      const hdr = typeof nclx === "object" && isHdrCurve(nclx.transfer)
      libheif._heif_decode_image(error, handle, out, rgb, interleavedRgba, options)
      demand()
      const image = number(out)
      try {
        const height = libheif._heif_image_get_height(image, interleaved)
        const plane = libheif._heif_image_get_plane_readonly(image, interleaved, out)
        const stride = number(out)
        await use({
          width: libheif._heif_image_get_width(image, interleaved),
          height,
          pixels: libheif.HEAPU8.subarray(plane, plane + stride * height),
          stride,
          profile,
          details,
          hdr,
          offColors: stated === "unknown",
        })
      } finally {
        libheif._heif_image_release(image)
      }
    }

    const isMain = (handle: Pointer) => libheif._heif_image_handle_is_primary_image(handle) !== 0
    const ordered = [...handles.filter(isMain), ...handles.filter((handle) => !isMain(handle))]
    for (const handle of ordered) {
      // One after another on purpose: a single picture can take up hundreds of megabytes.
      // oxlint-disable-next-line no-await-in-loop
      await show(handle)
    }
  } finally {
    cleanup.toReversed().forEach((undo) => undo())
  }
}
