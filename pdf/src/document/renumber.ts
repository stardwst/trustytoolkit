import {
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFName,
  PDFNull,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { refsIn } from "./edit.ts"

const name = PDFName.of

/** What a file had to find its objects. The new one gets its own. */
const isIndex = (object: PDFObject): boolean => {
  if (!(object instanceof PDFStream)) return false
  const type = object.dict.lookup(name("Type"))
  return type === name("XRef") || type === name("ObjStm")
}

/** Everything that an object leads to by itself, added to `refs`. */
const collect = (object: PDFObject, refs: Set<PDFRef>): void => {
  if (object instanceof PDFRef) refs.add(object)
  else if (object instanceof PDFDict) object.values().forEach((value) => collect(value, refs))
  else if (object instanceof PDFArray) object.asArray().forEach((value) => collect(value, refs))
  else if (object instanceof PDFStream) collect(object.dict, refs)
  else if (object instanceof PDFInvalidObject) refsIn(object).forEach((ref) => refs.add(ref))
}

/**
 * The objects to write. A number that was freed and used again has a higher generation then.
 * pdf-lib keeps what had the number before as well, which stays only if something still leads to it.
 */
const liveOf = (context: PDFContext): [PDFRef, PDFObject][] => {
  const objects = context.enumerateIndirectObjects()
  const latest = new Map<number, number>()
  const wanted = new Set<PDFRef>()
  objects.forEach(([{ objectNumber, generationNumber }, object]) => {
    latest.set(objectNumber, Math.max(latest.get(objectNumber) ?? 0, generationNumber))
    collect(object, wanted)
  })
  return objects.filter(
    ([ref, object]) =>
      (ref.generationNumber === latest.get(ref.objectNumber) || wanted.has(ref)) &&
      !isIndex(object),
  )
}

export type Numbered = {
  /** In the order of their numbers. */
  objects: [PDFRef, PDFObject][]
  Root: PDFObject | undefined
  Info: PDFObject | undefined
  ID: PDFObject | undefined
}

/**
 * Numbers a document's objects from 1 on. The objects of a few pages out of a long document would
 * keep numbers far above how many they are, and some readers take such a file for a damaged one. The
 * source stays as it is.
 */
export const renumber = (context: PDFContext): Numbered => {
  const live = liveOf(context)
  // What is written so wrongly that pdf-lib keeps it as it is can't be changed, so what it leads to
  // keeps its number: the object that it names, or the one that has that number.
  const fixed = new Set(
    live.flatMap(([, object]) => (object instanceof PDFInvalidObject ? refsIn(object) : [])),
  )
  const named = new Set([...fixed].map(({ objectNumber }) => objectNumber))
  const kept = new Map<number, PDFRef>()
  live.forEach(([ref]) => {
    const other = kept.get(ref.objectNumber)
    if (named.has(ref.objectNumber) && !(other && fixed.has(other))) {
      kept.set(ref.objectNumber, ref)
    }
  })

  const refs = new Map<PDFRef, PDFRef>()
  let last = 0
  live.forEach(([ref]) => {
    if (kept.get(ref.objectNumber) === ref) {
      refs.set(ref, ref)
      return
    }
    // Nor may a number that only it names, and that nothing has, lead to something now.
    do last += 1
    while (named.has(last))
    refs.set(ref, PDFRef.of(last))
  })

  /** The same object, or a copy that leads to the new numbers. */
  const update = (object: PDFObject): PDFObject => {
    // One that leads nowhere would otherwise lead to whatever has its number now.
    if (object instanceof PDFRef) return refs.get(object) ?? PDFNull
    if (object instanceof PDFDict) {
      const before = object.entries()
      const after = before.map(([key, value]) => [key, update(value)] as const)
      const isSame = after.every(([, value], index) => value === before[index]?.[1])
      return isSame ? object : PDFDict.fromMapWithContext(new Map(after), context)
    }
    if (object instanceof PDFArray) {
      const before = object.asArray()
      const after = before.map(update)
      return after.every((value, index) => value === before[index]) ? object : context.obj(after)
    }
    if (object instanceof PDFStream) {
      const dict = update(object.dict)
      return dict === object.dict || !(dict instanceof PDFDict)
        ? object
        : PDFRawStream.of(dict, object.getContents())
    }
    return object
  }

  const { Root, Info, ID } = context.trailerInfo
  // A trailer has to hold its ID itself, not lead to it.
  const id = context.lookup(ID)
  return {
    objects: live
      .map(([ref, object]): [PDFRef, PDFObject] => [refs.get(ref) ?? ref, update(object)])
      .toSorted(([a], [b]) => a.objectNumber - b.objectNumber),
    Root: Root && update(Root),
    Info: Info && update(Info),
    ID: id && update(id),
  }
}
