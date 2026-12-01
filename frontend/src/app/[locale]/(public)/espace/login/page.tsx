'use client';

import { useRef } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from '@tanstack/react-form';
import { z } from 'zod';
import { useTranslations } from 'next-intl';
import TemplateEspaceLogin from '@/components/Templates/TemplateEspaceLogin/TemplateEspaceLogin';
import { FormSchema } from '@/common/Data/FormSchema';
import { FormDefaultData } from '@/common/Data/FormDefaultData';
import { useToast } from '@/contexts/ToastContext';
import { EToastType } from '@/Enum/Enum';
import { Routes } from '@/lib/routes';
import { navigateHomeForRole, waitForSessionRole } from '@/lib/session-home';

export default function EspaceLoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    // Same typing as the staff login page: this setup infers useRef(0) as possibly null.
    const failedAttemptsRef = useRef(0) as { current: number };
    const t = useTranslations();
    const tAuth = useTranslations('auth');
    const { openToast } = useToast();
    const formSchema = FormSchema.getInstance(tAuth);
    type FormData = z.infer<ReturnType<typeof formSchema.loginFormSchema>>;
    const defaultValues: FormData = {
        ...FormDefaultData.loginDefaultValues(),
        email: searchParams.get('email')?.trim() || FormDefaultData.loginDefaultValues().email,
    };

    const form = useForm({
        defaultValues,
        validators: {
            onSubmit: formSchema.loginFormSchema(),
        },
        onSubmit: async ({ value }) => {
            await handleSubmit(value);
        },
    });

    const handleSubmit = async (user: { email: string; password: string }) => {
        try {
            const result = await signIn('credentials', {
                email: user.email,
                password: user.password,
                redirect: false,
            });
            if (result?.error) {
                failedAttemptsRef.current += 1;
                if (failedAttemptsRef.current >= 3) {
                    failedAttemptsRef.current = 0;
                    router.push(`${Routes.ForgotPassword}?reason=max-attempts`);
                    return;
                }
                openToast('Error', t('auth.loginFailed'), { type: EToastType.ERROR });
                return;
            }
            failedAttemptsRef.current = 0;
            const role = await waitForSessionRole();
            const callbackUrl = searchParams.get('callbackUrl')?.trim();
            const safeCallback =
                callbackUrl &&
                callbackUrl.startsWith('/') &&
                !callbackUrl.startsWith('//') &&
                (callbackUrl === Routes.Espace.enter || callbackUrl.startsWith(`${Routes.Espace.enter}/`))
                    ? callbackUrl
                    : null;
            if (safeCallback && (role === 'STUDENT' || !role)) {
                window.location.assign(safeCallback);
                return;
            }
            navigateHomeForRole(role);
        } catch (error) {
            failedAttemptsRef.current += 1;
            if (failedAttemptsRef.current >= 3) {
                failedAttemptsRef.current = 0;
                router.push(`${Routes.ForgotPassword}?reason=max-attempts`);
                return;
            }
            console.error(t('auth.loginFailed'), error);
            openToast('Error', t('auth.loginFailed'), { type: EToastType.ERROR });
        }
    };

    return (
        <div className="h-dvh max-h-dvh overflow-hidden">
            <TemplateEspaceLogin form={form} />
        </div>
    );
}
