import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useRef } from 'react'
import { motion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { useCurrentModal } from '@/contexts/ModalContext'
import { useDialog } from '@/hooks/useDialog'
import { useDiscardGuard } from '@/hooks/useDiscardGuard'
import WithChildren from '@/types/WithChildren'
import { twMerge } from 'tailwind-merge'
import { EButtonSize, EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum'
import Label from '@/components/Primitives/Label/Label'
import Button from '@/components/Primitives/Button/Button'
import { IModal } from '@/interfaces/IPrimitives/IModal/IModal'

const Modal = forwardRef<HTMLDivElement, WithChildren<IModal>>(
  (
    {
      children,
      canClose,
      canCloseOnClickOutisde,
      bodyClassName,
      title,
      isDrawer,
      className,
      subTitle,
      onClose,
      onEscape,
      ariaLabelledBy,
      isDirty,
    },
    ref
  ) => {
    const { closeModal, setCanClose, setCanCloseOnClickOutside, setIsDrawer } = useCurrentModal()
    const tCommon = useTranslations('common')
    const { guard, dialog: discardDialog } = useDiscardGuard(!!isDirty)
    const dismiss = onClose ?? closeModal
    const close = () => guard(dismiss)
    const titleId = useId()
    const dialogRef = useDialog(onEscape ?? (canClose || canCloseOnClickOutisde ? close : undefined))
    const panelRef = useRef<HTMLDivElement | null>(null)
    useImperativeHandle(ref, () => panelRef.current as HTMLDivElement)
    const attachPanel = useCallback(
      (node: HTMLDivElement | null) => {
        panelRef.current = node
        return dialogRef(node)
      },
      [dialogRef],
    )
    const labelledBy = ariaLabelledBy ?? (canClose && title ? titleId : undefined)
    // Drawers sit on the inline-end edge, so they slide in from the left in RTL.
    const drawerOffset = typeof document !== 'undefined' && document.documentElement.dir === 'rtl' ? -1000 : 1000

    useEffect(() => {
      setCanClose?.(!!canClose)
      setCanCloseOnClickOutside?.(!!canCloseOnClickOutisde)
      setIsDrawer?.(!!isDrawer)
      return () => {
        setCanClose?.(false)
        setCanCloseOnClickOutside?.(false)
        setIsDrawer?.(false)
      }
    }, [
      setCanClose,
      setCanCloseOnClickOutside,
      canCloseOnClickOutisde,
      canClose,
      setIsDrawer,
      isDrawer,
    ])

    return (
      <motion.div
        className={twMerge(
          "fixed inset-0 z-9999 flex items-center justify-center bg-black/45 backdrop-blur-[2px]",
          isDrawer && "items-stretch justify-end"
        )}
        onClick={canCloseOnClickOutisde ? close : undefined}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        <motion.div
          className={twMerge(
            'flex flex-col bg-white shadow-xl',
            isDrawer
              ? 'h-dvh max-h-dvh w-full rounded-none sm:w-140'
              : 'h-auto max-h-[min(90dvh,720px)] w-[min(92vw,520px)] rounded-3xl',
            className,
          )}
          ref={attachPanel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={labelledBy}
          aria-label={!labelledBy && typeof title === 'string' && title ? title : undefined}
          initial={isDrawer ? { x: drawerOffset } : { opacity: 0, y: -20 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={isDrawer ? { x: drawerOffset } : { opacity: 0, y: -20 }}
          transition={{ ease: "easeInOut", duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          data-modal="true"
        >
          {canClose && (
            <div
              className={twMerge(
                'z-modal flex shrink-0 items-center gap-3 rounded-t-3xl px-4 sm:px-6',
                isDrawer ? 'border-b border-gray-100 py-4' : 'items-start pt-4 sm:pt-6',
              )}
            >
              {isDrawer ? (
                <Button
                  id="button-close"
                  type={EButtonType.secondary}
                  size={EButtonSize.small}
                  icon={{
                    name: IconComponentsEnum.arrowLeft,
                    size: ESize.md,
                    color: 'text-primary-500',
                  }}
                  iconPosition="only"
                  onClick={close}
                  aria-label={tCommon('close')}
                  className="rtl:-scale-x-100"
                />
              ) : null}
              <div id={titleId} className="flex min-w-0 flex-1 flex-col gap-1">
                <Label color="text-gray-900" variant={EVariantLabel.h5}>{title}</Label>
                {subTitle ? (
                  <Label color="text-gray-500" variant={EVariantLabel.bodySmall}>{subTitle}</Label>
                ) : null}
              </div>
              {isDrawer ? null : (
                <Button
                  id="button-close"
                  type={EButtonType.tertiary}
                  size={EButtonSize.small}
                  icon={{
                    name: IconComponentsEnum.close,
                    size: ESize.md,
                    color: 'text-gray-500',
                  }}
                  iconPosition="only"
                  onClick={close}
                  aria-label={tCommon('close')}
                  className="-me-2 shrink-0"
                />
              )}
            </div>
          )}
          <div
            className={twMerge(
              isDrawer
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : twMerge('flex-1 overflow-auto px-4 pb-4 sm:px-6 sm:pb-6', canClose ? 'pt-4 sm:pt-5' : 'pt-4 sm:pt-6'),
              bodyClassName,
            )}
          >
            {children}
          </div>
        </motion.div>
        {discardDialog ? <div onClick={(e) => e.stopPropagation()}>{discardDialog}</div> : null}
      </motion.div>
    )
  }
)

Modal.displayName = 'Modal'

export default Modal
