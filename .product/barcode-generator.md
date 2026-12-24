# Barcode Generator

Turns a number or a text into a barcode that scans, as a PNG or SVG file, in the browser, at
`/barcode-generator`.

## Problem

Someone needs a barcode for a product, a shelf, a parcel or a badge, and doesn't know which kind or how
large. Many sites make one that looks right and doesn't scan: the white around it is cut off, the bars are
blurred, or the last digit is wrong. Others ask for an account or put their own name on it.

## Behavior

### Types

- **Code 128** for any text, **EAN-13**, **UPC-A** and **EAN-8** for products, **Code 39** for older
  scanners, and **ITF-14** for boxes. It starts with Code 128.
- A line under the field says what each type takes, that numbers of products come from GS1, and what the
  page can't make: a GS1-128, a UPC-E, the small barcode beside that of a magazine or book, and a check
  character for Code 39.
- The page links to the QR Code Generator, and that one back.

### Making a Barcode

- The barcode appears as people type. It holds exactly what they typed.
- Numbers for products and boxes may have spaces or hyphens, as they are often printed, and digits as
  other languages write them.
- The preview gives each bar whole pixels of the screen where there is room. Where a bar would get narrower
  than two pixels of the page, it says to scan the file or a print instead.
- Their last digit is there to catch typos. People can leave it out, and the page adds it and says which
  it is. If they type it and it doesn't fit the others, there is no barcode, and the page says which digit
  would fit.
- Invisible signs that come along when text is copied are left out, as no barcode can hold them.
- Code 39 has no small letters, so the page makes them capitals and says so.
- Code 128 writes digits in pairs where that makes the barcode shorter.
- The text stands under the bars, as people type it in when a scanner fails. It can be left out.

### Advice

- If a whole number of a product or a box is typed for another type, the page names the right one. If it
  could also be the start of a longer number, the page says what decides it: twelve digits for an EAN-13
  are a UPC-A only if the last of them is already the check digit.
- If the EAN-13 of a product is typed as the number of a box, the page says how to make one from it.
- A text that begins with `(01)` or `(00)` is pointed out, as it usually belongs in a GS1-128.
- A space at the start or the end of a text is pointed out, as scanners read it too.
- The page says how wide the barcode has to be in print. A text whose barcode gets wider than 10 cm is
  pointed out, as many scanners can't take in more at once.
- For an ITF-14, that is the size on a label. The page says that printing straight on corrugated board needs
  a larger one, with a heavier frame.
- Advice waits for a pause in typing. A screen reader hears the size then too.

### Downloads

- Both files have the white on each side that the standards ask for, and are black on white.
- The **SVG** has the usual size for print: 37.3 mm wide for an EAN-13.
- The **PNG** has 2, 4 or 8 pixels for the narrowest bar, and the page shows how large that makes the
  picture. All bars are whole pixels, so none gets blurred. The file says how large to print it, which many
  programs follow.
- The wide bars of an ITF-14 are 2.5 times as wide as the narrow ones. That is what
  [GS1 aims for](https://support.gs1nz.org/hc/en-us/articles/360039815091-ITF-14-Barcode-Specifications),
  and it takes 2.25 to 3, so ink that spreads a little in print does no harm.
- The text in them is drawn as lines, so it looks the same without any font.
- The files are always called `barcode`, and nothing in them but the barcode says what it holds.

### When Something Is Wrong

- The page names the letters that a type can't have, or says how much fits: 80 letters for Code 128 and 40
  for Code 39. It has its own words for a tab, which can't be seen and comes from two cells of a table, and
  for a book's number with the 2 or 5 digits of the small barcode beside it.
- If the browser is too old to make a PNG, the page says that and still offers the SVG.

### Privacy

- What people type never leaves the device, and what the page asks the server for is the same whatever is
  typed. Nothing is saved: closing or reloading the page clears it, also for somebody who comes back to it.
- The browser's spelling check and writing suggestions are off, as some browsers send what is typed away for
  them.

## Limits

- The page can't give out numbers. To sell in shops, people need their own from GS1, and the page says so.
- It doesn't know whether a number belongs to a product.
- A right last digit doesn't prove that a number is right: it catches each single wrong digit, but not
  every pair that changed places.
- Whether a print scans also depends on the printer, the paper and the scanner. Try one before printing
  many.
- Anyone who resizes the PNG can blur its bars. The SVG stays sharp.

## Out of Scope

- **GS1-128**, the kind on pallets with dates and batch numbers. It has fields and rules of its own.
- **Codes within Code 128 for keys such as Tab and Enter.** They can't be typed into a field.
- **UPC-E**, the short form of some UPC-A numbers, and **the check character of Code 39**, which few scanners
  are set up to expect.
- **The two or five extra digits beside the EAN of a magazine or book.**
- **Many barcodes at once, sheets of labels, and reading barcodes.** They are jobs of their own.
- **Colors.** Scanners see with red light, so many colors that look fine don't scan.
