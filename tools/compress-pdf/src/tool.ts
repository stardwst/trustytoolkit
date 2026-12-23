import { defineTool } from "@trustytoolkit/utils/tool"

const tool = defineTool({
  slug: "compress-pdf",
  messages: {
    en: {
      title: "Compress PDF",
      description: "Make a PDF smaller, so that it fits in an email or an upload form.",
      activeDescription: "Text stays sharp and selectable. Photos and scans get lighter.",
      privacy: {
        label: "Your file stays on this device.",
        explanation:
          "Your browser compresses the PDF on this device. Trusty Toolkit never receives the file. When you add one, the page downloads the program that does the work, about 5 MB, from this site. That goes to you, and nothing about your file is sent back. Closing or reloading this page clears the file. Your original and any PDFs you downloaded stay on your device.",
      },
      files: {
        label: "PDF file",
        choose: "Choose a PDF file",
        prompt: "or drop a PDF here",
        add: "Choose another PDF",
        remove: "Remove",
        removeFile: "Remove {file}",
        rejected: "{file} can't be used.",
        many: "Add one PDF at a time.",
      },
      problems: {
        format: "{file} isn't a PDF.",
        password: "{file} is protected with a password. Remove the protection first.",
        damaged: "{file} is damaged.",
        unread:
          "{file} can't be read. It may have been moved, or be too big for this device. Try to add it again.",
      },
      strength: {
        label: "How small?",
        balanced: "Balanced",
        balancedHint: "Hard to tell from the original",
        strong: "Smallest",
        strongHint: "Photos and scans lose some detail",
      },
      compress: "Compress PDF",
      loading: "Downloading the program that compresses PDFs, about 5 MB…",
      checking: "Checking your file…",
      losses: {
        signature: "This file is signed. Its digital signature won't be valid after compressing.",
        print:
          "This file has pictures in printing colors. Compressing may turn them into screen colors, which can shift slightly.",
      },
      compressing: "Compressing",
      done: "{before} is now {after}, {saving}% smaller.",
      download: "Download",
      same: "This PDF can't be made clearly smaller. Your original is as good as it gets.",
      sameBalanced:
        "This PDF can't be made clearly smaller this way. “Smallest” may still help if it has photos or scans.",
      failed:
        "The file couldn't be compressed. It may be too big for this device. Your original is unchanged.",
      unsupported:
        "This browser can't compress PDFs, as it lacks something the page needs. Update it, or use another one. In Lockdown Mode, you can also turn that off for this site.",
      unloaded:
        "The program that compresses PDFs couldn't be downloaded. Check your connection and try again.",
    },
  },
})

export type Messages = typeof tool.messages.en

export default tool
