import {
  PDFArray,
  PDFDict,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from "@cantoo/pdf-lib"

/**
 * Some programs get the generation in a reference wrong. Readers then take the object that has the
 * number, so such a reference is made to say its generation before anything follows it.
 */
export const repairReferences = (context: PDFContext): void => {
  const objects = context.enumerateIndirectObjects()
  // The highest generation of each number, which comes to be listed last.
  const latest = new Map<number, PDFRef>()
  objects.forEach(([ref]) => {
    const other = latest.get(ref.objectNumber)
    if (other === undefined || other.generationNumber < ref.generationNumber) {
      latest.set(ref.objectNumber, ref)
    }
  })
  const meant = (value: PDFObject): PDFRef | undefined =>
    value instanceof PDFRef && context.lookup(value) === undefined
      ? latest.get(value.objectNumber)
      : undefined

  const open: PDFObject[] = objects.map(([, object]) => object)
  while (open.length > 0) {
    const object = open.pop()
    if (object instanceof PDFStream) open.push(object.dict)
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
