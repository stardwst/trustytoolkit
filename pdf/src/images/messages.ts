import type { ToolMessages } from "@trustytoolkit/utils/tool"

/** Texts that the tools have in common which turn a PDF into images. */
export const imageMessages = {
  en: {
    privacy: {
      label: "Your file stays on this device.",
      explanation:
        "Your browser reads the PDF and makes the images on this device. Trusty Toolkit never receives the file or the images. Closing or reloading this page clears them. Your original and any images you downloaded stay on your device.",
    },
    files: {
      label: "PDF file",
      choose: "Choose a PDF file",
      prompt: "or drop a PDF here",
      add: "Choose another PDF",
      remove: "Remove",
      removeFile: "Remove {file}",
      rejected: "{file} can't be used.",
      many: "This tool takes one PDF at a time.",
    },
    problems: {
      format: "{file} isn't a PDF.",
      password: "{file} is protected with a password. Remove the protection first.",
      certificate: "{file} is protected with a certificate. Remove the protection first.",
      form: "{file} is a form that only Adobe Reader can show. Print it to a new PDF there first.",
      portfolio:
        "{file} is a collection of other files. Take them out and convert them one by one.",
      damaged: "{file} is damaged.",
      blocked:
        "This browser blocks pages from making images, so {file} can't be converted. Allow canvas access for this site, or use another browser.",
      unsupported:
        "This browser is too old to work on images, so {file} can't be converted. Update it, or use another one.",
      unread: "{file} can't be read. Try to add it again.",
    },
    count: { single: "1 page", multiple: "{count} pages" },
    checking: "Checking your file…",
    converting: "Converting",
    done: { single: "Your image is ready.", multiple: "Your {count} images are ready." },
    reduced:
      "Very large pages have fewer dots per inch than you picked, so that they fit in memory.",
    download: "Download",
    downloadAll: "Download all (ZIP)",
    pages: "Pages",
    page: "Page {number}",
    downloadPage: "Download page {number}",
    retry: "Try again",
    unloaded: "The tool couldn't be loaded. Check your connection and try again.",
    loading: "Loading fonts…",
    missing:
      "This PDF can't be converted yet, as its fonts couldn't be loaded. Check your connection.",
    stopped: "Fonts that some PDFs need couldn't be loaded. Check your connection and try again.",
    unsupported:
      "This PDF can't be converted, as this browser lacks something it needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
    undrawable: "Page {page} can't be drawn, so no images were made. The PDF may be damaged there.",
    failed:
      "The PDF couldn't be converted. Check your connection and try again. If the file is very big, normal quality may work.",
  },
}

type Option = { label: string; hint?: string }

export type ImageMessages = ToolMessages &
  typeof imageMessages.en & {
    quality: { label: string; normal: Option; high: Option }
    /** Left out where images can't be transparent. */
    background?: { label: string; white: Option; transparent: Option }
    /** Worth knowing before a person converts. */
    advice?: string
    convert: string
  }
