import type { CompressorMessages } from "@trustytoolkit/image/compressor/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<CompressorMessages>({
  slug: "compress-png",
  messages: {
    en: {
      title: "Compress PNG",
      description:
        "Make PNG files smaller with their transparency kept, looking the same or with fewer colors.",
      activeDescription: "Keep all that can be seen, or save much more with fewer colors.",
      about: {
        text: "Lossless packs the same picture more tightly: all you can see stays, and only colors hidden under fully see-through parts may change. Screenshots, logos and drawings get much smaller with 256 colors, which rarely shows. Photos saved as PNG stay large either way, and are better off with <link>PNG to JPG</link>.",
        tool: "png-to-jpg",
      },
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser compresses the PNGs on this device. Trusty Toolkit never receives them. The new files leave out notes, such as the program an image was made with. Closing or reloading this page clears the list. Your originals and any PNGs you downloaded stay on your device.",
      },
      files: {
        label: "PNG images",
        choose: "Choose PNG images",
        prompt: "or drop PNG files here",
        add: "Add another PNG",
        single: "1 image",
        multiple: "{count} images",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a file with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a PNG.",
        animated: "{file} is animated. Only still PNGs can be compressed here.",
        damaged: "{file} is damaged, or too big for this device.",
        blocked:
          "This browser blocks pages from reading images, so {file} can't be compressed. Allow canvas access for this site, or use another browser.",
        unsupported:
          "This browser is too old to work on images, so {file} can't be compressed. Update it, or use another one.",
        unread: "{file} can't be read. Try to add it again.",
      },
      neighbors: {
        newTab: "opens in a new tab",
        misnamed: "Its name should end in .{right}, not .{wrong}.",
        jpeg: {
          text: "{file} is a JPG. <link>Compress JPG</link> makes it smaller.",
          tool: "compress-jpg",
        },
        webp: {
          text: "{file} is a WebP image. <link>Compress Image</link> makes it smaller.",
          tool: "compress-image",
        },
        heic: {
          text: "{file} is a HEIC photo, and would only get larger as a PNG. <link>HEIC to JPG</link> makes a JPG of it.",
          tool: "heic-to-jpg",
        },
        avif: { text: "{file} is an AVIF image, which this page can't use." },
        gif: { text: "{file} is a GIF, which this page can't use." },
        svg: { text: "{file} is an SVG drawing, which this page can't use." },
        pdf: {
          text: "{file} is a PDF. <link>Compress PDF</link> makes it smaller.",
          tool: "compress-pdf",
        },
        text: { text: "{file} is text, not a picture." },
      },
      strength: {
        label: "Compression",
        light: { label: "Lossless", hint: "Keeps all you can see" },
        balanced: { label: "Balanced", hint: "Up to 256 colors" },
        strong: { label: "Strong", hint: "Down to 128 colors" },
        limit: { label: "Size limit", hint: "Fits an upload limit" },
      },
      limit: {
        label: "Largest size for each image, in KB",
        hint: "1 MB is 1000 KB. If fewer colors aren't enough, the image also gets fewer pixels.",
        error: "Enter a whole number from 1 to 100000.",
      },
      turned: "Turned upright, now {size}",
      exact: "Everything you can see is kept",
      crowded: "Everything you can see is kept, as an image this large can't get fewer colors",
      mended: "It was slightly damaged, so it was written anew: {size}",
      losses: {
        hdr: "It was made for HDR screens, and may look duller now",
        colors: "Its strongest colors may be weaker now",
      },
      compress: "Compress PNGs",
      checking: "Checking your PNGs…",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      compressing: "Compressing",
      result: "Now {size}, {percent} smaller",
      same: "Already as small as it gets at this setting",
      under: "Already under the limit: {size}",
      shrunk: "{dimensions} pixels, to fit the limit",
      over: "Couldn't get under the limit. This is the smallest: {size}",
      failures: {
        unread: "Couldn't be compressed, as the file can't be read. Remove it and add it again.",
        changed: "Couldn't be compressed, as the file has changed. Remove it and add it again.",
        blocked:
          "Couldn't be compressed, as this browser blocks pages from reading images. Allow canvas access for this site, or use another browser.",
        metadata:
          "Couldn't be compressed. The notes in the file, such as where it was taken, can't be taken out, so it isn't handed back.",
        load: "Couldn't be compressed, as part of the page didn't load. Check your connection and try again.",
        unsupported:
          "Couldn't be compressed, as this browser lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
        device: "Couldn't be compressed. It is damaged, or too big for this device.",
      },
      done: "Your PNGs are ready.",
      doneSingle: "Your PNG is ready.",
      failed: "Some images couldn't be compressed. Each of them says why.",
      download: "Download",
      downloadFile: "Download {file}",
      downloadAll: "Download all as ZIP",
      archive: "compressed-pngs",
    },
  },
})
