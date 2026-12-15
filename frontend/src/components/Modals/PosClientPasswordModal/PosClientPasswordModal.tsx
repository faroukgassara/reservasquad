'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Skeleton from '@/components/Primitives/Skeleton/Skeleton';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Modal from '@/components/Primitives/Modal/Modal';
import { useCurrentModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EInputType, EToastType, EVariantLabel } from '@/Enum/Enum';
import { fetchClientEspaceQr, setClientPassword } from '@/lib/credit-api';

interface PosClientPasswordModalProps {
    clientId: string;
    clientName: string;
    /** The client's email: needed to create a student account when they have none. */
    clientEmail: string | null;
}

/** Admin sets the password a client uses to sign in to the student space. */
export default function PosClientPasswordModal({
    clientId,
    clientName,
    clientEmail,
}: Readonly<PosClientPasswordModalProps>) {
    const t = useTranslations('pos.clients.password');
    const tAuth = useTranslations('auth');
    const tCommon = useTranslations('common');
    const { closeModal } = useCurrentModal();
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});

    // Tells whether the client already has an account (same call as the invite QR, usually cached).
    const accountQuery = useQuery({
        queryKey: ['client-espace-qr', clientId],
        queryFn: () => fetchClientEspaceQr(clientId),
    });
    const hasAccount = accountQuery.data ? accountQuery.data.status !== 'needs_profile' : null;

    const mutation = useMutation({
        mutationFn: () => setClientPassword(clientId, password),
        onSuccess: async (result) => {
            openToast(
                tCommon('success'),
                result.created ? t('created', { email: result.email }) : t('changed'),
                { type: EToastType.SUCCESS },
            );
            await queryClient.invalidateQueries({ queryKey: ['client-espace-qr', clientId] });
            closeModal();
        },
        onError: (error: Error) => {
            openToast(tCommon('error'), error.message || t('failed'), { type: EToastType.ERROR });
        },
    });

    const submit = () => {
        const next: typeof errors = {};
        // Student passwords only need to be filled in (no length or character rules).
        if (!password) next.password = tAuth('validation.passwordRequired');
        if (password !== confirmPassword) next.confirmPassword = tAuth('validation.passwordsDoNotMatch');
        setErrors(next);
        if (Object.keys(next).length === 0) mutation.mutate();
    };

    let note: string | null = null;
    if (hasAccount === true) note = t('noteExisting');
    else if (hasAccount === false) note = clientEmail ? t('noteCreate', { email: clientEmail }) : t('noteNoEmail');
    const blocked = hasAccount === false && !clientEmail;

    return (
        <Modal title={t('title')} subTitle={clientName} canClose canCloseOnClickOutisde className="w-[min(94vw,460px)]">
            <form
                className="flex flex-col gap-4"
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                {accountQuery.isLoading ? <Skeleton className="h-11 w-full rounded-lg" /> : null}
                {note ? (
                    <Div
                        className={`rounded-lg px-3 py-2.5 ${blocked ? 'bg-warning-50' : 'bg-gray-50'}`}
                    >
                        <Label variant={EVariantLabel.bodySmall} color={blocked ? 'text-warning-800' : 'text-gray-600'}>
                            {note}
                        </Label>
                    </Div>
                ) : null}

                <Input
                    id="pos-client-password"
                    autoComplete="new-password"
                    label={t('newPassword')}
                    isPassword
                    type={EInputType.password}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    hintText={errors.password}
                    error={Boolean(errors.password)}
                    disabled={blocked}
                    required
                />
                <Input
                    id="pos-client-password-confirm"
                    autoComplete="new-password"
                    label={tAuth('confirmPassword')}
                    isPassword
                    type={EInputType.password}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    hintText={errors.confirmPassword}
                    error={Boolean(errors.confirmPassword)}
                    disabled={blocked}
                    required
                />

                <Div className="flex gap-3 pt-1">
                    <Button
                        id="pos-client-password-cancel"
                        type={EButtonType.secondary}
                        size={EButtonSize.medium}
                        text={tCommon('cancel')}
                        className="flex-1"
                        disabled={mutation.isPending}
                        onClick={closeModal}
                    />
                    <Button
                        id="pos-client-password-save"
                        htmlType="submit"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        text={t('save')}
                        className="flex-1"
                        isLoading={mutation.isPending}
                        loadingText={tCommon('saving')}
                        disabled={blocked}
                        onClick={submit}
                    />
                </Div>
            </form>
        </Modal>
    );
}
