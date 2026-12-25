import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "resize-image",
  messages: {
    en: {
      title: "Resize Image",
      description: "Change the width and height of JPG, PNG and WebP images, in pixels or percent.",
      activeDescription: "Set the new size. One side is enough.",
      privacy: {
        label: "Your images stay on this device.",
        explanation:
          "Your browser resizes the images on this device. Trusty Toolkit never receives them. The new files leave out notes such as where and when a photo was taken. Closing or reloading this page clears the list. Your originals and any images you downloaded stay on your device.",
      },
      files: {
        label: "Images",
        choose: "Choose images",
        prompt: "or drop JPG, PNG or WebP files here",
        add: "Add another image",
        single: "1 image",
        multiple: "{count} images",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a file with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a JPG, PNG or WebP image.",
        animated: "{file} is animated. Only still images can be resized here.",
        damaged: "{file} is damaged, or too big for this device.",
        blocked:
          "This browser blocks pages from reading images, so {file} can't be resized. Allow canvas access for this site, or use another browser.",
        unsupported:
          "This browser is too old to work on images, so {file} can't be resized. Update it, or use another one.",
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
          text: "{file} is a PDF. <link>PDF to JPG</link> makes pictures of its pages.",
          tool: "pdf-to-jpg",
        },
        text: { text: "{file} is text, not a picture." },
      },
      unit: { label: "New size in", pixels: "Pixels", percent: "Percent" },
      width: "Width",
      height: "Height",
      percent: "Percent of the original size",
      auto: "Automatic",
      locked: "Keep proportions",
      errors: {
        pixels: "Enter a whole number from 1 to 16000.",
        percent: "Enter a whole number from 1 to 1000.",
      },
      resize: "Resize images",
      checking: "Checking your images…",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      empty: "Enter a new width or height.",
      emptyBoth: "Enter a new width and height.",
      large:
        "That's too large for {file}. An image can have up to 16000 pixels on each side, and 100 million in all.",
      enlarged:
        "Some images get larger than they were. That makes them softer, as it can't add detail.",
      stretched: "The new size has other proportions, so the picture will look stretched.",
      resizing: "Resizing",
      now: "{dimensions} pixels",
      planned: "{before} → {after} pixels",
      result: "Now {dimensions} pixels, {size}",
      renewed: "The file was damaged, so the picture was saved anew.",
      failures: {
        unread: "Couldn't be resized, as the file can't be read. Remove it and add it again.",
        changed: "Couldn't be resized, as the file has changed. Remove it and add it again.",
        blocked:
          "Couldn't be resized, as this browser blocks pages from reading images. Allow canvas access for this site, or use another browser.",
        metadata:
          "Couldn't be resized. The notes in the file, such as where it was taken, can't be taken out, so it isn't handed back.",
        load: "Couldn't be resized, as part of the page didn't load. Check your connection and try again.",
        unsupported:
          "Couldn't be resized, as this browser lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
        device: "Couldn't be resized. It may be too big for this device.",
      },
      veiled:
        "A WebP has see-through parts. Colors can still be under them, such as a background that was erased. This tool doesn't take them out of a WebP, but <link>WebP to PNG</link> does.",
      reduced:
        "An image had more colors than usual. It is saved with the colors that all screens can show (sRGB, 8 bits each).",
      adjusted:
        "This browser fits the colors of an image to your screen, so they may be a little off in the new one.",
      dimmed:
        "A photo had extra brightness for HDR screens. It can look less bright on those screens now.",
      done: "Your images are ready.",
      doneSingle: "Your image is ready.",
      failed: "Some images couldn't be resized. Each of them says why.",
      download: "Download",
      downloadFile: "Download {file}",
      downloadAll: "Download all as ZIP",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
