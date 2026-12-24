import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "remove-photo-metadata",
  messages: {
    en: {
      title: "Remove Photo Metadata",
      description:
        "Remove EXIF data, GPS location and other hidden details from JPG, PNG, WebP and HEIC photos.",
      activeDescription: "See what your photos say about you, and take it out.",
      privacy: {
        label: "Your photos stay on this device.",
        explanation:
          "Your browser reads and changes the photos on this device. Trusty Toolkit never receives them, or anything found in them. Closing or reloading this page clears the list. Your originals still have their details, and stay on your device with any photos you downloaded.",
      },
      files: {
        label: "Photos",
        choose: "Choose photos",
        prompt: "or drop JPG, PNG, WebP or HEIC files here",
        add: "Add more photos",
        single: "1 photo",
        multiple: "{count} photos",
        remove: "Remove from the list",
        removeFile: "Remove {file} from the list",
        rejected: "{file} can't be used.",
        exists:
          "The list already has a photo with the same name and size as {file}. To add both, rename one.",
      },
      problems: {
        format: "{file} isn't a JPG, PNG, WebP or HEIC photo.",
        animated: "{file} is a moving HEIC, which can't be cleaned here.",
        damaged:
          "{file} is damaged, or built in a way that leaves parts of it unexplained, so it could keep hidden details. To get a clean photo from it, try a tool that draws the picture anew, such as Compress Image or HEIC to JPG.",
        unread: "{file} can't be read. Try to add it again.",
        device: "{file} can't be opened. It may be too big for this device.",
      },
      found: "Found in this photo:",
      nothing: "No hidden details found.",
      gone: "Taken out:",
      unneeded: "There were no hidden details to take out.",
      detail: "{name}: {value}",
      present: "yes",
      empty: "{value} (usually an empty value)",
      details: {
        location: "Location",
        date: "Date and time",
        zone: "Time zone",
        camera: "Camera or phone",
        host: "Device it was saved on",
        lens: "Lens",
        serial: "Serial number",
        id: "ID of the photo",
        person: "Name or copyright",
        text: "Captions or comments",
        software: "Software",
        history: "Editing history",
        credentials: "Content Credentials",
        settings: "Camera settings",
        maker: "Camera maker's own notes, which can hold a serial number and the owner's name",
        profile: "Screen or program named in the color profile",
        thumbnail: "Small preview picture",
        picture: "Another picture",
        video: "Video",
        depth: "Depth map or outlines",
        hidden: "Colors hidden under see-through parts",
        gain: "Extra brightness for HDR screens",
        leftover: "Data after the end of the picture",
        other: "Other technical details",
      },
      left: {
        none: "Left in the file: only the picture.",
        some: "Left in the file: {parts}.",
        picture: "the picture",
        turned: "which way up it is",
        colors: "its color profile",
        resolution: "its print resolution",
      },
      cropped:
        "This picture was cropped, and the part outside the crop is still in the file. To drop it for good, use HEIC to JPG.",
      veiled: {
        webp: "This WebP has see-through parts. Colors can still be under them, such as a background that was erased. This tool doesn't take them out of a WebP, but <link>WebP to PNG</link> does if it doesn't move.",
        heic: "This HEIC has see-through parts. The whole picture can still be under them. This tool doesn't take it out, but <link>HEIC to JPG</link> does, and makes these parts white.",
      },
      newTab: "opens in a new tab",
      named:
        "Some file names seem to contain a date. The names stay, so rename those files if you don't want to share it.",
      hdr: "Photos with extra brightness for HDR screens look like normal photos on those screens now.",
      clean: "Remove hidden details",
      looking: "Looking for hidden details…",
      unloaded: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      cleaning: "Removing hidden details",
      failures: {
        format: "Couldn't be cleaned, as the file has changed. Remove it and add it again.",
        animated: "Couldn't be cleaned, as the file has changed. Remove it and add it again.",
        damaged: "Couldn't be cleaned, as the file has changed. Remove it and add it again.",
        unread: "Couldn't be cleaned, as the file can't be read. Remove it and add it again.",
        device: "Couldn't be cleaned. It may be too big for this device.",
        lost: "Couldn't be cleaned, as part of the page didn't load. Check your connection and try again.",
      },
      done: "Your photos are ready.",
      doneSingle: "Your photo is ready.",
      failed: "Some photos couldn't be cleaned. Each of them says why.",
      download: "Download",
      downloadFile: "Download {file}",
      downloadAll: "Download all as ZIP",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
