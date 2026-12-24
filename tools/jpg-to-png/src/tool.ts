import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ConverterMessages>({
  slug: "jpg-to-png",
  messages: {
    en: {
      title: "JPG to PNG",
      description:
        "Convert JPG photos to PNGs for apps that ask for PNG, or for editing without further loss.",
      activeDescription:
        "Each photo becomes a PNG as soon as you add it. The PNG is larger, and looks no better than the JPG.",
      privacy: {
        label: "Your photos stay on this device.",
        explanation:
          "Your browser converts the photos on this device. Trusty Toolkit never receives them. The PNGs leave out where, when and with which camera a photo was taken. Closing or reloading this page clears the list. Your originals and any PNGs you downloaded stay on your device.",
      },
      files: {
        label: "JPG photos",
        choose: "Choose JPG photos",
        prompt: "or drop JPG files here",
        add: "Add more photos",
        single: "1 photo",
        multiple: "{count} photos",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a file with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a JPG photo.",
        already: "{file} is already a PNG. Change the end of its name to .png to use it.",
        animated: "{file} is animated. A PNG can only hold a still image.",
        damaged: "{file} is damaged.",
        kind: "{file} is a rare kind of JPG, such as one made for printing, which can't be read here.",
        size: "{file} is too big. It has more than 100 million pixels, or more than this device can hold.",
        unread: "{file} can't be read. Try to add it again.",
        failed: "{file} couldn't be converted. Check your connection, then add it again.",
      },
      neighbors: {
        newTab: "opens in a new tab",
        png: { text: "{file} is already a PNG, so there is nothing to convert." },
        webp: {
          text: "{file} is a WebP image. <link>WebP to PNG</link> converts it.",
          tool: "webp-to-png",
        },
        heic: {
          text: "{file} is a HEIC photo. <link>HEIC to PNG</link> converts it.",
          tool: "heic-to-png",
        },
      },
      unsupported:
        "This browser can't convert {file}, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      losses: {
        details:
          "The PNGs don't have the date, location and camera details of your photos. They stay in the originals.",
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
