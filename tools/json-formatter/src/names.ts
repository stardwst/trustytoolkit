/** The names in an object so far. A list is quicker for a few of them, and a set for many. */
export type Names = string[] | Set<string>

const few = 12

/** How many are remembered at a time, in all objects that are open. More would take too much memory. */
const most = 500_000

const sizeOf = (names: Names): number => (Array.isArray(names) ? names.length : names.size)

/** What a name says: `"a"` and `"\\u0061"` are the same. */
const read = (written: string): string =>
  written.includes("\\") ? (JSON.parse(written) as string) : written.slice(1, -1)

/** Looks for a name that is in the same object twice. */
export const remember = () => {
  let held = 0
  return {
    /** Says whether the name, with its quotes, is new, and gives the object's names with it. */
    add: (names: Names | undefined, written: string): { names: Names; known: boolean } => {
      const name = read(written)
      if (names === undefined) {
        if (held >= most) return { names: [], known: false }
        held += 1
        return { names: [name], known: false }
      }
      if (Array.isArray(names) ? names.includes(name) : names.has(name)) {
        return { names, known: true }
      }
      if (held >= most) return { names, known: false }
      held += 1
      if (!Array.isArray(names)) return { names: names.add(name), known: false }
      if (names.length === few) return { names: new Set([...names, name]), known: false }
      names.push(name)
      return { names, known: false }
    },
    /** The object has ended. */
    drop: (names: Names | undefined): void => {
      if (names !== undefined) held -= sizeOf(names)
    },
  }
}
