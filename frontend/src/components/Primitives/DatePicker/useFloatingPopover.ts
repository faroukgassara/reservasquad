'use client';

import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
    type CSSProperties,
} from 'react';
import { useDialog } from '@/hooks/useDialog';

const subscribeNoop = () => () => {};

const VIEWPORT_PADDING = 8;
const POPOVER_GAP = 4;
export const FLOATING_POPOVER_Z_INDEX = 10000;

export interface IFloatingPopoverPosition {
    top: number;
    left: number;
}

export function useFloatingPopover(isOpen: boolean) {
    const triggerRef = useRef<HTMLButtonElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);
    const mounted = useSyncExternalStore(
        subscribeNoop,
        () => true,
        () => false,
    );
    const [position, setPosition] = useState<IFloatingPopoverPosition | null>(null);
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
    if (prevIsOpen !== isOpen) {
        setPrevIsOpen(isOpen);
        if (!isOpen) setPosition(null);
    }

    const updatePosition = useCallback(() => {
        const trigger = triggerRef.current;
        const popover = popoverRef.current;
        if (!trigger || !popover) return;

        const triggerRect = trigger.getBoundingClientRect();
        const popoverWidth = popover.offsetWidth;
        const popoverHeight = popover.offsetHeight;

        let left = triggerRect.left;
        if (left + popoverWidth > window.innerWidth - VIEWPORT_PADDING) {
            left = triggerRect.right - popoverWidth;
        }
        left = Math.max(
            VIEWPORT_PADDING,
            Math.min(left, window.innerWidth - popoverWidth - VIEWPORT_PADDING),
        );

        let top = triggerRect.bottom + POPOVER_GAP;
        if (top + popoverHeight > window.innerHeight - VIEWPORT_PADDING) {
            const aboveTop = triggerRect.top - popoverHeight - POPOVER_GAP;
            if (aboveTop >= VIEWPORT_PADDING) {
                top = aboveTop;
            } else {
                top = Math.max(
                    VIEWPORT_PADDING,
                    window.innerHeight - popoverHeight - VIEWPORT_PADDING,
                );
            }
        }

        setPosition({ top, left });
    }, []);

    useLayoutEffect(() => {
        if (!isOpen) return;

        const frame = requestAnimationFrame(() => {
            updatePosition();
            requestAnimationFrame(updatePosition);
        });
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);

        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [isOpen, updatePosition]);

    const popoverStyle: CSSProperties | undefined = position
        ? {
              position: 'fixed',
              top: position.top,
              left: position.left,
              zIndex: FLOATING_POPOVER_Z_INDEX,
              visibility: 'visible',
          }
        : {
              position: 'fixed',
              top: 0,
              left: 0,
              zIndex: FLOATING_POPOVER_Z_INDEX,
              visibility: 'hidden',
          };

    return {
        mounted,
        triggerRef,
        popoverRef,
        popoverStyle,
        isPositioned: position !== null,
    };
}

/**
 * A floating popover with dialog keyboard behaviour: focus moves in (to `[data-autofocus]`), Tab stays
 * inside, Escape closes it without closing a dialog around it, and focus returns to the trigger.
 * Put `attachPopover` on the popover and mark it `data-floating`.
 */
export function useFloatingDialog(isOpen: boolean, close: () => void) {
    const floating = useFloatingPopover(isOpen);
    const { popoverRef, isPositioned } = floating;
    const dialogRef = useDialog(close);

    const attachPopover = useCallback(
        (node: HTMLDivElement | null) => {
            if (!node) return undefined;
            popoverRef.current = node;
            const cleanup = dialogRef(node);
            return () => {
                popoverRef.current = null;
                cleanup?.();
            };
        },
        [dialogRef, popoverRef],
    );

    // The popover is hidden until it is placed, so it cannot take focus before.
    useEffect(() => {
        if (!isPositioned) return;
        popoverRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
    }, [isPositioned, popoverRef]);

    return { ...floating, attachPopover };
}
