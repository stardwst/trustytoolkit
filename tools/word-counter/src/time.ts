/**
 * Words a minute. Reading is the average that Brysbaert found over 190 studies of adults who read
 * English silently (2019). Speaking is an unhurried talk, for which 120 to 160 is usual.
 */
export const pace = { reading: 238, speaking: 140 }

const unit = (value: number, name: "hour" | "minute" | "second", locale: string) =>
  new Intl.NumberFormat(locale, { style: "unit", unit: name }).format(value)

/** How long the words take, in the two largest units: `45 sec`, `4 min 12 sec`, `1 hr 5 min`. */
export const duration = (words: number, wordsPerMinute: number, locale: string): string => {
  const seconds = Math.round((words / wordsPerMinute) * 60)
  const minutes = Math.round(seconds / 60)
  const parts =
    seconds < 60
      ? [unit(seconds, "second", locale)]
      : seconds < 3600
        ? [
            unit(Math.floor(seconds / 60), "minute", locale),
            seconds % 60 > 0 && unit(seconds % 60, "second", locale),
          ]
        : [
            unit(Math.floor(minutes / 60), "hour", locale),
            minutes % 60 > 0 && unit(minutes % 60, "minute", locale),
          ]
  return new Intl.ListFormat(locale, { type: "unit", style: "narrow" }).format(
    parts.filter((part) => part !== false),
  )
}
