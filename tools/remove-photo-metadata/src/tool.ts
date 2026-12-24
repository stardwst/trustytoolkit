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
        damaged: "{file} is damaged, incomplete, or built in a way that can't be cleaned here.",
        unread: "{file} can't be read. Try to add it again.",
        device: "{file} can't be opened. It may be too big for this device.",
      },
      found: "Found in this photo:",
      nothing: "No hidden details found.",
      gone: "Taken out:",
      unneeded: "There were no hidden details to take out.",
      detail: "{name}: {value}",
      present: "yes",
      details: {
        location: "Location",
        date: "Date and time",
        camera: "Camera or phone",
        lens: "Lens",
        serial: "Serial number",
        person: "Name or copyright",
        text: "Captions or comments",
        software: "Software",
        history: "Editing history",
        credentials: "Content Credentials",
        settings: "Camera settings",
        maker: "Camera maker's own notes",
        profile: "Screen or program named in the color profile",
        thumbnail: "Small preview picture",
        picture: "Another picture",
        video: "Video",
        depth: "Depth map or outlines",
        gain: "Extra brightness for HDR screens",
        leftover: "Data after the end of the picture",
        other: "Other technical details",
      },
      left: {
        none: "Left in the file: only the picture.",
        turned: "Left in the file: the picture and which way up it is.",
        colors: "Left in the file: the picture and its color profile.",
        both: "Left in the file: the picture, which way up it is, and its color profile.",
      },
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
