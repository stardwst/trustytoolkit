import type { Format } from "./inspect.ts"

const extensions: Record<Format, readonly string[]> = {
  jpeg: ["jpg", "jpeg", "jfif"],
  png: ["png"],
  webp: ["webp"],
}

/** `photo.jpeg` becomes `photo-compressed.jpeg`. An ending that isn't the format's is replaced. */
export const rename = (name: string, suffix: string, format: Format): string => {
  const [, stem = name, ending = ""] = /^(.+)\.([^.]*)$/.exec(name) ?? []
  const known = extensions[format]
  const extension = known.includes(ending.toLowerCase()) ? ending : known[0]
  return `${stem}-${suffix}.${extension}`
}

/** Numbers names that repeat, as a folder can hold each only once: `a.png`, `a (2).png`. */
export const distinct = (names: readonly string[]): string[] => {
  const taken = new Set<string>()
  return names.map((name) => {
    const dot = name.lastIndexOf(".")
    let result = name
    for (let count = 2; taken.has(result.toLowerCase()); count += 1) {
      result = `${name.slice(0, dot)} (${count})${name.slice(dot)}`
    }
    taken.add(result.toLowerCase())
    return result
  })
}
