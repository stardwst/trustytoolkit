/** How a date can be written. The first can't be misread anywhere. */
export const formats = ["long", "day-slash", "month-slash", "day-dot", "iso"] as const

export type DateFormat = (typeof formats)[number]

/** Writes a day by the calendar on the person's wall, not by the one in Greenwich. */
export const writeDate = (date: Date, format: DateFormat, locale: string): string => {
  const day = String(date.getDate()).padStart(2, "0")
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const year = String(date.getFullYear())
  switch (format) {
    case "long":
      return new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(date)
    case "day-slash":
      return `${day}/${month}/${year}`
    case "month-slash":
      return `${month}/${day}/${year}`
    case "day-dot":
      return `${day}.${month}.${year}`
    case "iso":
      return `${year}-${month}-${day}`
  }
}

/** How dates are written where the person is, going by the browser's language. */
export const formatOf = (language: string): DateFormat => {
  // A day that can't be taken for a month.
  const date = new Date(2026, 11, 23)
  const usual = new Intl.DateTimeFormat(language, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date)
  return formats.find((format) => writeDate(date, format, language) === usual) ?? "long"
}
