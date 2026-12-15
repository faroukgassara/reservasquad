'use client';

import { clearEspaceDeviceData } from '@/lib/espace-device';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EInputType, EToastType, EVariantLabel } from '@/Enum/Enum';
import { Link, useRouter } from '@/i18n/navigation';
import { registerStudent } from '@/lib/auth-api';
import { carryLoginEmail, rememberAuthOrigin } from '@/lib/auth-origin';
import { focusFirstInvalid } from '@/lib/focus-invalid';
import { Routes, safeEspaceEnterCallback } from '@/lib/routes';
import { navigateHomeForRole, waitForSessionRole } from '@/lib/session-home';

/** At least 6 digits once spaces, dashes and a leading + are ignored. */
const PHONE_PATTERN = /^\+?[\d\s-]{6,40}$/;

export default function StudentRegisterPage() {
    const t = useTranslations();
    const tCommon = useTranslations('common');
    const tEspace = useTranslations('espace.register');
    const tReferral = useTranslations('espace.referral');
    const router = useRouter();
    // Opened from a friend's share link (?ref=CODE): the server checks the code when the account is created.
    const searchParams = useSearchParams();
    const rawReferral = searchParams.get('ref')?.trim().toUpperCase() ?? '';
    const referralCode = /^[A-Z0-9]{6,16}$/.test(rawReferral) ? rawReferral : null;
    const enterCallback = safeEspaceEnterCallback(searchParams.get('callbackUrl'));
    const loginHref = enterCallback
        ? `${Routes.Espace.login}?callbackUrl=${encodeURIComponent(enterCallback)}`
        : Routes.Espace.login;
    const { openToast } = useToast();
    const [submitting, setSubmitting] = useState(false);
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [cin, setCin] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [submitError, setSubmitError] = useState<string | null>(null);

    useEffect(() => rememberAuthOrigin('espace'), []);

    const validate = () => {
        const next: Record<string, string> = {};
        if (!firstName.trim()) next.firstName = tEspace('validation.firstName');
        if (!lastName.trim()) next.lastName = tEspace('validation.lastName');
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            next.email = t('auth.validation.invalidEmail');
        }
        const phoneValue = phone.trim();
        if (!phoneValue || !PHONE_PATTERN.test(phoneValue) || phoneValue.replace(/\D/g, '').length < 6) {
            next.phone = tEspace('validation.phone');
        }
        const cinValue = cin.trim();
        if (cinValue && !/^\d{8}$/.test(cinValue)) {
            next.cin = tEspace('validation.cin');
        }
        // Student passwords only need to be filled in (no length or character rules).
        if (!password) next.password = t('auth.validation.passwordRequired');
        if (password !== confirmPassword) {
            next.confirmPassword = t('auth.validation.passwordsDoNotMatch');
        }
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleSubmit = async (form: HTMLFormElement) => {
        if (submitting) return;
        setSubmitError(null);
        if (!validate()) {
            focusFirstInvalid(form);
            return;
        }
        setSubmitting(true);
        try {
            const result = await registerStudent({
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                email: email.trim(),
                phone: phone.trim(),
                cin: cin.trim() || undefined,
                password,
                referralCode: referralCode ?? undefined,
            });

            // An existing till customer (same email) still confirms by email before signing in.
            if (!result.activated) {
                openToast(t('common.success'), tEspace('success'), { type: EToastType.SUCCESS });
                carryLoginEmail(result.email);
                router.push(loginHref);
                return;
            }

            // New student: the account is active, so sign in with the password just chosen.
            // Whatever the last person left on this device (cart, door pass) must not carry over.
            clearEspaceDeviceData();
            const signedIn = await signIn('credentials', { email: result.email, password, redirect: false });
            if (signedIn?.error) {
                carryLoginEmail(result.email);
                router.push(loginHref);
                return;
            }
            openToast(t('common.success'), tEspace('signedIn'), { type: EToastType.SUCCESS });
            if (enterCallback) {
                window.location.assign(enterCallback);
                return;
            }
            navigateHomeForRole(await waitForSessionRole());
        } catch (error) {
            // Stays above the button: a toast alone is easy to miss on a long form.
            setSubmitError(error instanceof Error ? error.message : tEspace('failed'));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        // Phones scroll the whole page; only the two-column desktop layout is fixed to the screen.
        <div className="min-h-dvh bg-white transition-colors duration-200 laptop:grid laptop:h-dvh laptop:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] laptop:overflow-hidden">
            <aside className="relative hidden flex-col justify-end gap-8 overflow-hidden bg-primary-700 px-12 pb-12 pt-20 laptop:flex xl:px-16">
                <span aria-hidden className="ds-bookmark absolute start-12 top-0 h-16 w-6 bg-accent-500 xl:start-16" />
                <Label as="p" variant={EVariantLabel.h2} color="text-white" className="block max-w-md">
                    {tEspace('panelTitle')}
                </Label>
                <ul className="flex max-w-md flex-col">
                    {(['panelQr', 'panelPoints', 'panelMembership'] as const).map((key) => (
                        <li key={key} className="border-t border-primary-500 py-3">
                            <Label as="span" variant={EVariantLabel.h6} color="text-primary-100">
                                {tEspace(key)}
                            </Label>
                        </li>
                    ))}
                </ul>
            </aside>

            <div className="flex min-h-dvh flex-col laptop:min-h-0 laptop:overflow-y-auto">
                <header className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-8 sm:pt-6">
                    <Link href={loginHref} aria-label={t('common.brandLogoAlt')} className="shrink-0">
                        <BrandLogo
                            alt={t('common.brandLogoAlt')}
                            width={150}
                            height={36}
                            className="h-7 w-auto object-contain sm:h-8"
                            priority
                        />
                    </Link>
                    <div className="flex items-center gap-2">
                        <LanguageSwitcher flag menuPlacement="top" className="sm:hidden" />
                        <LanguageSwitcher menuPlacement="top" className="hidden w-auto sm:flex" />
                        <ThemeToggle />
                    </div>
                </header>

                <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-5 pb-10 pt-8 sm:px-8">
                    <Label as="h1" variant={EVariantLabel.h4} color="text-gray-900" className="block">
                        {tEspace('title')}
                    </Label>
                    <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1.5 block">
                        {tEspace('subtitle')}
                    </Label>

                    {referralCode ? (
                        <div className="mt-5 rounded-xl border border-success-100 bg-success-50 px-4 py-3">
                            <Label variant={EVariantLabel.bodySmall} color="text-success-700" className="block font-semibold">
                                {tReferral('registerBannerTitle')}
                            </Label>
                            <Label variant={EVariantLabel.caption} color="text-success-700" className="block">
                                {tReferral('registerBannerBody')}
                            </Label>
                        </div>
                    ) : null}

                    <form
                        className="mt-7 flex w-full flex-col gap-4"
                        noValidate
                        onSubmit={(e) => {
                            e.preventDefault();
                            void handleSubmit(e.currentTarget);
                        }}
                    >
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                id="student-register-firstName"
                                autoComplete="given-name"
                                label={t('auth.firstName')}
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                hintText={errors.firstName}
                                error={Boolean(errors.firstName)}
                                required
                            />
                            <Input
                                id="student-register-lastName"
                                autoComplete="family-name"
                                label={t('auth.lastName')}
                                value={lastName}
                                onChange={(e) => setLastName(e.target.value)}
                                hintText={errors.lastName}
                                error={Boolean(errors.lastName)}
                                required
                            />
                        </div>
                        <Input
                            id="student-register-email"
                            autoComplete="email"
                            type={EInputType.email}
                            label={t('auth.email')}
                            placeholder={t('auth.enterYourEmail')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            hintText={errors.email}
                            error={Boolean(errors.email)}
                            required
                        />
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Input
                                id="student-register-phone"
                                autoComplete="tel"
                                type={EInputType.tel}
                                label={tEspace('phone')}
                                placeholder={tEspace('phonePlaceholder')}
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                hintText={errors.phone}
                                error={Boolean(errors.phone)}
                                required
                            />
                            <Input
                                id="student-register-cin"
                                label={tEspace('cin')}
                                placeholder={tEspace('cinPlaceholder')}
                                value={cin}
                                onChange={(e) => setCin(e.target.value)}
                                hintText={errors.cin}
                                error={Boolean(errors.cin)}
                            />
                        </div>
                        <Input
                            id="student-register-password"
                            autoComplete="new-password"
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
                            id="student-register-confirmPassword"
                            autoComplete="new-password"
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
                                className="rounded-xl border border-danger-100 bg-danger-25 px-4 py-3 text-sm font-medium text-danger-700"
                            >
                                {submitError}
                            </div>
                        ) : null}

                        <Button
                            id="student-register-submit"
                            htmlType="submit"
                            type={EButtonType.primary}
                            size={EButtonSize.medium}
                            className="mt-2 h-11 w-full justify-center rounded-xl"
                            text={tEspace('submit')}
                            isLoading={submitting}
                            loadingText={tCommon('processing')}
                        />
                    </form>

                    <div className="mt-6 flex flex-col items-center gap-2 text-center">
                        <Label variant={EVariantLabel.bodySmall} color="text-gray-500">
                            {tEspace('haveAccount')}{' '}
                            <Link href={loginHref} className="font-semibold text-primary-600">
                                {t('auth.signIn')}
                            </Link>
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-400" className="max-w-xs">
                            {tEspace('existingClientHint')}
                        </Label>
                    </div>
                </main>
            </div>
        </div>
    );
}
