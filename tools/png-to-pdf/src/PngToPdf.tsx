import { ImagesToPdf } from "@trustytoolkit/image/pdf/ImagesToPdf"
import type { ImagesToPdfMessages } from "@trustytoolkit/image/pdf/messages"

type Props = { locale: string; messages: ImagesToPdfMessages }

export const PngToPdf = (props: Props) => <ImagesToPdf {...props} formats={["png"]} />
