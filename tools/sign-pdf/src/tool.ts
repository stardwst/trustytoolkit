import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "sign-pdf",
  messages: {
    en: {
      title: "Sign PDF",
      description: "Draw or type your signature, place it on a PDF and download the signed file.",
      activeDescription: "Put your signature where it belongs, on as many pages as you need.",
      privacy: {
        label: "Your file and signature stay on this device.",
        explanation:
          "Your browser opens and signs the PDF on this device. Trusty Toolkit never receives the file or your signature. Closing or reloading this page erases your signature from it. Your original and any PDFs you downloaded stay on your device.",
      },
      nature:
        "This puts a picture of your signature on the page, like signing on paper. It isn't a certificate-based digital signature or a qualified electronic signature.",
      file: {
        label: "PDF file",
        choose: "Choose a PDF file",
        prompt: "or drop a PDF here",
        add: "Choose another PDF",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        many: "{file} was left out. Sign one PDF at a time.",
      },
      problems: {
        format: "{file} isn't a PDF.",
        password: "{file} is protected with a password. Remove the protection first.",
        form: "{file} is a form that only Adobe Reader can show. Print it to a new PDF there first.",
        portfolio: "{file} is a collection of other files. Take out the one to sign first.",
        damaged:
          "{file} is damaged, or made in a way that this tool can't safely change. If a PDF reader opens it, print it to a new PDF first.",
        unread: "{file} can't be opened. Try to add it again.",
      },
      warnings: {
        signed:
          "This PDF has a digital signature. It won't be valid anymore once you add yours, because that changes the document.",
        unsigned:
          "This PDF has a field for a certificate-based digital signature. This tool can't fill it in. Ask whoever sent the PDF if a picture of your signature is enough.",
        rights:
          "This PDF unlocks extra features in Adobe Reader, such as saving a filled-in form. Adding your signature changes the document, so Adobe Reader is likely to switch them off. If you need to fill in the form there, do that and save it first.",
      },
      covered:
        "A comment, stamp or box on the page stays on top of what you add. It can hide parts of {names} in the signed PDF, although all of it shows here. Move what it covers somewhere else.",
      opening: "Opening your PDF…",
      stalled: "The tool couldn't be loaded. Check your connection and try again.",
      retry: "Try again",
      page: {
        label: "Page",
        count: "of {count}",
        name: "Page {page} of {count}",
        previous: "Previous page",
        next: "Next page",
        failed: "This page can't be shown.",
        loading: "Loading fonts…",
        missing:
          "This page can't be shown yet, as its fonts couldn't be loaded. Check your connection.",
        stopped:
          "Fonts that some PDFs need couldn't be loaded. Check your connection and try again.",
        retry: "Try again",
        unsupported:
          "This page can't be shown, as this browser lacks something it needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      },
      signature: {
        name: "Signature {number}",
        add: "Add signature",
        renew: "New signature",
        title: "Your signature",
        pad: "Area to draw your signature in, with a mouse, a finger or a pen",
        prompt: "Draw your signature here",
        undo: "Undo",
        clear: "Clear",
        type: "Or type your name",
        loading: "Loading the handwriting…",
        missing: "The handwriting doesn't have {letters}. Draw your signature instead.",
        use: "Use signature",
        cancel: "Cancel",
      },
      date: {
        name: "Date {number}",
        add: "Add date",
        format: "Date format",
      },
      mark: {
        hint: "Arrow keys move it, plus and minus change its size, and Delete removes it.",
        controls: "Position and size of {name}",
        left: "Move left",
        right: "Move right",
        up: "Move up",
        down: "Move down",
        smaller: "Make smaller",
        larger: "Make larger",
        remove: "Remove {name}",
        line: "Put it by a line of text",
        choose: "Choose a line",
        blank: "Blank line {number}",
        where: "{name} is {left}% from the left and {top}% from the top.",
        near: "{name} is by “{line}”, {left}% from the left and {top}% from the top.",
        removed: "{name} was removed.",
      },
      unloaded: "The handwriting couldn't be loaded. Check your connection and try again.",
      empty: "Add your signature to the page.",
      placed: "On pages: {pages}",
      sign: "Sign PDF",
      signing: "Signing",
      done: "Your PDF is ready.",
      download: "Download",
      failed: "The PDF couldn't be signed. It may be too big for this device. Try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
