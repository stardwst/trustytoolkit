import { PDFDict, PDFName, PDFNumber, PDFRef, type PDFDocument } from "@cantoo/pdf-lib"

import type { Edit } from "./edit.ts"
import type { Targets } from "./targets.ts"

const name = PDFName.of

type Bookmark = {
  ref: PDFRef
  dict: PDFDict
  page: PDFRef | undefined
  isOpen: boolean
  kids: Bookmark[]
}

const kidsOf = (parent: PDFDict, targets: Targets, seen: Set<PDFRef>): Bookmark[] => {
  const kids: Bookmark[] = []
  let ref = parent.get(name("First"))
  while (ref instanceof PDFRef && !seen.has(ref)) {
    seen.add(ref)
    const dict = parent.context.lookup(ref)
    if (!(dict instanceof PDFDict)) break
    const count = dict.lookup(name("Count"))
    kids.push({
      ref,
      dict,
      page: targets.of(dict),
      isOpen: count instanceof PDFNumber && count.asNumber() > 0,
      kids: kidsOf(dict, targets, seen),
    })
    ref = dict.get(name("Next"))
  }
  return kids
}

/** A bookmark to a page that is gone goes too, unless there are others below it. */
const pick = (bookmarks: Bookmark[], edit: Edit): Bookmark[] =>
  bookmarks.flatMap((bookmark) => {
    const kids = pick(bookmark.kids, edit)
    const isKept =
      bookmark.page === undefined ? bookmark.kids.length === 0 : edit.keeps(bookmark.page)
    return isKept || kids.length > 0 ? [{ ...bookmark, kids }] : []
  })

const countShown = (bookmarks: Bookmark[]): number =>
  bookmarks.reduce((sum, { isOpen, kids }) => sum + 1 + (isOpen ? countShown(kids) : 0), 0)

const setLink = (dict: PDFDict, key: string, target: PDFRef | undefined): void => {
  if (target === undefined) dict.delete(name(key))
  else dict.set(name(key), target)
}

const link = (parent: PDFDict, parentRef: PDFRef, kids: Bookmark[], edit: Edit): void => {
  setLink(parent, "First", kids[0]?.ref)
  setLink(parent, "Last", kids.at(-1)?.ref)
  kids.forEach((kid, index) => {
    const dict = edit.copy(kid.dict)
    dict.set(name("Parent"), parentRef)
    setLink(dict, "Prev", kids[index - 1]?.ref)
    setLink(dict, "Next", kids[index + 1]?.ref)
    if (kid.page !== undefined && !edit.keeps(kid.page)) {
      dict.delete(name("Dest"))
      dict.delete(name("A"))
    }
    const shown = countShown(kid.kids)
    if (shown === 0) dict.delete(name("Count"))
    else dict.set(name("Count"), PDFNumber.of(kid.isOpen ? shown : -shown))
    link(dict, kid.ref, kid.kids, edit)
    edit.change(kid.ref, dict)
  })
}

/** Returns what gives a new document the bookmarks to its pages. */
export const outlineOf = (
  { catalog }: PDFDocument,
  targets: Targets,
): ((edit: Edit) => PDFRef | undefined) => {
  const root = catalog.lookupMaybe(name("Outlines"), PDFDict)
  const bookmarks = root === undefined ? [] : kidsOf(root, targets, new Set())

  return (edit) => {
    const kept = pick(bookmarks, edit)
    if (root === undefined || kept.length === 0) return undefined
    const dict = edit.copy(root)
    const ref = edit.add(dict)
    link(dict, ref, kept, edit)
    dict.set(name("Count"), PDFNumber.of(countShown(kept)))
    return ref
  }
}
