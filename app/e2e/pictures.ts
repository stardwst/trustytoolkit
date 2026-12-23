import { utimes, writeFile } from "node:fs/promises"

import type { TestInfo } from "@playwright/test"

/** Files with the same content and a date, to add as a person would from their disk. */
export const datedCopies = (
  info: TestInfo,
  content: Buffer,
  date: Date,
  names: string[],
): Promise<string[]> =>
  Promise.all(
    names.map(async (name) => {
      const path = info.outputPath(name)
      await writeFile(path, content)
      await utimes(path, date, date)
      return path
    }),
  )

/** The date of each file in a ZIP, as unpacking would restore it. */
export const datesIn = (zip: Buffer): Date[] => {
  const dates: Date[] = []
  // Each entry of the directory at the end starts with this.
  const mark = Buffer.from([0x50, 0x4b, 0x01, 0x02])
  for (let at = zip.indexOf(mark); at !== -1; at = zip.indexOf(mark, at + 4)) {
    const time = zip.readUInt16LE(at + 12)
    const day = zip.readUInt16LE(at + 14)
    dates.push(
      new Date(
        1980 + (day >> 9),
        ((day >> 5) & 15) - 1,
        day & 31,
        time >> 11,
        (time >> 5) & 63,
        (time & 31) * 2,
      ),
    )
  }
  return dates
}
