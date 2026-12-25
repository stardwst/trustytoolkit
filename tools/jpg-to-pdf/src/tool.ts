import type { ImagesToPdfMessages } from "@trustytoolkit/image/pdf/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ImagesToPdfMessages>({
  slug: "jpg-to-pdf",
  messages: {
    en: {
      title: "JPG to PDF",
      description: "Turn JPG, PNG and WebP images into one PDF, with an image on each page.",
      activeDescription: "Arrange the images in the order you want the pages.",
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser reads the images and makes the PDF on this device. Trusty Toolkit never receives them. The place and camera details that a phone saves in a photo are left out of the PDF. Closing or reloading this page clears the list. Your originals and any PDFs you downloaded stay on your device.",
      },
      files: {
        label: "Images",
        choose: "Choose images",
        prompt: "or drop JPG, PNG or WebP images here",
        add: "Add more images",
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
        format: "{file} isn't a JPG, PNG or WebP image.",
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
        heic: {
          text: "{file} is a HEIC photo. Turn it into a JPG with <link>HEIC to JPG</link>, then add that here.",
          tool: "heic-to-jpg",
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
      notices: { hdr: "{file} was made for HDR screens. It may look duller in the PDF." },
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
      checking: "Checking your images…",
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
