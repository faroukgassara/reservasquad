'use client';

import { clearEspaceDeviceData } from '@/lib/espace-device';
import { signIn } from 'next-auth/react';
import { useForm } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { useLocale, useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import TemplateResetPassword from '@/components/Templates/TemplateResetPassword/TemplateResetPassword';
import { FormSchema } from '@/common/Data/FormSchema';
import { FormDefaultData } from '@/common/Data/FormDefaultData';
import { Api } from '@/common/StandardApi/api';
import { HttpStatus } from '@/common/StandardApi/interfaces/EHttpStatus';
import { EToastType } from '@/Enum/Enum';
import { Routes } from '@/lib/routes';
import { useToast } from '@/contexts/ToastContext';
import { CommonFunction } from '@/common/Function/Function';
import { useRouter } from '@/i18n/navigation';
import { carryLoginEmail, useAuthOrigin } from '@/lib/auth-origin';

export default function ResetPasswordPage() {
    const t = useTranslations();
    const tAuth = useTranslations('auth');
    const formSchema = FormSchema.getInstance(tAuth);
    const locale = useLocale();
    const params = useParams<{ token: string }>();
    const router = useRouter();
    const api = new Api();
    const { openToast } = useToast();
    const { isStudent, loginPath } = useAuthOrigin();

    const tokenParam = Array.isArray(params?.token)
        ? params.token[0]
        : params?.token;
    const token = tokenParam ? decodeURIComponent(tokenParam) : '';

    const validateTokenQuery = useQuery({
        queryKey: ['validate-reset-token', token, locale],
        enabled: Boolean(token),
        retry: false,
        queryFn: async () => {
            const headers = await CommonFunction.createHeaders({
                withToken: false,
            });
            const response = await api.post(
                `/api/auth/validate-reset-password-token?lang=${locale}`,
                { token },
                headers,
            );

            if (response.status === HttpStatus.SuccessOK) return true;
            // A server or rate-limit failure says nothing about the link: let the visitor retry.
            if (response.status >= 500 || response.status === 429) {
                throw new Error('validate-reset-token failed');
            }
            return false;
        },
    });

    const isValidatingToken = Boolean(token) && validateTokenQuery.isFetching;
    const isTokenValid = Boolean(token) && validateTokenQuery.data === true;

    type FormData = z.infer<
        ReturnType<typeof formSchema.resetPasswordFormSchema>
    >;
    const defaultValues: FormData =
        FormDefaultData.resetPasswordDefaultValues();

    const form = useForm({
        defaultValues,
        validators: {
            onChange: formSchema.resetPasswordFormSchema(),
            onSubmit: formSchema.resetPasswordFormSchema(),
        },
        onSubmit: async ({ value }) => {
            await handleSubmit(value);
        },
    });

    const fail = () =>
        openToast(t('common.error'), t('auth.resetPasswordFailed'), {
            type: EToastType.ERROR,
        });

    const handleSubmit = async (payload: {
        newPassword: string;
        confirmPassword: string;
    }) => {
        if (!isTokenValid || isValidatingToken) {
            return;
        }

        try {
            const headers = await CommonFunction.createHeaders({
                withToken: false,
            });
            const response = await api.post(
                `/api/auth/reset-password?lang=${locale}`,
                {
                    token,
                    newPassword: payload.newPassword,
                },
                headers,
            );

            if (response.status !== HttpStatus.SuccessOK) {
                fail();
                return;
            }

            const email = response?.data?.data?.email;

            if (!email) {
                fail();
                router.push(loginPath);
                return;
            }

            clearEspaceDeviceData();
            const signInResult = await signIn('credentials', {
                email,
                password: payload.newPassword,
                redirect: false,
            });

            openToast(t('common.success'), t('auth.resetPasswordSuccess'), {
                type: EToastType.SUCCESS,
            });

            if (signInResult?.error) {
                carryLoginEmail(email);
                router.push(loginPath);
                return;
            }

            // Signed in: the home route sends each role to its own space.
            router.push(Routes.Home);
        } catch {
            fail();
        }
    };

    let variant: 'valid' | 'invalid' | 'error' = 'valid';
    if (!token || validateTokenQuery.data === false) variant = 'invalid';
    else if (validateTokenQuery.isError) variant = 'error';

    return (
        <TemplateResetPassword
            variant={variant}
            form={form}
            isTokenValid={isTokenValid}
            isValidatingToken={isValidatingToken}
            onCancel={() => router.push(loginPath)}
            onBackToForgotPassword={() =>
                router.push(isStudent ? `${Routes.ForgotPassword}?from=espace` : Routes.ForgotPassword)
            }
            onRetry={() => void validateTokenQuery.refetch()}
        />
    );
}
