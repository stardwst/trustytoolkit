const units = ["byte", "kilobyte", "megabyte", "gigabyte"] as const
const step = 1000

/** Writes a file size the way the list of files does, such as "1.44 MB". */
export const formatSize = (bytes: number, locale: string): string => {
  const power = Math.min(
    Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(step)),
    units.length - 1,
  )
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: units[power] ?? "byte",
    unitDisplay: "short",
    maximumSignificantDigits: 3,
  }).format(bytes / step ** power)
}
