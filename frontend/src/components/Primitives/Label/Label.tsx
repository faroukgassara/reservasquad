import { EVariantLabel } from '@/Enum/Enum'
import typography from '@/theme/typography'
import type { ELabelColor } from '@/theme/labelColors'
import WithChildren from '@/types/WithChildren'
import React from 'react'
import { twMerge } from 'tailwind-merge'

type LabelProps = WithChildren<{
    className?: string
    htmlFor?: string
    id?: string
    onClick?: (e: React.MouseEvent<HTMLElement>) => void
    variant: EVariantLabel
    color: ELabelColor
    required?: boolean
    /** The element to render, when the document outline differs from what the size suggests. */
    as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div'
}>

// Classes rather than inline styles, so a caller's `className` can override size, weight and leading.
const SIZE_CLASSES: Record<keyof typeof typography.fontSize, string> = {
    'display-xxl': 'text-[3.75rem] leading-[1.1] font-bold',
    'display-xl': 'text-[3rem] leading-[1.15] font-semibold',
    'display-lg': 'text-[2.25rem] leading-[1.2] font-semibold',
    'display-md': 'text-[1.875rem] leading-[1.3] font-semibold',
    'display-sm': 'text-[1.5rem] leading-[1.35] font-semibold',
    'display-xs': 'text-[1.25rem] leading-[1.4] font-semibold',
    xl: 'text-[1.25rem] leading-[1.6] font-medium',
    lg: 'text-[1.125rem] leading-[1.6] font-normal',
    md: 'text-[1rem] leading-[1.65] font-normal',
    sm: 'text-[0.875rem] leading-[1.5] font-medium',
    xs: 'text-[0.75rem] leading-[1.45] font-medium',
}

// Headings variant → real semantic element for accessibility (document outline).
const HEADING_TAG: Record<EVariantLabel.h1 | EVariantLabel.h2 | EVariantLabel.h3 | EVariantLabel.h4 | EVariantLabel.h5 | EVariantLabel.h6, keyof React.JSX.IntrinsicElements> = {
    [EVariantLabel.h1]: 'h1',
    [EVariantLabel.h2]: 'h2',
    [EVariantLabel.h3]: 'h3',
    [EVariantLabel.h4]: 'h4',
    [EVariantLabel.h5]: 'h5',
    [EVariantLabel.h6]: 'h6',
}

function isHeadingVariant(variant: EVariantLabel): variant is keyof typeof HEADING_TAG {
    return variant in HEADING_TAG
}

const Label: React.FC<LabelProps> = ({
    children,
    className = '',
    htmlFor,
    onClick,
    variant = EVariantLabel.body,
    color,
    required,
    as,
    ...rest
}) => {
    const fontSizeKey = typography.variants[variant as keyof typeof typography.variants]

    // Charte Biblio Squad: display sizes (headings) use the display family, body text uses Inter
    const isHeading = typeof fontSizeKey === 'string' && fontSizeKey.startsWith('display-')
    const style: React.CSSProperties = {
        fontFamily: isHeading ? typography.fontFamily.heading : typography.fontFamily.sans,
    }

    // Color stays outside twMerge: custom font-size classes would otherwise be read as a conflicting text color.
    const sharedClassName = [
        color,
        twMerge('inline-block', SIZE_CLASSES[fontSizeKey as keyof typeof SIZE_CLASSES], isHeading && 'ds-heading', className),
    ].filter(Boolean).join(' ')

    if (htmlFor) {
        return (
            <label
                className={sharedClassName}
                style={style}
                htmlFor={htmlFor}
                onClick={onClick}
                {...rest}
            >
                {children}
                {required && <span className="ms-1 text-primary-500">*</span>}
            </label>
        )
    }

    // Semantics: render real <h1>..<h6> for screen readers and document outline.
    if (as || isHeadingVariant(variant)) {
        const Tag = (as ?? HEADING_TAG[variant as keyof typeof HEADING_TAG]) as React.ElementType
        return (
            <Tag className={sharedClassName} style={style} onClick={onClick} {...rest}>
                {children}
                {required && <span className="ms-1 text-primary-500">*</span>}
            </Tag>
        )
    }

    return (
        <span className={sharedClassName} style={style} onClick={onClick} {...rest}>
            {children}
            {required && <span className="ms-1 text-primary-500">*</span>}
        </span>
    )
}

export default Label
