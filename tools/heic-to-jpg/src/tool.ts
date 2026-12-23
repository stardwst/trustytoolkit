import type { ConverterMessages } from "@trustytoolkit/image/converter/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<ConverterMessages>({
  slug: "heic-to-jpg",
  messages: {
    en: {
      title: "HEIC to JPG",
      description: "Convert HEIC photos from your iPhone to JPGs that open anywhere.",
      activeDescription: "Each photo becomes a JPG as soon as you add it.",
      privacy: {
        label: "Your photos stay on this device.",
        explanation:
          "Your browser converts the photos on this device. Trusty Toolkit never receives them. Closing or reloading this page clears the list. Your originals and any JPGs you downloaded stay on your device.",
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
        already: "{file} is already a JPG. Change the end of its name to .jpg to use it.",
        animated: "{file} is a moving picture. A JPG can only hold a still one.",
        damaged: "{file} is damaged, or uses a kind of HEIC that can't be read here.",
        size: "{file} is too big for this device.",
        unread: "{file} can't be read. Try to add it again.",
        failed: "{file} couldn't be converted. Check your connection, then add it again.",
      },
      unsupported:
        "This browser can't convert {file}, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      losses: {
        transparency: "A photo has see-through areas. They are white now, as JPGs can't have them.",
        several: "A file holds more than one picture. Each became a JPG of its own.",
        hdr: "A photo was made for HDR screens. It may look duller as a JPG.",
        colors: "{file} states its colors in a way that can't be kept. Its JPG may look different.",
        unkept:
          "The date, location and camera details in {file} are too large to keep. Its JPG doesn't have them.",
      },
      keepDetails: "Keep the date, location and camera details in the JPGs",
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
      archive: "jpg-photos",
    },
  },
})
