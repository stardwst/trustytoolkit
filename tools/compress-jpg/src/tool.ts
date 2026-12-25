import type { CompressorMessages } from "@trustytoolkit/image/compressor/messages"
import { defineTool } from "@trustytoolkit/utils/tool"

export default defineTool<CompressorMessages>({
  slug: "compress-jpg",
  messages: {
    en: {
      title: "Compress JPG",
      description:
        "Make JPG and JPEG photos smaller in file size, or get them under a limit such as 200 KB.",
      activeDescription: "Choose how much quality to trade, or the size a form allows.",
      about: {
        text: "Email, job portals and official forms stop at a few MB, or at 200 KB. Choose the size limit if they name a number, and Light if you'll print or edit the photo. Each time a JPG is saved it loses a little, so start from the original. Screenshots with text blur as JPGs. Keep those as PNGs, for <link>Compress PNG</link>.",
        tool: "compress-png",
      },
      privacy: {
        label: "Your photos stay on this device.",
        explanation:
          "Your browser compresses the photos on this device. Trusty Toolkit never receives them. The new JPGs leave out where, when and with which camera a photo was taken. Closing or reloading this page clears the list. Your originals and any JPGs you downloaded stay on your device.",
      },
      files: {
        label: "JPG photos",
        choose: "Choose JPG photos",
        prompt: "or drop JPG files here",
        add: "Add another JPG",
        single: "1 photo",
        multiple: "{count} photos",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a file with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a JPG.",
        animated: "{file} is animated. Only still photos can be compressed here.",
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
        png: {
          text: "{file} is a PNG. <link>Compress PNG</link> makes it smaller.",
          tool: "compress-png",
        },
        webp: {
          text: "{file} is a WebP image. <link>Compress Image</link> makes it smaller.",
          tool: "compress-image",
        },
        heic: {
          text: "{file} is a HEIC photo. Turn it into a JPG with <link>HEIC to JPG</link>, then add that here.",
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
        light: { label: "Light", hint: "Looks the same" },
        balanced: { label: "Balanced", hint: "Colored edges get softer" },
        strong: { label: "Strong", hint: "Smallest, blur may show" },
        limit: { label: "Size limit", hint: "Fits an upload limit" },
      },
      limit: {
        label: "Largest size for each photo, in KB",
        hint: "1 MB is 1000 KB. If lower quality isn't enough, the photo also gets fewer pixels.",
        error: "Enter a whole number from 1 to 100000.",
      },
      compress: "Compress JPGs",
      checking: "Checking your JPGs…",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      compressing: "Compressing",
      result: "Now {size}, {percent} smaller",
      same: "Already as small as it gets at this setting",
      under: "Already under the limit: {size}",
      shrunk: "{dimensions} pixels, to fit the limit",
      renewed: "The file was damaged, so the photo was saved anew. Now {size}",
      dimmed:
        "A photo had extra brightness for HDR screens. It can look less bright on those screens now.",
      losses: {
        colors: "Its strongest colors may be weaker now",
        screen: "This browser fits its colors to your screen, so they may be a little off now",
      },
      over: "Couldn't get under the limit. This is the smallest: {size}",
      failures: {
        unread: "Couldn't be compressed, as the file can't be read. Remove it and add it again.",
        changed: "Couldn't be compressed, as the file has changed. Remove it and add it again.",
        blocked:
          "Couldn't be compressed, as this browser blocks pages from reading images. Allow canvas access for this site, or use another browser.",
        metadata:
          "This file is damaged, so its hidden notes can't be taken out safely. It isn't handed back.",
        load: "Couldn't be compressed, as part of the page didn't load. Check your connection and try again.",
        unsupported:
          "Couldn't be compressed, as this browser lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
        device: "Couldn't be compressed. It may be too big for this device.",
      },
      done: "Your JPGs are ready.",
      doneSingle: "Your JPG is ready.",
      failed: "Some photos couldn't be compressed. Each of them says why.",
      download: "Download",
      downloadFile: "Download {file}",
      downloadAll: "Download all as ZIP",
      archive: "compressed-jpgs",
    },
  },
})
