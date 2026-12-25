import type { ImagesToPdfMessages } from "@trustytoolkit/image/pdf/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ImagesToPdfMessages>({
  slug: "png-to-pdf",
  messages: {
    en: {
      title: "PNG to PDF",
      description:
        "Turn PNG screenshots, scans and graphics into one PDF, as sharp as the originals.",
      activeDescription: "Each PNG gets a page. Arrange them in the order you want.",
      about: {
        text: "Hand in screenshots, receipts or scanned pages as one document. Letters and thin lines stay as crisp as in the PNGs, since nothing is blurred to save space, so the PDF is about as large as the PNGs together. If some of your pages are photos in JPG or WebP, <link>JPG to PDF</link> takes all three at once.",
        tool: "jpg-to-pdf",
      },
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser reads the PNGs and makes the PDF on this device. Trusty Toolkit never receives them. Notes saved in a PNG, such as the program it was made with, are left out of the PDF. Closing or reloading this page clears the list. Your originals and any PDFs you downloaded stay on your device.",
      },
      files: {
        label: "PNG images",
        choose: "Choose PNG images",
        prompt: "or drop PNG files here",
        add: "Add more PNG images",
        single: "1 image",
        multiple: "{count} images",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has an image with the same name and size as {file}. To add both, rename one.",
        order: {
          up: "Move {file} up",
          down: "Move {file} down",
          moved: "{file} is now number {position} of {count}.",
        },
      },
      problems: {
        format: "{file} isn't a PNG image.",
        damaged: "{file} is damaged.",
        size: "{file} is too big. It has more than 100 million pixels.",
        blocked:
          "This browser blocks pages from reading images, so {file} can't be put into a PDF. Allow canvas access for this site, or use another browser.",
        unsupported:
          "This browser is too old to work on images, so {file} can't be put into a PDF. Update it, or use another one.",
        unread: "{file} can't be read. Try to add it again.",
      },
      neighbors: {
        newTab: "opens in a new tab",
        misnamed: "Its name should end in .{right}, not .{wrong}.",
        jpeg: {
          text: "{file} is a JPG. <link>JPG to PDF</link> can put it into one PDF with your PNGs.",
          tool: "jpg-to-pdf",
        },
        webp: {
          text: "{file} is a WebP image. <link>JPG to PDF</link> can put it into one PDF with your PNGs.",
          tool: "jpg-to-pdf",
        },
        heic: {
          text: "{file} is a HEIC photo. Turn it into a PNG with <link>HEIC to PNG</link>, then add that here.",
          tool: "heic-to-png",
        },
        avif: { text: "{file} is an AVIF image, which this page can't use." },
        gif: { text: "{file} is a GIF, which this page can't use." },
        svg: { text: "{file} is an SVG drawing, which this page can't use." },
        pdf: {
          text: "{file} is already a PDF. <link>Merge PDF</link> puts several into one.",
          tool: "merge-pdf",
        },
        text: { text: "{file} is text, not a picture." },
      },
      notices: {
        clear: "See-through parts of an image are white in the PDF, as paper is.",
        animated: "{file} is animated. Its page shows a still picture.",
        hdr: "{file} was made for HDR screens. It may look duller in the PDF.",
      },
      checking: "Checking your PNGs…",
      paper: {
        label: "Page size",
        fit: "Same shape as the image",
        a4: "A4",
        letter: "US Letter",
      },
      direction: {
        label: "Orientation",
        auto: "To suit each image",
        portrait: "Portrait",
        landscape: "Landscape",
      },
      margin: "Leave a white margin",
      convert: "Create PDF",
      converting: "Creating the PDF",
      done: "Your PDF is ready.",
      renewed: "{file} is damaged, so its picture was saved anew. It may look a little different.",
      adjusted:
        "This browser fits the colors of {file} to your screen, so they may be a little off in the PDF.",
      download: "Download",
      retry: "Try again",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      unsupported:
        "The PDF couldn't be created, as this browser lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      failed: "The PDF couldn't be created. The images may be too big for this device. Try again.",
    },
  },
})
