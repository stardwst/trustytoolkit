import {
  PDFArray,
  PDFDict,
  PDFInvalidObject,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from "@cantoo/pdf-lib"

import { refsIn } from "./edit.ts"

/** No PDF has more objects, so a higher number is a flaw. */
const highestNumber = 8_388_607

/** The object that has a number, and the highest generation where several do. */
export const latestIn = (context: PDFContext): ReadonlyMap<number, PDFRef> => {
  const latest = new Map<number, PDFRef>()
  context.enumerateIndirectObjects().forEach(([ref]) => {
    const other = latest.get(ref.objectNumber)
    if (other === undefined || other.generationNumber < ref.generationNumber) {
      latest.set(ref.objectNumber, ref)
    }
  })
  return latest
}

/**
 * Some programs get the generation in a reference wrong. Readers then take the object that has the
 * number, so such a reference is made to say its generation before anything follows it. One that
 * leads to no object goes on doing so, whatever is added to the document.
 */
export const repairReferences = (context: PDFContext): void => {
  const objects = context.enumerateIndirectObjects()
  const latest = latestIn(context)
  const meant = (value: PDFObject): PDFRef | undefined =>
    value instanceof PDFRef && context.lookup(value) === undefined
      ? latest.get(value.objectNumber)
      : undefined

  /** pdf-lib gives a new object the next number, also if something leads there and finds nothing. */
  const reserve = ({ objectNumber }: PDFRef): void => {
    if (objectNumber > highestNumber) return
    context.largestObjectNumber = Math.max(context.largestObjectNumber, objectNumber)
  }

  const open: PDFObject[] = objects.map(([, object]) => object)
  while (open.length > 0) {
    const object = open.pop()
    if (object instanceof PDFRef) reserve(object)
    else if (object instanceof PDFInvalidObject) refsIn(object).forEach(reserve)
    else if (object instanceof PDFStream) open.push(object.dict)
    else if (object instanceof PDFDict) {
      object.entries().forEach(([key, value]) => {
        const ref = meant(value)
        if (ref !== undefined) object.set(key, ref)
        else open.push(value)
      })
    } else if (object instanceof PDFArray) {
      object.asArray().forEach((value, index) => {
        const ref = meant(value)
        if (ref !== undefined) object.set(index, ref)
        else open.push(value)
      })
    }
  }

  const { trailerInfo } = context
  trailerInfo.Root = (trailerInfo.Root && meant(trailerInfo.Root)) ?? trailerInfo.Root
  trailerInfo.Info = (trailerInfo.Info && meant(trailerInfo.Info)) ?? trailerInfo.Info
}
