import type { Translations } from "./i18n.ts"

/** What the shell shows for a tool: in search results, in the catalog and at the top of its page. */
export type ToolMessages = {
  title: string
  description: string
  /** Optional, language-specific image URL. The readable title is always required. */
  wordmark?: string
  /** Replaces the introduction when the tool enters its working state. */
  activeDescription?: string
  /** Only make a privacy claim if it is true for this tool. */
  privacy?: { label: string; explanation: string }
}

/** What a tool tells the shell about itself, as the default export of its `src/tool.ts`. */
export type Tool<Messages extends ToolMessages = ToolMessages> = {
  /** The tool's address and its folder in `tools/`: `merge-pdf`. */
  slug: string
  messages: Translations<Messages>
}

export const defineTool = <Messages extends ToolMessages>(tool: Tool<Messages>): Tool<Messages> =>
  tool
