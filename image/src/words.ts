import type { Size } from "./pixels.ts"

/** Width and height without separators, as forms and programs write them: `1200 × 900`. */
export const dimensions = ({ width, height }: Size): string => `${width} × ${height}`
