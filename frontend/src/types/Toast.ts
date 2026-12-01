import { IconComponentsEnum, EToastType } from '@/Enum/Enum'
import { ReactNode } from 'react'
import { ToastPosition } from 'react-toastify'

type TToastOptions = {
    type?: EToastType
    position?: ToastPosition
    /** Milliseconds, or `false` to keep the toast until the user closes it. */
    duration?: number | false
    withoutCloseButton?: boolean
    icon?: keyof typeof IconComponentsEnum
    iconColor?: string
    iconSize?: string
    onClickToast?: () => void
}

type TToastContextProps = {
    openToast: (
        title: ReactNode,
        message: ReactNode,
        options?: TToastOptions,
        toastId?: string
    ) => void
    closeToast: (id?: string) => void
}

export type { TToastOptions, TToastContextProps }
