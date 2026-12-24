import { Converter } from "@trustytoolkit/pdf/images/Converter"

import type { Messages } from "./tool.ts"

type Props = { locale: string; messages: Messages }

export const PdfToJpg = (props: Props) => <Converter {...props} format="jpg" />
