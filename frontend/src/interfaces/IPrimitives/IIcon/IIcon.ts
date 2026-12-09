import { IconComponentsEnum, ESize } from "@/Enum/Enum"
import { ELabelColor } from "@/theme/labelColors"
import { CSSProperties } from "react"

interface IIcon {
    name: keyof typeof IconComponentsEnum
    size: ESize | string
    color: ELabelColor
    className?: string
    style?: CSSProperties
    /** Only for an icon that carries meaning on its own. Clickable icons use IconButton. */
    label?: string
}

export type { IIcon } 