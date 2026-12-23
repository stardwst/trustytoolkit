import { ink, viewBoxOf, type Art, type Box } from "./art.ts"

type Props = { art: Pick<Art, "paths">; box: Box; className?: string }

/** Shows what will be in the PDF. */
export const Drawing = ({ art, box, className }: Props) => (
  <svg viewBox={viewBoxOf(box)} fill={ink.hex} className={className} aria-hidden="true">
    {art.paths.map((path, index) => (
      // Strokes only ever come and go at the end.
      // oxlint-disable-next-line react/no-array-index-key
      <path key={index} d={path} />
    ))}
  </svg>
)
