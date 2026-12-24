import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ConverterMessages>({
  slug: "heic-to-png",
  messages: {
    en: {
      title: "HEIC to PNG",
      description:
        "Convert HEIC photos from your iPhone to PNGs that lose nothing when you edit them.",
      activeDescription:
        "Each photo becomes a PNG as soon as you add it. Expect files several times larger, with at most 8 bits for each color.",
      privacy: {
        label: "Your photos stay on this device.",
        explanation:
          "Your browser converts the photos on this device. Trusty Toolkit never receives them. The PNGs leave out where, when and with which camera a photo was taken. Closing or reloading this page clears the list. Your originals and any PNGs you downloaded stay on your device.",
      },
      files: {
        label: "HEIC photos",
        choose: "Choose HEIC photos",
        prompt: "or drop HEIC or HEIF files here",
        add: "Add more photos",
        single: "1 photo",
        multiple: "{count} photos",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a photo with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a HEIC photo.",
        already: "{file} is already a PNG. Change the end of its name to .png to use it.",
        animated: "{file} is a moving picture. A PNG can only hold a still one.",
        damaged: "{file} is damaged, or uses a kind of HEIC that can't be read here.",
        size: "{file} is too big for this device.",
        unread: "{file} can't be read. Try to add it again.",
        failed: "{file} couldn't be converted. Check your connection, then add it again.",
      },
      neighbors: {
        newTab: "opens in a new tab",
        jpeg: {
          text: "{file} is a JPG, not a HEIC photo. <link>JPG to PNG</link> converts it.",
          tool: "jpg-to-png",
        },
        png: { text: "{file} is already a PNG, so there is nothing to convert." },
        webp: {
          text: "{file} is a WebP image. <link>WebP to PNG</link> converts it.",
          tool: "webp-to-png",
        },
      },
      unsupported:
        "This browser can't convert {file}, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      losses: {
        details:
          "The PNGs don't have the date, location and camera details of your photos. They stay in the originals.",
        several: "A file holds more than one picture. Each became a PNG of its own.",
        hdr: "A photo was made for HDR screens. It may look duller as a PNG.",
        colors: "{file} states its colors in a way that can't be kept. Its PNG may look different.",
      },
      converting: "Converting",
      convertingFile: "Converting {file}",
      waiting: "Waiting",
      done: "Your PNG is ready.",
      allDone: "{count} PNGs are ready.",
      download: "Download PNG",
      downloadFile: "Download {file}",
      downloadAll: "Download all as ZIP",
      packing: "Putting your PNGs in a ZIP…",
      unpacked: "The PNGs couldn't be put in a ZIP. Download them one by one instead.",
      archive: "png-photos",
    },
  },
})
