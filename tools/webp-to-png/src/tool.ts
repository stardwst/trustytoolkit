import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ConverterMessages>({
  slug: "webp-to-png",
  messages: {
    en: {
      title: "WebP to PNG",
      description: "Convert WebP images to PNG with every pixel and transparency kept.",
      activeDescription: "Each image becomes a PNG as soon as you add it.",
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser converts the images on this device. Trusty Toolkit never receives them. Closing or reloading this page clears the list. Your originals and any PNGs you downloaded stay on your device.",
      },
      files: {
        label: "WebP images",
        choose: "Choose WebP images",
        prompt: "or drop WebP files here",
        add: "Add more images",
        single: "1 image",
        multiple: "{count} images",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has an image with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a WebP image.",
        already: "{file} is already a PNG. Change the end of its name to .png to use it.",
        animated: "{file} is animated. A PNG can only hold a still image.",
        damaged: "{file} is damaged.",
        size: "{file} is too big for this device.",
        unread: "{file} can't be read. Try to add it again.",
        failed: "{file} couldn't be converted. Check your connection, then add it again.",
      },
      unsupported:
        "This browser can't convert {file}, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      losses: {
        details:
          "An image has hidden details, such as a date or location. They aren't copied to the PNG.",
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
      archive: "png-images",
    },
  },
})
