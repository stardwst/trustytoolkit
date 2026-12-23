const baseOf = (file: string): string => file.replace(/\.pdf$/i, "") || "document"

/** Numbers have the same length, so that a folder lists the pages in order. */
export const pageName = (file: string, page: number, count: number): string =>
  count === 1
    ? `${baseOf(file)}.jpg`
    : `${baseOf(file)}-${String(page).padStart(String(count).length, "0")}.jpg`

export const zipName = (file: string): string => `${baseOf(file)}.zip`
