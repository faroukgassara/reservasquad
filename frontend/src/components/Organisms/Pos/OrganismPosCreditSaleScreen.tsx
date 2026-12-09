'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Label from '@/components/Primitives/Label/Label';
import { EButtonSize, EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import { formatMoney } from '@/lib/daily-income-api';
import { printPosReceipt } from '@/lib/pos-print';

export interface CreditSale {
    clientName: string;
    total: number;
    lines: { id: string; name: string; quantity: number; total: number }[];
}

/** Confirmation of a sale put on a client's account: no order is created, so this is its receipt. */
export default function OrganismPosCreditSaleScreen({
    sale,
    onNewOrder,
}: Readonly<{ sale: CreditSale; onNewOrder: () => void }>) {
    const t = useTranslations('pos.register');
    const tReceipt = useTranslations('pos.receipt');
    const slipRef = useRef<HTMLDivElement>(null);

    return (
        <Div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-gray-25">
            <Div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 lg:p-8">
                <Div className="flex flex-col items-center gap-2 rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-sm">
                    <Div className="flex size-14 items-center justify-center rounded-full bg-success-50">
                        <Icon name={IconComponentsEnum.checkCircle} size={ESize.lg} color="text-success-700" />
                    </Div>
                    <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900">
                        {t('creditSaleTitle')}
                    </Label>
                    <Label as="p" variant={EVariantLabel.bodySmall} color="text-gray-600">
                        {t('creditSaleDone', { name: sale.clientName, total: formatMoney(sale.total) })}
                    </Label>
                </Div>

                <div ref={slipRef} className="pos-receipt mx-auto w-full max-w-80 space-y-2 rounded-lg border border-gray-200 bg-white p-4">
                    <Label as="p" variant={EVariantLabel.caption} color="text-gray-700" className="text-center">
                        {tReceipt('client', { name: sale.clientName })}
                    </Label>
                    <Div className="space-y-1 border-y border-dashed border-gray-300 py-2">
                        {sale.lines.map((line) => (
                            <Div key={line.id} className="flex justify-between gap-2">
                                <Label variant={EVariantLabel.caption} color="text-gray-900">
                                    {`${line.quantity} × ${line.name}`}
                                </Label>
                                <Label variant={EVariantLabel.caption} color="text-gray-900" className="shrink-0 tabular-nums">
                                    {formatMoney(line.total)}
                                </Label>
                            </Div>
                        ))}
                    </Div>
                    <Div className="flex justify-between gap-2">
                        <Label variant={EVariantLabel.subtitle} color="text-gray-900">
                            {t('creditSaleTitle')}
                        </Label>
                        <Label variant={EVariantLabel.subtitle} color="text-gray-900" className="tabular-nums">
                            {formatMoney(sale.total)}
                        </Label>
                    </Div>
                </div>

                <Button
                    id="pos-credit-sale-print"
                    type={EButtonType.secondary}
                    size={EButtonSize.large}
                    iconPosition="left"
                    icon={{ name: IconComponentsEnum.printer, size: ESize.sm, color: 'text-primary-500' }}
                    text={tReceipt('print')}
                    onClick={() => printPosReceipt(slipRef.current)}
                    className="h-12 w-full rounded-lg"
                />
                <Button
                    id="pos-credit-sale-new-order"
                    type={EButtonType.primary}
                    size={EButtonSize.large}
                    text={tReceipt('newOrder')}
                    onClick={onNewOrder}
                    className="h-12 w-full rounded-lg"
                />
            </Div>
        </Div>
    );
}
