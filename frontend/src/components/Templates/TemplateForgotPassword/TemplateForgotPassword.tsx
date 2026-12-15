'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { AnyFieldApi, AnyFormState } from '@tanstack/react-form';
import Input from '@/components/Primitives/Input/Input';
import Button from '@/components/Primitives/Button/Button';
import AuthCardLayout from '@/components/Templates/AuthCardLayout/AuthCardLayout';
import { ITemplateForgotPassword } from '@/interfaces';
import { EButtonSize, EButtonType, ESize, IconComponentsEnum, EInputType } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { carryLoginEmail, useAuthOrigin } from '@/lib/auth-origin';
import { focusFirstInvalid } from '@/lib/focus-invalid';

const TemplateForgotPassword: React.FC<ITemplateForgotPassword> = ({
    form,
    showMaxAttemptsHint = false,
}) => {
    const t = useTranslations();
    const { isStudent, loginPath } = useAuthOrigin();

    return (
        <AuthCardLayout isStudent={isStudent}>
            <div className="mb-6 flex flex-col items-center text-center">
                <h1 className="text-base font-semibold text-gray-900 sm:text-lg">
                    {t('auth.forgotPasswordTitle')}
                </h1>
                {showMaxAttemptsHint && (
                    <p role="alert" className="mt-1.5 text-xs text-danger-600">
                        {t('auth.loginAttemptsExceeded')}
                    </p>
                )}
            </div>

            <form
                className="w-full"
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const element = e.currentTarget;
                    void form.handleSubmit().then(() => focusFirstInvalid(element));
                }}
            >
                <form.Field name="email">
                    {({ state, handleChange }: AnyFieldApi) => (
                        <Input
                            containerClassName="mb-3"
                            label={t('auth.email')}
                            placeholder={t('auth.enterYourEmail')}
                            value={state.value}
                            id="forgot-password-email"
                            autoComplete="email"
                            type={EInputType.email}
                            onChange={(e) => handleChange(e.target.value)}
                            hintText={state.meta.errors[0]?.message}
                            error={state.meta.errors[0]}
                            required
                        />
                    )}
                </form.Field>

                <div className="mb-4 flex justify-end">
                    <Link
                        href={loginPath}
                        onClick={() => carryLoginEmail(form.state.values.email)}
                        className="inline-flex min-h-11 items-center text-xs font-medium text-gray-500 transition-colors hover:text-primary-600"
                    >
                        {t('auth.backToLogin')}
                    </Link>
                </div>

                <form.Subscribe selector={(state: AnyFormState) => state.isSubmitting}>
                    {(isSubmitting: boolean) => (
                        <Button
                            id="forgot-password-submit-btn"
                            htmlType="submit"
                            type={EButtonType.primary}
                            size={EButtonSize.medium}
                            icon={{
                                name: IconComponentsEnum.arrowRight,
                                size: ESize.xs,
                                color: 'text-white',
                            }}
                            iconPosition="right"
                            className="h-11 w-full justify-center rounded-xl font-medium rtl:[&_svg]:-scale-x-100"
                            isLoading={isSubmitting}
                            loadingText={t('common.sending')}
                            text={t('auth.send')}
                        />
                    )}
                </form.Subscribe>
            </form>
        </AuthCardLayout>
    );
};

export default TemplateForgotPassword;
