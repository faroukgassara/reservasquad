'use client';

import React from 'react';
import { useTranslations } from 'next-intl';
import type { AnyFieldApi, AnyFormState } from '@tanstack/react-form';
import Input from '@/components/Primitives/Input/Input';
import Button from '@/components/Primitives/Button/Button';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import AuthCardLayout from '@/components/Templates/AuthCardLayout/AuthCardLayout';
import { ITemplateResetPassword } from '@/interfaces';
import { EButtonSize, EButtonType, EInputType, ESize, IconComponentsEnum } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { useAuthOrigin } from '@/lib/auth-origin';
import { focusFirstInvalid } from '@/lib/focus-invalid';

type TemplateResetPasswordProps = Omit<ITemplateResetPassword, 'variant'> & {
    /** `error`: the link could not be checked (network or server), which says nothing about the link. */
    variant: 'valid' | 'invalid' | 'error';
    onRetry?: () => void;
};

const TemplateResetPassword: React.FC<TemplateResetPasswordProps> = ({
    variant,
    form,
    isTokenValid = false,
    isValidatingToken = false,
    onCancel,
    onBackToForgotPassword,
    onRetry,
}) => {
    const t = useTranslations();
    const { isStudent, loginPath } = useAuthOrigin();

    const backToLogin = (
        <Link
            href={loginPath}
            className="inline-flex min-h-11 items-center text-xs font-medium text-gray-500 transition-colors hover:text-primary-600"
        >
            {t('auth.backToLogin')}
        </Link>
    );

    if (variant === 'error') {
        return (
            <AuthCardLayout isStudent={isStudent}>
                <h1 className="mb-4 text-center text-base font-semibold text-gray-900 sm:text-lg">
                    {t('auth.resetPasswordTitle')}
                </h1>
                <ErrorState onRetry={onRetry} />
                <div className="mt-3 flex justify-center">{backToLogin}</div>
            </AuthCardLayout>
        );
    }

    if (variant === 'invalid') {
        return (
            <AuthCardLayout isStudent={isStudent}>
                <h1 className="mb-2 text-center text-base font-semibold text-danger-600 sm:text-lg">
                    {t('auth.invalidResetToken')}
                </h1>
                <div className="mt-6">
                    <Button
                        id="invalid-token-back-forgot-password-btn"
                        className="h-11 w-full justify-center rounded-xl font-medium"
                        type={EButtonType.primary}
                        size={EButtonSize.medium}
                        onClick={onBackToForgotPassword}
                        text={t('auth.forgotPassword')}
                    />
                </div>
                <div className="mt-3 flex justify-center">{backToLogin}</div>
            </AuthCardLayout>
        );
    }

    if (!form) return null;

    return (
        <AuthCardLayout isStudent={isStudent}>
            <h1 className="mb-6 text-center text-base font-semibold text-gray-900 sm:text-lg">
                {t('auth.resetPasswordTitle')}
            </h1>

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
                <form.Field name="newPassword">
                    {({ state, handleChange }: AnyFieldApi) => (
                        <Input
                            containerClassName="mb-4"
                            label={t('auth.newPassword')}
                            placeholder={t('auth.enterYourNewPassword')}
                            value={state.value}
                            id="reset-password-new-password"
                            autoComplete="new-password"
                            isPassword={true}
                            type={EInputType.password}
                            onChange={(e) => handleChange(e.target.value)}
                            hintText={state.meta.errors[0]?.message}
                            error={state.meta.errors[0]}
                            required
                        />
                    )}
                </form.Field>

                <form.Field name="confirmPassword">
                    {({ state, handleChange }: AnyFieldApi) => (
                        <Input
                            containerClassName="mb-2"
                            label={t('auth.confirmPassword')}
                            placeholder={t('auth.confirmYourPassword')}
                            value={state.value}
                            id="reset-password-confirm-password"
                            autoComplete="new-password"
                            isPassword={true}
                            type={EInputType.password}
                            onChange={(e) => handleChange(e.target.value)}
                            hintText={state.meta.errors[0]?.message}
                            error={state.meta.errors[0]}
                            required
                        />
                    )}
                </form.Field>

                <div className="mb-4 flex justify-end">{backToLogin}</div>

                <form.Subscribe selector={(state: AnyFormState) => state.isSubmitting}>
                    {(isSubmitting: boolean) => (
                        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center">
                            <Button
                                id="reset-password-cancel-btn"
                                className="h-11 w-full justify-center rounded-xl font-medium sm:w-1/2"
                                type={EButtonType.secondary}
                                size={EButtonSize.medium}
                                onClick={() => onCancel?.()}
                                text={t('common.cancel')}
                            />
                            <Button
                                id="reset-password-submit-btn"
                                htmlType="submit"
                                type={EButtonType.primary}
                                size={EButtonSize.medium}
                                icon={{
                                    name: IconComponentsEnum.arrowRight,
                                    size: ESize.xs,
                                    color: 'text-white',
                                }}
                                iconPosition="right"
                                className="h-11 w-full justify-center rounded-xl font-medium rtl:[&_svg]:-scale-x-100 sm:w-1/2"
                                disabled={!isTokenValid || isValidatingToken}
                                isLoading={isSubmitting || isValidatingToken}
                                loadingText={t('common.saving')}
                                text={t('common.save')}
                            />
                        </div>
                    )}
                </form.Subscribe>
            </form>
        </AuthCardLayout>
    );
};

export default TemplateResetPassword;
