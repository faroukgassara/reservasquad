'use client';

import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from "@tanstack/react-form";
import { z } from "zod";
import TemplateLogin from '@/components/Templates/TemplateLogin/TemplateLogin';
import { FormSchema } from '@/common/Data/FormSchema';
import { FormDefaultData } from '@/common/Data/FormDefaultData';
import { useTranslations } from 'next-intl';
import { Routes } from '@/lib/routes';
import { navigateHomeForRole, waitForSessionRole } from '@/lib/session-home';
import { useRef } from 'react';
import { EToastType } from '@/Enum/Enum';
import { useToast } from '@/contexts/ToastContext';

export default function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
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
            await handleSubmit(value)
        },
    });

    const handleSubmit = async (user: { email: string, password: string }) => {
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

                openToast('Error', t('auth.loginFailed'), {
                    type: EToastType.ERROR,
                });
            } else {
                failedAttemptsRef.current = 0;
                const role = await waitForSessionRole();
                navigateHomeForRole(role);
            }
        } catch (error) {
            failedAttemptsRef.current += 1;

            if (failedAttemptsRef.current >= 3) {
                failedAttemptsRef.current = 0;
                router.push(`${Routes.ForgotPassword}?reason=max-attempts`);
                return;
            }

            console.error(t('auth.loginFailed'), error);
            openToast('Error', 'error message !', {
                type: EToastType.ERROR,
            });
        }
    };

    return (
        <div className="h-dvh max-h-dvh overflow-hidden">
            <TemplateLogin form={form} />
        </div>
    );
}