'use client'

import { HTMLAttributes, ReactNode, MouseEvent } from 'react'

type Props = HTMLAttributes<HTMLDivElement> & {
    children?: ReactNode
    /** Called for clicks on the element itself, not on its children (e.g. a backdrop). */
    onClickSelf?: (e: MouseEvent<HTMLDivElement>) => void
}

const Div = ({ onClickSelf, onClick, ...rest }: Props) => (
    <div
        {...rest}
        onClick={
            onClickSelf
                ? (event) => {
                      onClick?.(event)
                      if (event.target === event.currentTarget) onClickSelf(event)
                  }
                : onClick
        }
    />
)

export default Div
