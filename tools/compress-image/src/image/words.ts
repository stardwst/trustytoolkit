import type { Size } from "./pixels.ts"

/** A file's size as the file list writes it: `1.54 MB`. */
export const fileSize = (bytes: number, locale: string): string => {
  const units = ["byte", "kilobyte", "megabyte", "gigabyte"]
  const step = Math.min(units.length - 1, Math.floor(Math.log10(Math.max(1, bytes)) / 3))
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: units[step],
    // The short name of a byte has no plural: `975 byte`.
    unitDisplay: step === 0 ? "long" : "short",
    maximumSignificantDigits: 3,
  }).format(bytes / 1000 ** step)
}

/** Width and height without separators, as forms and programs write them: `1200 × 900`. */
export const dimensions = ({ width, height }: Size): string => `${width} × ${height}`
