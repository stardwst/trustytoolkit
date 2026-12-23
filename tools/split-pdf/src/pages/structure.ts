import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFNull,
  PDFNumber,
  PDFRef,
  type PDFDocument,
  type PDFObject,
} from "@cantoo/pdf-lib"

import type { Edit } from "./edit.ts"
import { entriesOf, treeOf } from "./tree.ts"

const name = PDFName.of

export type Structure = {
  /**
   * The structure that leads screen readers through the document, with only the parts that are on
   * the new document's pages. The others hold text of the pages that are gone.
   */
  edit: (edit: Edit, pages: Iterable<PDFRef>) => { root?: PDFRef; isGone: (ref: PDFRef) => boolean }
}

/** What an element says by itself: in place of what it shows, or about it, or in a file. */
const words = ["Alt", "ActualText", "E", "T", "AF"]

const none: Structure = { edit: () => ({ isGone: () => false }) }

const refOf = (value: PDFObject | undefined): PDFRef | undefined =>
  value instanceof PDFRef ? value : undefined

const add = <Key, Value>(map: Map<Key, Set<Value>>, key: Key, value: Value): void => {
  const values = map.get(key)
  if (values === undefined) map.set(key, new Set([value]))
  else values.add(value)
}

const collect = <Key, Value>(map: ReadonlyMap<Key, Set<Value>>, keys: Iterable<Key>) => {
  const found = new Set<Value>()
  for (const key of keys) map.get(key)?.forEach((value) => found.add(value))
  return found
}

export const structureOf = ({ catalog, context }: PDFDocument): Structure => {
  const rootRef = refOf(catalog.get(name("StructTreeRoot")))
  const root = context.lookup(rootRef)
  if (rootRef === undefined || !(root instanceof PDFDict)) return none

  const kidsOf = (element: PDFDict): PDFObject[] => {
    const kids = element.get(name("K"))
    const found = context.lookup(kids)
    if (found instanceof PDFArray) return found.asArray()
    return kids === undefined ? [] : [kids]
  }

  /** What an element's kid is: another element, or a piece of a page. */
  const read = (kid: PDFObject, own: PDFRef | undefined) => {
    if (kid instanceof PDFNumber) return { page: own }
    const dict = context.lookup(kid)
    if (!(dict instanceof PDFDict)) return {}
    const type = dict.lookup(name("Type"))
    if (type === name("MCR") || type === name("OBJR")) {
      const object = refOf(dict.get(name("Obj")))
      return { page: refOf(dict.get(name("Pg"))) ?? own, object }
    }
    return { element: refOf(kid) }
  }

  const parents = new Map<PDFRef, PDFRef>()
  const elementsOn = new Map<PDFRef, Set<PDFRef>>()
  const pagesOf = new Map<PDFRef, Set<PDFRef>>()
  const open: PDFRef[] = [rootRef]
  while (open.length > 0) {
    const ref = open.pop()
    const element = context.lookup(ref)
    if (ref === undefined || !(element instanceof PDFDict)) continue
    const own = refOf(element.get(name("Pg")))
    const kids = kidsOf(element)
    const pages = kids.length === 0 ? [own] : kids.map((kid) => read(kid, own).page)
    pages.forEach((page) => {
      if (page === undefined) return
      add(elementsOn, page, ref)
      add(pagesOf, ref, page)
    })
    kids.forEach((kid) => {
      const { element: child } = read(kid, own)
      if (child === undefined || child === rootRef || parents.has(child)) return
      parents.set(child, ref)
      open.push(child)
    })
  }

  const withParents = (elements: Iterable<PDFRef>): Set<PDFRef> => {
    const found = new Set<PDFRef>()
    for (const element of elements) {
      let ref: PDFRef | undefined = element
      while (ref !== undefined && !found.has(ref)) {
        found.add(ref)
        ref = parents.get(ref)
      }
    }
    return found
  }
  // Such as an empty cell, without which a table's columns would be off. Not one with words, which
  // may well be about a page that is gone, as nothing says which page it belongs to.
  const filled = withParents(pagesOf.keys())
  const hasWords = (ref: PDFRef): boolean => {
    const element = context.lookup(ref)
    return element instanceof PDFDict && words.some((key) => element.has(name(key)))
  }
  const isEmpty = (ref: PDFRef) => parents.has(ref) && !filled.has(ref) && !hasWords(ref)

  /** The classes of an element, which lead to the document's list of looks, fonts among them. */
  const classesOf = (ref: PDFRef): PDFName[] => {
    const element = context.lookup(ref)
    const found = element instanceof PDFDict ? element.lookup(name("C")) : undefined
    const values = found instanceof PDFArray ? found.asArray() : [found]
    return values.map((value) => context.lookup(value)).filter((value) => value instanceof PDFName)
  }
  const classes = root.lookup(name("ClassMap"))
  const classesOfEmpty = [...parents.keys()].filter(isEmpty).flatMap(classesOf)

  // Which elements the pieces of a page belong to.
  const pieces = new Map(
    entriesOf(root.lookupMaybe(name("ParentTree"), PDFDict), "Nums").flatMap(([key, value]) =>
      key instanceof PDFNumber ? [[key.asNumber(), value] as const] : [],
    ),
  )
  const elementsIn = (value: PDFObject): PDFRef[] => {
    const found = context.lookup(value)
    const refs = found instanceof PDFArray ? found.asArray() : [value]
    return refs.filter((ref) => ref instanceof PDFRef)
  }
  const piecesOn = new Map<PDFRef, Set<number>>()
  pieces.forEach((value, key) =>
    collect(pagesOf, new Set(elementsIn(value))).forEach((page) => add(piecesOn, page, key)),
  )
  const ids = entriesOf(root.lookupMaybe(name("IDTree"), PDFDict), "Names")

  return {
    edit: (edit, pages) => {
      const kept = withParents(collect(elementsOn, pages))
      const isGone = (ref: PDFRef) => parents.has(ref) && !kept.has(ref) && !isEmpty(ref)
      if (kept.size === 0) return { isGone }

      const isKept = (kid: PDFObject, own: PDFRef | undefined): boolean => {
        const { page, element, object } = read(kid, own)
        if (element !== undefined) return !isGone(element)
        return (
          page !== undefined && edit.keeps(page) && (object === undefined || !edit.isCut(object))
        )
      }
      kept.forEach((ref) => {
        const element = context.lookup(ref, PDFDict)
        const own = refOf(element.get(name("Pg")))
        const kids = kidsOf(element)
        const rest = kids.filter((kid) => isKept(kid, own))
        if (rest.length === kids.length) return
        const copy = edit.copy(element)
        copy.set(name("K"), context.obj(rest))
        edit.change(ref, copy)
      })

      const copy = edit.copy(root)
      const top = kidsOf(root).filter((kid) => isKept(kid, undefined))
      copy.set(name("K"), context.obj(top))
      const keys = [...collect(piecesOn, pages)].toSorted((a, b) => a - b)
      const keep = (value: PDFObject): PDFObject => {
        const found = context.lookup(value)
        if (!(found instanceof PDFArray)) return value
        const left = found
          .asArray()
          .map((ref) => (ref instanceof PDFRef && !isGone(ref) ? ref : PDFNull))
        return context.obj(left)
      }
      const left = keys.flatMap((key): [PDFObject, PDFObject][] => {
        const value = pieces.get(key)
        if (value === undefined || (value instanceof PDFRef && isGone(value))) return []
        return [[PDFNumber.of(key), keep(value)]]
      })
      copy.set(name("ParentTree"), treeOf(context, "Nums", left))
      if (ids.length > 0) {
        const named = ids.filter(([, ref]) => !(ref instanceof PDFRef && isGone(ref)))
        copy.set(name("IDTree"), treeOf(context, "Names", named))
      }
      if (classes instanceof PDFDict) {
        const used = new Set([...classesOfEmpty, ...[...kept].flatMap(classesOf)])
        const list = edit.copy(classes)
        classes.keys().forEach((key) => {
          if (!used.has(key)) list.delete(key)
        })
        copy.set(name("ClassMap"), list)
      }
      edit.change(rootRef, copy)
      return { root: rootRef, isGone }
    },
  }
}
