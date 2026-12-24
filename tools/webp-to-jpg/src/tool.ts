import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ConverterMessages>({
  slug: "webp-to-jpg",
  messages: {
    en: {
      title: "WebP to JPG",
      description: "Convert WebP images to JPGs that open in any app or website.",
      activeDescription: "Each image becomes a JPG as soon as you add it.",
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser converts the images on this device. Trusty Toolkit never receives them. Closing or reloading this page clears the list. Your originals and any JPGs you downloaded stay on your device.",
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
        animated: "{file} is animated. A JPG can only hold a still image.",
        damaged: "{file} is damaged.",
        size: "{file} is too big for this device.",
        unread: "{file} can't be read. Try to add it again.",
        failed: "{file} couldn't be converted. Check your connection, then add it again.",
      },
      neighbors: {
        newTab: "opens in a new tab",
        misnamed: "Its name should end in .{right}, not .{wrong}.",
        jpeg: { text: "{file} is already a JPG, so there is nothing to convert." },
        png: {
          text: "{file} is a PNG. <link>PNG to JPG</link> converts it.",
          tool: "png-to-jpg",
        },
        heic: {
          text: "{file} is a HEIC photo. <link>HEIC to JPG</link> converts it.",
          tool: "heic-to-jpg",
        },
        avif: { text: "{file} is an AVIF image, which this page can't use." },
        gif: { text: "{file} is a GIF, which this page can't use." },
        svg: { text: "{file} is an SVG drawing, which this page can't use." },
        pdf: {
          text: "{file} is a PDF. <link>PDF to JPG</link> makes pictures of its pages.",
          tool: "pdf-to-jpg",
        },
        text: { text: "{file} is text, not a picture." },
      },
      unsupported:
        "This browser can't convert {file}, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      losses: {
        transparency:
          "An image has see-through areas. They are white now, as JPGs can't have them.",
        details:
          "An image has hidden details, such as a date or location. They aren't copied to the JPG.",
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
