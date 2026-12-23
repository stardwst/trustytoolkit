type Entry = { canvas: OffscreenCanvas | null; context: OffscreenCanvasRenderingContext2D | null }

const settings = { willReadFrequently: true }

/** Gives pdf.js canvases in a worker, where there is no document to create them. */
export class Canvases {
  create(width: number, height: number): Entry {
    const canvas = new OffscreenCanvas(width, height)
    return { canvas, context: canvas.getContext("2d", settings) }
  }

  reset({ canvas }: Entry, width: number, height: number): void {
    if (canvas !== null) Object.assign(canvas, { width, height })
  }

  destroy(entry: Entry): void {
    // Frees the memory at once.
    this.reset(entry, 0, 0)
    Object.assign(entry, { canvas: null, context: null })
  }

  getNoAlphaContext(canvas: OffscreenCanvas): OffscreenCanvasRenderingContext2D | null {
    return canvas.getContext("2d", { ...settings, alpha: false })
  }
}

const none = () => "none"

/** SVG filters need a document too. Told that there are none, pdf.js does the same work itself. */
export class Filters {
  addFilter = none
  addAlphaFilter = none
  addLuminosityFilter = none
  addKnockoutFilter = none
  destroy(): void {}
}
