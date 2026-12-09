'use client';

import { signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { useForm } from "@tanstack/react-form";
import { z } from "zod";
import TemplateLogin from '@/components/Templates/TemplateLogin/TemplateLogin';
import { FormSchema } from '@/common/Data/FormSchema';
import { FormDefaultData } from '@/common/Data/FormDefaultData';
import { useTranslations } from 'next-intl';
import { Routes } from '@/lib/routes';
import { navigateHomeForRole, waitForSessionRole } from '@/lib/session-home';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { carriedLoginEmail, forgetLoginEmail, carryLoginEmail, rememberAuthOrigin } from '@/lib/auth-origin';
import { clearEspaceDeviceData } from '@/lib/espace-device';

export default function LoginPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const failedAttemptsRef = useRef(0) as { current: number };
    const t = useTranslations();
    const tAuth = useTranslations('auth');
    const [loginError, setLoginError] = useState<string | null>(null);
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

    useEffect(() => {
        // Reaching a sign-in page means signed out: nothing of a student's stays on the device.
        clearEspaceDeviceData();
        rememberAuthOrigin('staff');
        const carried = carriedLoginEmail();
        if (carried && !form.state.values.email) form.setFieldValue('email', carried);
    }, [form]);

    /** Counts a refused sign-in; the third one goes to the password reset, keeping the email. */
    const registerFailure = (email: string, message: string) => {
        failedAttemptsRef.current += 1;
        if (failedAttemptsRef.current >= 3) {
            failedAttemptsRef.current = 0;
            carryLoginEmail(email);
            router.push(`${Routes.ForgotPassword}?reason=max-attempts`);
            return;
        }
        setLoginError(message);
    };

    const handleSubmit = async (user: { email: string, password: string }) => {
        setLoginError(null);
        try {
            const result = await signIn('credentials', {
                email: user.email,
                password: user.password,
                redirect: false,
            });
            if (result?.error) {
                // No connection is not a wrong password: say so, and do not count it as an attempt.
                if (typeof navigator !== 'undefined' && !navigator.onLine) {
                    setLoginError(t('auth.noConnection'));
                    return;
                }
                registerFailure(user.email, t('auth.loginFailed'));
                return;
            }
            failedAttemptsRef.current = 0;
            forgetLoginEmail();
            const role = await waitForSessionRole();
            navigateHomeForRole(role);
        } catch (error) {
            console.error(t('auth.loginFailed'), error);
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                setLoginError(t('auth.noConnection'));
                return;
            }
            registerFailure(user.email, t('auth.loginFailed'));
        }
    };

    return (
        <TemplateLogin form={form} errorMessage={loginError} />
    );
}
