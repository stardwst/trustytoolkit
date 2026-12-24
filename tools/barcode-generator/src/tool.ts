import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "barcode-generator",
  messages: {
    en: {
      title: "Barcode Generator",
      description:
        "Make EAN, UPC, ITF-14, Code 128 and Code 39 barcodes that scan, as a PNG or SVG file.",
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
        code128:
          "Letters without accents, digits and signs. This isn't GS1-128, which some shipping labels need.",
        ean13:
          "12 digits, or 13 with the check digit. It has to come from GS1: one you make up can belong to another product. The 2 or 5 extra digits of magazines and books can't be added here.",
        upca: "11 digits, or 12 with the check digit. It has to come from GS1: one you make up can belong to another product. The short UPC-E isn't available here.",
        ean8: "7 digits, or 8 with the check digit. It has to come from GS1: one you make up can belong to another product.",
        code39:
          "Letters without accents, digits, spaces and - . $ / + %. No check character is added, so type yours if you need one.",
        itf14:
          "13 digits, or 14 with the check digit. The first says how the box is packed, and the others are the number of the product in it.",
      },
      errors: {
        letters: "This can't be in {name}: {letters}",
        tab: "There is a tab in this, as between two cells of a table, and {name} can't hold one. Put a space there, or take one cell at a time.",
        extra:
          "The last {digits} digits seem to be the small extra barcode of a magazine or book, which isn't available here. Leave them out to make the main one.",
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
      code: "{name} barcode {text}",
      empty: "Your barcode appears here as you type.",
      short: "{used} of {least} digits so far.",
      none: "There is no barcode yet.",
      preview: "Scan the file or a print, not this preview. There isn't enough room for it here.",
      about: "In print, make it at least {metric} ({imperial}) wide, with the white around it.",
      board:
        "That is for a printed label. Printed straight on corrugated board, it has to be larger, with a heavier frame.",
      added: "The check digit {digit} was added at the end.",
      better: "If this is the number of a product, choose {name}.",
      unfinished: "If the last of these {count} digits is already the check digit, choose {name}.",
      box: "If this is the number of a box, choose {name}.",
      boxed:
        "If this is the EAN-13 of a product, make the number of a box from it: put a digit from 1 to 8 in front and leave out the last one.",
      gs1: "This looks like the text of a GS1-128, which isn't available here. A scanner that expects one won't take this Code 128.",
      capitals: "Code 39 only has capital letters, so yours were changed.",
      edges:
        "There is a space at the start or the end, and scanners will read that too. Remove it if it isn't meant to be there.",
      wide: "This makes a long barcode, which many scanners can't take in at once. Shorten the text, or make a QR code.",
      qr: "For a link that phones open, use the <link>QR Code Generator</link>.",
      newTab: "opens in a new tab",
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
