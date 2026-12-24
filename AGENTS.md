# Read First

Before changing this repository, read:

- [CODING.md](CODING.md) for code and test style.
- [CONTRIBUTING.md](CONTRIBUTING.md) for issues and pull requests.
- [dev-docs/tools.md](dev-docs/tools.md) before adding or changing a tool.
- [dev-docs/translations.md](dev-docs/translations.md) before adding a language or changing the font.
- [dev-docs/pdfs.md](dev-docs/pdfs.md) before changing how a tool draws PDFs.
- [.product/](.product/) for what each tool does: `.product/merge-pdf.md` describes `tools/merge-pdf`.

# Product Requirements

Each tool has one PRD in `.product/`, named after its folder in `tools/`. It always describes the
tool as it is now, so it is not a plan, a wish list or a history.

- When a change affects what people can do or see, update the PRD in the same pull request.
- Start a new tool's PRD from [.product/TEMPLATE.md](.product/TEMPLATE.md), and keep it to about a
  page. Until the tool exists, a note at the top says that it isn't built yet. The pull request that
  adds the tool removes the note.
- If a PRD and its tool disagree, find out which one is wrong and fix it. Don't leave them apart.
