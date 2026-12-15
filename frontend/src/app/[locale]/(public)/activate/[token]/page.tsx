'use client';

import { FormEvent, useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Input from '@/components/Primitives/Input/Input';
import AuthCardLayout from '@/components/Templates/AuthCardLayout/AuthCardLayout';
import { EButtonSize, EButtonType } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { activateAccount } from '@/lib/auth-api';
import { carryLoginEmail, useAuthOrigin } from '@/lib/auth-origin';
import { focusFirstInvalid } from '@/lib/focus-invalid';
import { checkNewPassword } from '@/lib/password-rules';

type ActivationState = 'form' | 'success' | 'error';

export default function ActivateAccountPage() {
    const t = useTranslations('auth');
    const tCommon = useTranslations('common');
    const params = useParams();
    const token = typeof params.token === 'string' ? params.token : '';
    const { isStudent, loginPath } = useAuthOrigin();
    const [state, setState] = useState<ActivationState>(token ? 'form' : 'error');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [fieldError, setFieldError] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (isSubmitting) return;
        const element = event.currentTarget;
        const rule = checkNewPassword(password, confirm);
        setFieldError(rule ? t(`validation.${rule}`) : null);
        setSubmitError(null);
        if (rule) {
            focusFirstInvalid(element);
            return;
        }

        setIsSubmitting(true);
        try {
            const result = await activateAccount(token, password);
            carryLoginEmail(result.email ?? '');
            setState('success');
        } catch (err) {
            const status = (err as { status?: number }).status;
            const message = err instanceof Error ? err.message : '';
            // Only a refused link is a dead end; anything else can be tried again from the form.
            if (status === 401 || status === 404 || (status === 400 && /activation link/i.test(message))) {
                setState('error');
            } else if (status === undefined) {
                setSubmitError(tCommon('errorStateBody'));
            } else {
                setSubmitError(status < 500 && message ? message : t('activateFailed'));
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    let title = t('setPasswordTitle');
    if (state === 'success') title = t('activateTitle');
    if (state === 'error') title = t('activateErrorTitle');

    let body = t('setPasswordSubtitle');
    if (state === 'success') body = t('setPasswordSuccess');
    if (state === 'error') body = t('invalidActivationToken');

    return (
        <AuthCardLayout isStudent={isStudent}>
            <div className="flex flex-col gap-1 text-center">
                <h1 className="text-base font-semibold text-gray-900 sm:text-lg">{title}</h1>
                <p className="text-sm text-gray-600">{body}</p>
            </div>

            {state === 'form' ? (
                <form className="mt-4 flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
                    <Input
                        id="activate-password"
                        autoComplete="new-password"
                        label={t('newPassword')}
                        placeholder={t('enterYourNewPassword')}
                        isPassword
                        required
                        value={password}
                        error={Boolean(fieldError)}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                    <Input
                        id="activate-password-confirm"
                        autoComplete="new-password"
                        label={t('confirmPassword')}
                        placeholder={t('confirmYourPassword')}
                        isPassword
                        required
                        value={confirm}
                        error={Boolean(fieldError)}
                        hintText={fieldError ?? undefined}
                        onChange={(e) => setConfirm(e.target.value)}
                    />
                    {submitError ? (
                        <div
                            role="alert"
                            className="rounded-xl border border-danger-100 bg-danger-25 px-4 py-3 text-sm font-medium text-danger-700"
                        >
                            {submitError}
                        </div>
                    ) : null}
                    <Button
                        id="activate-submit"
                        htmlType="submit"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        text={t('setPasswordCta')}
                        isLoading={isSubmitting}
                        loadingText={tCommon('saving')}
                        className="h-11 w-full justify-center rounded-xl"
                    />
                </form>
            ) : (
                <div className="mt-6 flex justify-center">
                    <Link
                        id="activate-go-login"
                        href={loginPath}
                        className="ds-btn inline-flex min-h-11 items-center justify-center rounded-xl bg-primary-500 px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
                    >
                        {t('backToLogin')}
                    </Link>
                </div>
            )}
        </AuthCardLayout>
    );
}
