'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { AnyFieldApi, AnyFormState } from '@tanstack/react-form';
import Input from '@/components/Primitives/Input/Input';
import Button from '@/components/Primitives/Button/Button';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import Label from '@/components/Primitives/Label/Label';
import AuthStudentPanel from '@/components/Templates/AuthStudentPanel/AuthStudentPanel';
import { ITemplateLogin } from '@/interfaces';
import { EButtonSize, EButtonType, EInputType, EVariantLabel } from '@/Enum/Enum';
import { Link } from '@/i18n/navigation';
import { carryLoginEmail } from '@/lib/auth-origin';
import { focusFirstInvalid } from '@/lib/focus-invalid';
import { Routes, safeEspaceEnterCallback } from '@/lib/routes';

const TemplateEspaceLogin: React.FC<ITemplateLogin & { errorMessage?: string | null }> = ({ form, errorMessage }) => {
    const t = useTranslations();
    const tLogin = useTranslations('espace.login');
    const searchParams = useSearchParams();
    const enterCallback = safeEspaceEnterCallback(searchParams.get('callbackUrl'));
    const registerHref = enterCallback
        ? `${Routes.Espace.register}?callbackUrl=${encodeURIComponent(enterCallback)}`
        : Routes.Espace.register;

    return (
        <div className="grid min-h-dvh bg-white transition-colors duration-200 laptop:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <AuthStudentPanel />

            <main className="flex flex-col p-4 sm:p-6">
                <div className="flex items-center justify-end gap-2">
                    <LanguageSwitcher menuPlacement="top" className="w-auto" />
                    <ThemeToggle />
                </div>

                <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
                    <div className="mb-8 flex flex-col items-start gap-3">
                        <BrandLogo
                            alt="Biblio Squad"
                            width={180}
                            height={42}
                            className="h-10 w-auto object-contain"
                            priority
                        />
                        <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="mt-6 block">
                            {tLogin('title')}
                        </Label>
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                            {tLogin('subtitle')}
                        </Label>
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
                                    containerClassName="mb-4"
                                    label={t('auth.email')}
                                    placeholder={t('auth.enterYourEmail')}
                                    value={state.value}
                                    id="espace-login-email"
                                    autoComplete="username"
                                    type={EInputType.email}
                                    onChange={(e) => handleChange(e.target.value)}
                                    hintText={state.meta.errors[0]?.message}
                                    error={state.meta.errors[0]}
                                    required
                                />
                            )}
                        </form.Field>

                        <form.Field name="password">
                            {({ state, handleChange }: AnyFieldApi) => (
                                <Input
                                    containerClassName="mb-1"
                                    label={t('auth.password')}
                                    isPassword={true}
                                    type={EInputType.password}
                                    placeholder={t('auth.enterYourPassword')}
                                    value={state.value}
                                    id="espace-login-password"
                                    autoComplete="current-password"
                                    onChange={(e) => handleChange(e.target.value)}
                                    hintText={state.meta.errors[0]?.message}
                                    error={state.meta.errors[0]}
                                    required
                                />
                            )}
                        </form.Field>

                        <div className="mb-3 flex justify-end">
                            <Link
                                href={`${Routes.ForgotPassword}?from=espace`}
                                onClick={() => carryLoginEmail(form.state.values.email)}
                                className="inline-flex min-h-11 items-center text-xs font-medium text-gray-500 transition-colors hover:text-primary-600"
                            >
                                {t('auth.forgotPasswordTitle')}
                            </Link>
                        </div>

                        {errorMessage ? (
                            <div
                                role="alert"
                                className="mb-4 rounded-xl border border-danger-100 bg-danger-25 px-4 py-3 text-sm font-medium text-danger-700"
                            >
                                {errorMessage}
                            </div>
                        ) : null}

                        <form.Subscribe selector={(state: AnyFormState) => state.isSubmitting}>
                            {(isSubmitting: boolean) => (
                                <Button
                                    id="espace-login-submit"
                                    htmlType="submit"
                                    type={EButtonType.primary}
                                    size={EButtonSize.medium}
                                    className="h-11 w-full justify-center rounded-xl"
                                    isLoading={isSubmitting}
                                    loadingText={t('common.signingIn')}
                                    text={t('auth.signIn')}
                                />
                            )}
                        </form.Subscribe>
                    </form>

                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-6 block text-center">
                        {tLogin('noAccount')}{' '}
                        <Link href={registerHref} className="font-semibold text-primary-600">
                            {tLogin('createAccount')}
                        </Link>
                    </Label>
                </div>
            </main>
        </div>
    );
};

export default TemplateEspaceLogin;
