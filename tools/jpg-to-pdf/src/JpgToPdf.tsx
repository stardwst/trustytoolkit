import { ImagesToPdf } from "@trustytoolkit/image/pdf/ImagesToPdf"
import type { ImagesToPdfMessages } from "@trustytoolkit/image/pdf/messages"

type Props = { locale: string; messages: ImagesToPdfMessages }

export const JpgToPdf = (props: Props) => (
  <ImagesToPdf {...props} formats={["jpeg", "png", "webp"]} />
)
