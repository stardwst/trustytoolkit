import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ConverterMessages>({
  slug: "png-to-jpg",
  messages: {
    en: {
      title: "PNG to JPG",
      description: "Convert PNG images to JPGs that any form, website or app accepts.",
      activeDescription:
        "Each image becomes a JPG as soon as you add it. Photos get much smaller, plain graphics may not.",
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser converts the images on this device. Trusty Toolkit never receives them. The JPGs leave out notes saved in a PNG, such as the program it was made with. Closing or reloading this page clears the list. Your originals and any JPGs you downloaded stay on your device.",
      },
      files: {
        label: "PNG images",
        choose: "Choose PNG images",
        prompt: "or drop PNG files here",
        add: "Add more images",
        single: "1 image",
        multiple: "{count} images",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a file with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a PNG image.",
        already: "{file} is already a JPG. Change the end of its name to .jpg to use it.",
        animated: "{file} is animated. A JPG can only hold a still image.",
        damaged: "{file} is damaged.",
        size: "{file} is too big. It has more than 100 million pixels, or more than this device can hold.",
        unread: "{file} can't be read. Try to add it again.",
        failed: "{file} couldn't be converted. Check your connection, then add it again.",
      },
      neighbors: {
        newTab: "opens in a new tab",
        jpeg: { text: "{file} is already a JPG, so there is nothing to convert." },
        webp: {
          text: "{file} is a WebP image. <link>WebP to JPG</link> converts it.",
          tool: "webp-to-jpg",
        },
        heic: {
          text: "{file} is a HEIC photo. <link>HEIC to JPG</link> converts it.",
          tool: "heic-to-jpg",
        },
      },
      unsupported:
        "This browser can't convert {file}, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      losses: {
        transparency:
          "An image has see-through areas. They are white now, as JPGs can't have them. Light drawings on them may be hard to see.",
        details:
          "An image has hidden notes, such as a date or the program it was made with. They aren't copied to the JPG.",
        hdr: "{file} was made for HDR screens. It may look duller as a JPG.",
        colors: "{file} states its colors in a way that can't be kept. Its JPG may look different.",
      },
      converting: "Converting",
      convertingFile: "Converting {file}",
      waiting: "Waiting",
      done: "Your JPG is ready.",
      allDone: "{count} JPGs are ready.",
      download: "Download JPG",
      downloadFile: "Download {file}",
      downloadAll: "Download all as ZIP",
      packing: "Putting your JPGs in a ZIP…",
      unpacked: "The JPGs couldn't be put in a ZIP. Download them one by one instead.",
      archive: "jpg-images",
    },
  },
})
