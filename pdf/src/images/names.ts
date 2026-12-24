import type { Format } from "./settings.ts"

const baseOf = (file: string): string => file.replace(/\.pdf$/i, "") || "document"

/** Numbers have the same length, so that a folder lists the pages in order. */
export const pageName = (
  file: string,
  { page, count, format }: { page: number; count: number; format: Format },
): string => {
  const number = String(page).padStart(String(count).length, "0")
  return count === 1 ? `${baseOf(file)}.${format}` : `${baseOf(file)}-${number}.${format}`
}

export const zipName = (file: string): string => `${baseOf(file)}.zip`
