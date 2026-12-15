'use client';

import { clearEspaceDeviceData } from '@/lib/espace-device';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import { Link, useRouter } from '@/i18n/navigation';
import { rememberAuthOrigin } from '@/lib/auth-origin';
import { focusFirstInvalid } from '@/lib/focus-invalid';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EInputType, ESize, EToastType, EVariantLabel } from '@/Enum/Enum';
import { completeEspaceJoin, fetchEspaceJoinInfo, resendEspaceJoinActivation } from '@/lib/student-api';
import { Routes } from '@/lib/routes';
import { navigateHomeForRole, waitForSessionRole } from '@/lib/session-home';


export default function EspaceJoinPage() {
    const t = useTranslations();
    const tCommon = useTranslations('common');
    const tJoin = useTranslations('espace.join');
    const params = useParams();
    const token = typeof params.token === 'string' ? params.token : '';
    const router = useRouter();
    const { openToast } = useToast();

    const infoQuery = useQuery({
        queryKey: ['espace-join', token],
        queryFn: () => fetchEspaceJoinInfo(token),
        enabled: Boolean(token),
        retry: false,
    });

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    useEffect(() => rememberAuthOrigin('espace'), []);

    const linkStatus = (infoQuery.error as (Error & { status?: number }) | null)?.status;
    // Only a refused token is a dead link; a failed request can simply be retried.
    const isDeadLink = !token || linkStatus === 400 || linkStatus === 404;
    const info = infoQuery.data;
    const needsEmail = Boolean(info?.needsEmail);

    const validate = () => {
        const next: Record<string, string> = {};
        if (needsEmail && (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
            next.email = t('auth.validation.invalidEmail');
        }
        // Student passwords only need to be filled in (no length or character rules).
        if (!password) next.password = t('auth.validation.passwordRequired');
        if (password !== confirmPassword) {
            next.confirmPassword = t('auth.validation.passwordsDoNotMatch');
        }
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleComplete = async (form: HTMLFormElement) => {
        if (submitting) return;
        setSubmitError(null);
        if (!validate()) {
            focusFirstInvalid(form);
            return;
        }
        setSubmitting(true);
        try {
            const result = await completeEspaceJoin(token, {
                password,
                email: needsEmail ? email.trim() : undefined,
            });
            // No email in the URL: it would land in browser history, server logs and Referer headers.
            if (result.action === 'login') {
                openToast(t('common.success'), tJoin('alreadyActive'), { type: EToastType.SUCCESS });
                router.push(Routes.Espace.login);
                return;
            }
            if (result.action === 'check_email') {
                openToast(t('common.success'), tJoin('resent', { email: result.email }), {
                    type: EToastType.SUCCESS,
                });
                return;
            }
            // The password was just chosen here: sign in with it instead of asking for it again.
            // Whatever the last person left on this device (cart, door pass) must not carry over.
            clearEspaceDeviceData();
            const signedIn = await signIn('credentials', {
                email: result.email,
                password,
                redirect: false,
            });
            if (signedIn?.error) {
                openToast(t('common.success'), tJoin('activated'), { type: EToastType.SUCCESS });
                router.push(Routes.Espace.login);
                return;
            }
            openToast(t('common.success'), tJoin('activatedSignedIn'), { type: EToastType.SUCCESS });
            navigateHomeForRole(await waitForSessionRole());
        } catch (error) {
            setSubmitError(error instanceof Error ? error.message : tJoin('failed'));
        } finally {
            setSubmitting(false);
        }
    };

    const handleResend = async () => {
        setSubmitting(true);
        try {
            const result = await resendEspaceJoinActivation(token);
            if (result.action === 'login') {
                openToast(t('common.success'), tJoin('alreadyActive'), { type: EToastType.SUCCESS });
                router.push(Routes.Espace.login);
                return;
            }
            openToast(t('common.success'), tJoin('resent', { email: result.email }), { type: EToastType.SUCCESS });
        } catch (error) {
            openToast(t('common.error'), error instanceof Error ? error.message : tJoin('resendFailed'), {
                type: EToastType.ERROR,
            });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="grid min-h-dvh bg-white transition-colors duration-200 laptop:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <aside className="relative hidden flex-col justify-end gap-10 overflow-hidden bg-primary-700 px-12 pb-14 pt-24 laptop:flex xl:px-16">
                <span aria-hidden className="ds-bookmark absolute start-12 top-0 h-16 w-6 bg-accent-500 xl:start-16" />
                <Label as="p" variant={EVariantLabel.h2} color="text-white" className="block max-w-md">
                    {tJoin('panelTitle')}
                </Label>
                <Label as="p" variant={EVariantLabel.h6} color="text-primary-100" className="max-w-md">
                    {tJoin('panelSubtitle')}
                </Label>
            </aside>

            <div className="flex flex-col p-4 sm:p-6">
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
                        {infoQuery.isLoading ? (
                            <Spinner size={ESize.lg} color="text-primary-500" />
                        ) : infoQuery.error && !isDeadLink ? (
                            <>
                                <h1 className="sr-only">{tJoin('panelTitle')}</h1>
                                <ErrorState onRetry={() => void infoQuery.refetch()} className="mt-4 w-full" />
                            </>
                        ) : !info ? (
                            <>
                                <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="mt-6 block">
                                    {tJoin('invalidTitle')}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {tJoin('invalidBody')}
                                </Label>
                                <Link href={Routes.Espace.login} className="mt-4 font-semibold text-primary-600">
                                    {t('auth.signIn')}
                                </Link>
                            </>
                        ) : info.status === 'ready' ? (
                            <>
                                <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="mt-6 block">
                                    {tJoin('readyTitle', { name: info.firstName })}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {tJoin('readyBody')}
                                </Label>
                                <Button
                                    id="espace-join-login"
                                    type={EButtonType.primary}
                                    size={EButtonSize.medium}
                                    className="mt-6 h-11 w-full justify-center rounded-xl"
                                    text={t('auth.signIn')}
                                    onClick={() => router.push(Routes.Espace.login)}
                                />
                            </>
                        ) : info.status === 'needs_activation' ? (
                            // An existing account is never re-passworded from the QR; its owner activates it by email.
                            <>
                                <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="mt-6 block">
                                    {tJoin('pendingTitle', { name: info.firstName })}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {tJoin('pendingBody', { email: info.email ?? '' })}
                                </Label>
                                <Button
                                    id="espace-join-resend"
                                    type={EButtonType.primary}
                                    size={EButtonSize.medium}
                                    className="mt-6 h-11 w-full justify-center rounded-xl"
                                    text={tJoin('resend')}
                                    isLoading={submitting}
                                    loadingText={tCommon('sending')}
                                    onClick={() => void handleResend()}
                                />
                                <Link href={Routes.Espace.login} className="mt-4 font-semibold text-primary-600">
                                    {t('auth.signIn')}
                                </Link>
                            </>
                        ) : (
                            <>
                                <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="mt-6 block">
                                    {tJoin('completeTitle', { name: info.firstName })}
                                </Label>
                                <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                                    {tJoin('completeSubtitle')}
                                </Label>

                                <form
                                    className="mt-6 w-full"
                                    noValidate
                                    onSubmit={(e) => {
                                        e.preventDefault();
                                        void handleComplete(e.currentTarget);
                                    }}
                                >
                                    {needsEmail ? (
                                        <Input
                                            id="espace-join-email"
                                            autoComplete="email"
                                            containerClassName="mb-4"
                                            type={EInputType.email}
                                            label={t('auth.email')}
                                            placeholder={t('auth.enterYourEmail')}
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            hintText={errors.email}
                                            error={Boolean(errors.email)}
                                            required
                                        />
                                    ) : info.email ? (
                                        <Label
                                            variant={EVariantLabel.bodySmall}
                                            color="text-gray-600"
                                            className="mb-4 block"
                                        >
                                            {info.email}
                                        </Label>
                                    ) : null}

                                    <Input
                                        id="espace-join-password"
                                        autoComplete="new-password"
                                        containerClassName="mb-4"
                                        label={t('auth.password')}
                                        isPassword
                                        type={EInputType.password}
                                        placeholder={t('auth.enterYourPassword')}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        hintText={errors.password}
                                        error={Boolean(errors.password)}
                                        required
                                    />
                                    <Input
                                        id="espace-join-confirm"
                                        autoComplete="new-password"
                                        containerClassName="mb-6"
                                        label={t('auth.confirmPassword')}
                                        isPassword
                                        type={EInputType.password}
                                        placeholder={t('auth.confirmYourPassword')}
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        hintText={errors.confirmPassword}
                                        error={Boolean(errors.confirmPassword)}
                                        required
                                    />
                                    {submitError ? (
                                        <div
                                            role="alert"
                                            className="mb-4 rounded-xl border border-danger-100 bg-danger-25 px-4 py-3 text-sm font-medium text-danger-700"
                                        >
                                            {submitError}
                                        </div>
                                    ) : null}
                                    <Button
                                        id="espace-join-submit"
                                        htmlType="submit"
                                        type={EButtonType.primary}
                                        size={EButtonSize.medium}
                                        className="h-11 w-full justify-center rounded-xl"
                                        text={tJoin('submit')}
                                        isLoading={submitting}
                                        loadingText={tCommon('processing')}
                                    />
                                </form>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
