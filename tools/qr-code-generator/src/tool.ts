import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "qr-code-generator",
  messages: {
    en: {
      title: "QR Code Generator",
      description: "Turn a link or text into a QR code that never expires, as a PNG or SVG file.",
      privacy: {
        label: "Your text stays on this device.",
        explanation:
          "Your browser makes the code on this device. Trusty Toolkit never receives your text and doesn't save it. The code holds exactly what you typed: it leads through no address of ours, so nobody counts who scans it, and it works for as long as your link does. Leaving or reloading this page clears the text.",
      },
      text: "Link or text",
      placeholder: "https://example.com",
      hint: "Up to {limit} letters at this level. Digits take less room, and accents, emoji and most other alphabets take more.",
      long: "This is too long for a code at this level. It takes the room of {used} letters, and {limit} fit. Shorten it, or choose a lower error correction.",
      longest:
        "This is too long for a QR code. It takes the room of {used} letters, and {limit} fit at most. Shorten it.",
      level: {
        label: "Error correction",
        L: "Low ({share})",
        M: "Medium ({share})",
        Q: "High ({share})",
        H: "Highest ({share})",
        hint: "How much of the code can be damaged and still scan. More takes smaller squares.",
      },
      pixels: {
        label: "PNG size",
        small: "Small, {pixels} pixels",
        medium: "Medium, {pixels} pixels",
        large: "Large, {pixels} pixels",
        hint: "For large prints, take the SVG. It stays sharp at any size.",
      },
      code: "QR code of your text",
      empty: "Your code appears here as you type.",
      none: "There is no code, as the text is too long.",
      about: "{size} × {size} squares. In print, make it at least {metric} ({imperial}) wide.",
      scheme:
        "If this is a link, put https:// in front of it. Without that, many phones show it as text and don't open it.",
      edges:
        "There is a space or a line break around the link, and the code holds that too. Remove it, as some phones don't open the link otherwise.",
      hidden:
        "There is an invisible character in or around the link, and the code holds that too, so it may lead to a page that doesn't exist. Type the link by hand, or copy it from the browser's address bar.",
      broken:
        "There is a space or a line break inside the link, and the code holds that too. If all of this is one link, remove it.",
      dense:
        "So much text makes many small squares, which some cameras can't read. Shorten it, or show the code large.",
      barcode: "For the number of a product or a box, use the <link>Barcode Generator</link>.",
      newTab: "opens in a new tab",
      png: "Download PNG",
      svg: "Download SVG",
      unsupported:
        "This browser is too old to make a PNG. Download the SVG, or update the browser.",
      failed: "The PNG couldn't be made. Try again, or download the SVG.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
