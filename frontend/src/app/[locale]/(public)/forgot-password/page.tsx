'use client';

import { useEffect } from 'react';
import { useForm } from '@tanstack/react-form';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import TemplateForgotPassword from '@/components/Templates/TemplateForgotPassword/TemplateForgotPassword';
import { FormSchema } from '@/common/Data/FormSchema';
import { FormDefaultData } from '@/common/Data/FormDefaultData';
import { Api } from '@/common/StandardApi/api';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';
import { EToastType } from '@/Enum/Enum';
import { useToast } from '@/contexts/ToastContext';
import { CommonFunction } from '@/common/Function/Function';
import { useRouter } from '@/i18n/navigation';
import { carriedLoginEmail, carryLoginEmail, rememberAuthOrigin, useAuthOrigin } from '@/lib/auth-origin';

export default function ForgotPasswordPage() {
    const t = useTranslations();
    const tAuth = useTranslations('auth');
    const formSchema = FormSchema.getInstance(tAuth);
    const locale = useLocale();
    const router = useRouter();
    const searchParams = useSearchParams();
    const api = new Api();
    const { openToast } = useToast();
    const { loginPath } = useAuthOrigin();
    const fromEspace = searchParams.get('from') === 'espace';
    const showMaxAttemptsHint = searchParams.get('reason') === 'max-attempts';
    type FormData = z.infer<
        ReturnType<typeof formSchema.forgotPasswordFormSchema>
    >;
    const defaultValues: FormData =
        FormDefaultData.forgotPasswordDefaultValues();

    const { mutateAsync: requestResetPasswordMutationAsync } = useMutation({
        mutationFn: async (payload: { email: string }) => {
            const headers = await CommonFunction.createHeaders({
                withToken: false,
            });
            return await api.post(
                `/api/auth/request-reset-password?lang=${locale}`,
                { email: payload.email },
                headers,
            );
        },
    });

    const form = useForm({
        defaultValues,
        validators: {
            onSubmit: formSchema.forgotPasswordFormSchema(),
        },
        onSubmit: async ({ value }) => {
            await handleSubmit(value);
        },
    });

    useEffect(() => {
        // Remembered for the emailed link, which opens in a new tab.
        if (fromEspace) rememberAuthOrigin('espace');
        const carried = carriedLoginEmail();
        if (carried && !form.state.values.email) form.setFieldValue('email', carried);
    }, [form, fromEspace]);

    const fail = () =>
        openToast(t('common.error'), t('auth.requestResetFailed'), {
            type: EToastType.ERROR,
        });

    const handleSubmit = async (payload: { email: string }) => {
        try {
            const res = await requestResetPasswordMutationAsync(payload);

            if (res.status !== HttpStatus.SuccessOK) {
                fail();
                return;
            }

            openToast(t('common.success'), t('auth.requestResetSent'), {
                type: EToastType.SUCCESS,
            });
            carryLoginEmail(payload.email);
            router.push(loginPath);
        } catch {
            fail();
        }
    };

    return (
        <TemplateForgotPassword
            form={form}
            showMaxAttemptsHint={showMaxAttemptsHint}
        />
    );
}
