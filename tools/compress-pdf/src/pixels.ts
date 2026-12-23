export type Size = { width: number; height: number }

/** Decoded pixels, line by line. A line may take up more than its pixels do: see `stride`. */
export type Bitmap = Size & {
  data: Uint8Array | Uint8ClampedArray
  /** Bytes for each pixel, one for each of its color's components. */
  components: number
  /** Bytes from the start of one line to the start of the next. */
  stride: number
}

/** The part of each old pixel, along one side, that goes into each new one. */
const sharesOf = (from: number, to: number) => {
  const scale = from / to
  const span = Math.ceil(scale) + 1
  const starts = new Int32Array(to)
  const shares = new Float32Array(to * span)
  for (let index = 0; index < to; index += 1) {
    const start = index * scale
    const end = Math.min(start + scale, from)
    const first = Math.floor(start)
    starts[index] = first
    for (let at = first; at < end; at += 1) {
      shares[index * span + at - first] =
        (Math.min(at + 1, end) - Math.max(at, start)) / (end - start)
    }
  }
  return { span, starts, shares }
}

/**
 * Makes an image smaller. Each new pixel is the average of those it replaces, which keeps small text
 * in a scan readable.
 */
export const shrink = (image: Bitmap, to: Size): Uint8Array => {
  const { data, components, stride } = image
  const across = sharesOf(image.width, to.width)
  const down = sharesOf(image.height, to.height)
  const row = to.width * components
  const result = new Uint8Array(row * to.height)
  const line = new Float32Array(row)
  const sum = new Float32Array(row)

  const readLine = (y: number) => {
    line.fill(0)
    for (let x = 0; x < to.width; x += 1) {
      const start = y * stride + (across.starts[x] ?? 0) * components
      const at = x * components
      for (let step = 0; step < across.span; step += 1) {
        const share = across.shares[x * across.span + step] ?? 0
        if (share === 0) continue
        for (let component = 0; component < components; component += 1) {
          line[at + component] =
            (line[at + component] ?? 0) + (data[start + step * components + component] ?? 0) * share
        }
      }
    }
  }

  let read = -1
  for (let y = 0; y < to.height; y += 1) {
    sum.fill(0)
    for (let step = 0; step < down.span; step += 1) {
      const share = down.shares[y * down.span + step] ?? 0
      if (share === 0) continue
      const from = (down.starts[y] ?? 0) + step
      // Two new lines may share an old one.
      if (from !== read) readLine(from)
      read = from
      for (let index = 0; index < row; index += 1) {
        sum[index] = (sum[index] ?? 0) + (line[index] ?? 0) * share
      }
    }
    for (let index = 0; index < row; index += 1) {
      result[y * row + index] = Math.round(sum[index] ?? 0)
    }
  }
  return result
}

/** Whether an image has no more colors than `limit`, as a drawing does and a photo doesn't. */
export const hasFewColors = (image: Bitmap, limit: number): boolean => {
  const colors = new Set<number>()
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const start = y * image.stride + x * image.components
      let color = 0
      for (let component = 0; component < image.components; component += 1) {
        color = color * 256 + (image.data[start + component] ?? 0)
      }
      colors.add(color)
      if (colors.size > limit) return false
    }
  }
  return true
}
