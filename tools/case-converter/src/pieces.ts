import { isShortened } from "./forms.ts"

/** A part of a line, and where it is. */
export type Piece = { text: string; start: number }

const name = String.raw`[\p{L}\p{N}_-]+`

/** Where such a name can start. */
const fresh = String.raw`(?<![\p{L}\p{N}_.-])`

/** Where a word starts after a space, and signs such as quotes before it. */
const opening = String.raw`(?<!\S)["'“„‘«(\[]*`

/** What a capital could break, and that nothing else looks like. */
const certain = [
  // Links, e-mail addresses and handles.
  String.raw`(?<!\S)\S*(?::\/\/|@)\S*`,
  String.raw`(?<!\S)[^\s\p{L}\p{N}]*(?:www\.|(?:~|\.\.?|\p{L}:)[/\\]|\\\\)\S+`,
  String.raw`${fresh}localhost(?![\p{L}\p{N}])(?::\d+)?(?:[/?#]\S*)?`,
  // Paths. Without a dot or slash at the start, only a folder's name tells them from `red/green/blue`.
  String.raw`${opening}(?:\/|(?:src|lib|bin|usr|var|opt|tmp|dist|node_modules)\/)[\p{L}\p{N}_.-]\S*`,
  // Files such as `.gitignore`.
  String.raw`${opening}\.\p{Ll}[\p{Ll}\p{N}_.-]+`,
  // Tags, forums, and options such as `--help`.
  String.raw`${opening}(?:#[\p{L}_]|[ru]\/[\p{L}_])[\p{L}\p{N}_]*`,
  String.raw`(?<!\S)(?:--\p{L}[\p{L}\p{N}-]*|-\p{L}(?![\p{L}\p{N}]))`,
  // Versions, and units whose capitals mean something.
  String.raw`(?<![\p{L}\p{N}.])(?:[vV]\d+(?:\.\d+)*|\d+(?:\.\d+){2,})(?:-?[\p{L}\p{N}]+(?:\.\d+)*)?(?![\p{L}\p{N}])`,
  String.raw`(?<![\p{L}\p{N}])(?:km\/h|m\/s|[kKMG]?B\/s|[kMG]bit\/s|w\/o?)(?![\p{L}\p{N}])`,
]

/** Names of sites and files. A sentence without a space after its period looks the same. */
const guessed = [
  // A slash, or small letters and what follows a site's name.
  String.raw`${fresh}${name}(?:\.${name})*\.\p{L}${name}(?::\d+)?\/\S*`,
  String.raw`${fresh}${name}(?:\.${name})*\.\p{Ll}[\p{Ll}\p{N}]+(?::\d+(?:[?#]\S*)?|[?#][\p{L}\p{N}]\S*)`,
  // Small letters behind the last dot, as in `node.js`. One letter before it is enough only with three
  // behind it, as in `x.com`, since short forms such as `p.ex.` have fewer.
  String.raw`${fresh}(?=[\p{N}_-]*\p{L})(?=[\p{L}\p{N}_-]{2}|[A-Za-z\d]\.[a-z\d]{3})${name}(?:\.${name})*\.\p{Ll}[\p{Ll}\p{N}]+(?:['’]s)?(?!['’]?[\p{L}\p{N}])`,
  // `photo.JPG`, and code in C and R. With other letters, `the end.a new` would look the same.
  String.raw`${fresh}(?=[\p{N}_-]*\p{L})(?=(?:(?!\p{Ll})[\p{L}\p{N}-])*[\p{Ll}_])[\p{L}\p{N}_-]{2,}\.(?:\p{Lu}{2,4}|[cChHrR])(?![\p{L}\p{N}'’])`,
]

const fixed = new RegExp(`${certain.join("|")}|(?<guess>${guessed.join("|")})`, "gu")

/** Signs after a link belong to the sentence around it. A pattern would take long for many of them. */
const withoutSigns = (text: string): string => {
  let end = text.length
  while (end > 0 && ".,;:!?…)]\"'”’»".includes(text.charAt(end - 1))) end -= 1
  return text.slice(0, end)
}

/** Such as `Mr.smith`, where only a space is missing. */
const hasForm = (text: string): boolean => {
  const [, first = ""] = /^(\p{L}+)\.\p{L}+(?:['’]s)?$/u.exec(text) ?? []
  return isShortened(first)
}

/** The parts of a line that stay as they are typed, but in capitals and small letters. */
export const fixedIn = (line: string): (Piece & { guess: boolean })[] =>
  Array.from(line.matchAll(fixed), ({ 0: found, index, groups }) => ({
    text: withoutSigns(found),
    start: index,
    guess: groups?.guess !== undefined,
  })).filter(({ text, guess }) => text !== "" && !(guess && hasForm(text)))
