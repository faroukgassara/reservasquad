'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Icon from '@/components/Primitives/Icon/Icon';
import IconButton from '@/components/Primitives/IconButton/IconButton';
import { useDialog } from '@/hooks/useDialog';
import { EButtonType, ESize, IconComponentsEnum } from '@/Enum/Enum';
import { formatMoney } from '@/lib/format';

export type CartLine = {
    productId: string;
    name: string;
    unitPrice: number;
    quantity: number;
};

/** Minus, count, plus: 44px buttons whose names say which product they change. */
export function CartStepper({
    name,
    quantity,
    max,
    onChange,
}: Readonly<{ name: string; quantity: number; max: number; onChange: (quantity: number) => void }>) {
    const t = useTranslations('espace.buvette');

    return (
        <div className="flex shrink-0 items-center gap-1">
            <button
                type="button"
                aria-label={t('decreaseOf', { name })}
                className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-gray-100 text-lg font-bold text-gray-700 transition-colors hover:bg-gray-200"
                onClick={() => onChange(quantity - 1)}
            >
                −
            </button>
            <span className="min-w-6 text-center text-sm font-semibold tabular-nums text-gray-900">{quantity}</span>
            <button
                type="button"
                aria-label={t('increaseOf', { name })}
                className="flex size-11 cursor-pointer items-center justify-center rounded-full bg-primary-500 text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-40"
                disabled={quantity >= max}
                onClick={() => onChange(quantity + 1)}
            >
                <Icon name={IconComponentsEnum.plus} size={ESize.sm} color="text-white" />
            </button>
        </div>
    );
}

/** The order before it is sent: every line, the total, then the confirmation. */
export default function EspaceCartSheet({
    lines,
    total,
    maxQuantity,
    isSending,
    onQuantity,
    onClose,
    onConfirm,
}: Readonly<{
    lines: CartLine[];
    total: number;
    maxQuantity: number;
    isSending: boolean;
    onQuantity: (productId: string, quantity: number) => void;
    onClose: () => void;
    onConfirm: () => void;
}>) {
    const t = useTranslations('espace.buvette');
    const tCommon = useTranslations('common');
    const titleId = useId();
    const dismiss = isSending ? undefined : onClose;
    const dialogRef = useDialog(dismiss);

    return (
        <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 tablet:items-center tablet:p-4"
            onClick={(event) => {
                if (event.target === event.currentTarget) dismiss?.();
            }}
        >
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="flex max-h-[85dvh] w-full flex-col rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-lg tablet:max-w-md tablet:rounded-2xl"
            >
                <div className="flex items-center justify-between gap-3">
                    <h2 id={titleId} className="text-lg font-semibold text-gray-900">
                        {t('cartTitle')}
                    </h2>
                    <IconButton
                        id="espace-cart-close"
                        icon={IconComponentsEnum.close}
                        label={tCommon('close')}
                        onClick={onClose}
                        disabled={isSending}
                    />
                </div>

                <ul className="mt-2 min-h-0 flex-1 divide-y divide-gray-100 overflow-y-auto">
                    {lines.map((line) => (
                        <li key={line.productId} className="flex items-center gap-3 py-3">
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-gray-900">{line.name}</p>
                                <p className="text-sm tabular-nums text-gray-500">
                                    {formatMoney(line.unitPrice * line.quantity)}
                                </p>
                            </div>
                            <CartStepper
                                name={line.name}
                                quantity={line.quantity}
                                max={maxQuantity}
                                onChange={(quantity) => onQuantity(line.productId, quantity)}
                            />
                        </li>
                    ))}
                </ul>

                <div className="flex items-baseline justify-between gap-3 border-t border-gray-200 pt-3">
                    <p className="text-sm text-gray-500">{t('cartTotal')}</p>
                    <p className="text-xl font-bold tabular-nums text-gray-900">{formatMoney(total)}</p>
                </div>
                <p className="mt-1 text-xs text-gray-500">{t('footer')}</p>

                <Button
                    id="espace-buvette-submit"
                    type={EButtonType.primary}
                    text={t('submit')}
                    isLoading={isSending}
                    loadingText={tCommon('processing')}
                    className="mt-4 h-11 w-full justify-center rounded-xl"
                    onClick={onConfirm}
                />
            </div>
        </div>
    );
}
