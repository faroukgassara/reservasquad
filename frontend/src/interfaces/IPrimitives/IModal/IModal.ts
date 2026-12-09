import { ReactNode } from 'react'

interface IModal {
    canClose?: boolean
    canCloseOnClickOutisde?: boolean
    className?: string
    bodyClassName?: string
    title?: string | ReactNode
    isDrawer?: boolean
    subTitle?: string | ReactNode
    /** For a modal rendered outside `useModal`, which has no `closeModal` of its own. */
    onClose?: () => void
    /** Replaces what Escape does by default (close, when the modal can be closed). */
    onEscape?: () => void
    ariaLabelledBy?: string
    /** Unsaved input: closing (outside click, Escape, close button) asks before discarding. */
    isDirty?: boolean
}

export type { IModal }
