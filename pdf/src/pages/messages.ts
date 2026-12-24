/** Texts that the tools for a PDF's pages have in common. */
export const pageMessages = {
  en: {
    files: {
      label: "PDF file",
      choose: "Choose a PDF file",
      prompt: "or drop a PDF here",
      add: "Choose another PDF",
      remove: "Remove",
      removeFile: "Remove {file}",
      rejected: "{file} can't be used.",
      exists: "{file} is already open.",
      many: "{file} wasn't added. Choose one PDF at a time.",
    },
    problems: {
      format: "{file} isn't a PDF.",
      password: "{file} is protected with a password. Remove the protection first.",
      form: "{file} is a form that only Adobe Reader can show. Print it to a new PDF there first.",
      portfolio: "{file} is a collection of other files. Take the one you need out of it first.",
      damaged: "{file} is damaged.",
      unread: "{file} can't be read. Try to choose it again.",
    },
    pages: {
      field: "Pages",
      hint: "Type them, like 1-3, 7, or choose them below.",
      unclear: "Write page numbers and ranges, like 1-3, 7.",
      outside: "This PDF has pages 1 to {count}.",
      group: "Pages of the PDF",
      page: "Page {page}",
      chosen: "{chosen} of {count} chosen",
      all: "Choose all",
      none: "Clear",
      unloaded: "The pages couldn't be shown. Check your connection and try again.",
      loading: "Loading fonts…",
      missing:
        "Some pages can't be shown yet, as their fonts couldn't be loaded. Check your connection.",
      stopped: "Fonts that some PDFs need couldn't be loaded. Check your connection and try again.",
      unsupported:
        "Some pages can't be shown, as this browser lacks something they need. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      retry: "Try again",
      keys: "Hold Shift to choose all pages in between. The arrow keys move from page to page.",
    },
    checking: "Checking your PDF…",
    unloaded: "The tool couldn't be loaded. Check your connection and try again.",
    retry: "Try again",
    download: "Download",
  },
}

export type PageMessages = typeof pageMessages.en
