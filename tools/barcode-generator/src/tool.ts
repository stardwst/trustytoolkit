import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "barcode-generator",
  messages: {
    en: {
      title: "Barcode Generator",
      description:
        "Make EAN, UPC, Code 128, Code 39 and ITF-14 barcodes that scan, as a PNG or SVG file.",
      privacy: {
        label: "What you type stays on this device.",
        explanation:
          "Your browser makes the barcode on this device. Trusty Toolkit never receives what you type and doesn't save it. Closing or reloading this page clears it.",
      },
      type: {
        label: "Type",
        code128: "Code 128, for any text",
        ean13: "EAN-13, for products",
        upca: "UPC-A, for products in the US and Canada",
        ean8: "EAN-8, for small products",
        code39: "Code 39, for older scanners",
        itf14: "ITF-14, for boxes",
      },
      names: {
        code128: "Code 128",
        ean13: "EAN-13",
        upca: "UPC-A",
        ean8: "EAN-8",
        code39: "Code 39",
        itf14: "ITF-14",
      },
      text: "Text",
      number: "Number",
      hints: {
        code128: "Letters without accents, digits and signs. The shorter, the easier it scans.",
        ean13:
          "12 digits, or 13 with the check digit. To sell in shops, you need a number of your own from GS1.",
        upca: "11 digits, or 12 with the check digit. To sell in shops, you need a number of your own from GS1.",
        ean8: "7 digits, or 8 with the check digit. To sell in shops, you need a number of your own from GS1.",
        code39: "Letters without accents, digits, spaces and - . $ / + %",
        itf14: "13 digits, or 14 with the check digit.",
      },
      errors: {
        letters: "This can't be in {name}: {letters}",
        long: "That is too long. It has {used} letters, and {most} fit.",
        digits: "That is too long. It has {used} digits, and this type takes {most}.",
        check:
          "The last digit doesn't fit the others. After these, it should be {right} and not {last}. Look for a typo.",
      },
      labelled: "Show the text under the bars",
      size: {
        label: "PNG size",
        small: "Small",
        medium: "Medium",
        large: "Large",
        pixels: "{name}, {width} × {height} pixels",
        hint: "For print, take the SVG. It has the right size, and stays sharp at any other.",
      },
      code: "Barcode {text}",
      empty: "Your barcode appears here as you type.",
      short: "{used} of {least} digits so far.",
      none: "There is no barcode yet.",
      about: "In print, make it at least {metric} ({imperial}) wide, with the white around it.",
      added: "The check digit {digit} was added at the end.",
      better: "If this is the number of a product, choose {name}. Shops can't scan another type.",
      box: "If this is the number of a box, choose {name}.",
      capitals: "Code 39 only has capital letters, so yours were changed.",
      edges:
        "There is a space at the start or the end, and scanners will read that too. Remove it if it isn't meant to be there.",
      wide: "This makes a long barcode, which many scanners can't take in at once. Shorten the text, or make a QR code.",
      png: "Download PNG",
      svg: "Download SVG",
      unsupported:
        "This browser is too old to make a PNG. Download the SVG, or use another browser.",
      failed: "The PNG couldn't be made. Try again, or download the SVG.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
