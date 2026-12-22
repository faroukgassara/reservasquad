'use client';

import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { personName, type PosClientRef } from '@/lib/pos-api';
import { EButtonSize, EButtonType, ESize, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';

interface PosClientFieldProps {
    id: string;
    label: string;
    placeholder: string;
    client: PosClientRef | null;
    error: boolean;
    isLoading?: boolean;
    /** Shows the mark of required fields, for forms that put it on their other fields. */
    required?: boolean;
    onClick: () => void;
}

/** The client of a document: opens the client picker. */
export default function PosClientField({
    id,
    label,
    placeholder,
    client,
    error,
    isLoading,
    required = false,
    onClick,
}: Readonly<PosClientFieldProps>) {
    return (
        <Div className={required ? 'flex flex-col' : 'space-y-1'}>
            <Label
                variant={EVariantLabel.bodySmall}
                color={required ? 'text-gray-900' : 'text-gray-700'}
                className={required ? 'mb-1.5' : 'font-medium'}
            >
                {label}
                {required ? (
                    <Label color="text-primary-500" className="align-middle" variant={EVariantLabel.bodySmall}>
                        *
                    </Label>
                ) : null}
            </Label>
            <Button
                id={id}
                type={EButtonType.secondary}
                size={EButtonSize.medium}
                iconPosition="left"
                icon={{
                    name: IconComponentsEnum.user,
                    size: ESize.sm,
                    color: error ? 'text-danger-600' : 'text-primary-500',
                }}
                text={client ? personName(client) : placeholder}
                isLoading={isLoading}
                onClick={onClick}
                className="w-full justify-start"
            />
        </Div>
    );
}
