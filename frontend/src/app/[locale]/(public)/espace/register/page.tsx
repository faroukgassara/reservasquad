'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import BrandLogo from '@/components/Primitives/BrandLogo/BrandLogo';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import LanguageSwitcher from '@/components/Primitives/LanguageSwitcher/LanguageSwitcher';
import ThemeToggle from '@/components/Primitives/ThemeToggle/ThemeToggle';
import { useToast } from '@/contexts/ToastContext';
import { EButtonSize, EButtonType, EInputType, EToastType, EVariantLabel } from '@/Enum/Enum';
import { registerStudent } from '@/lib/auth-api';
import { Routes } from '@/lib/routes';

const PASSWORD_COMPLEXITY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).+$/;

export default function StudentRegisterPage() {
    const t = useTranslations();
    const tEspace = useTranslations('espace.register');
    const router = useRouter();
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

    const validate = () => {
        const next: Record<string, string> = {};
        if (!firstName.trim()) next.firstName = tEspace('validation.firstName');
        if (!lastName.trim()) next.lastName = tEspace('validation.lastName');
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            next.email = t('auth.validation.invalidEmail');
        }
        const cinValue = cin.trim();
        if (cinValue && !/^\d{8}$/.test(cinValue)) {
            next.cin = tEspace('validation.cin');
        }
        if (password.length < 8) next.password = t('auth.validation.passwordMinLength');
        else if (!PASSWORD_COMPLEXITY.test(password)) {
            next.password = t('auth.validation.passwordSpecialChar');
        }
        if (password !== confirmPassword) {
            next.confirmPassword = t('auth.validation.passwordsDoNotMatch');
        }
        setErrors(next);
        return Object.keys(next).length === 0;
    };

    const handleSubmit = async () => {
        if (!validate()) return;
        setSubmitting(true);
        try {
            await registerStudent({
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                email: email.trim(),
                phone: phone.trim() || undefined,
                cin: cin.trim() || undefined,
                password,
            });
            openToast(t('common.success'), tEspace('success'), { type: EToastType.SUCCESS });
            router.push(Routes.Espace.login);
        } catch (error) {
            openToast(
                t('common.error'),
                error instanceof Error ? error.message : tEspace('failed'),
                { type: EToastType.ERROR },
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="grid h-dvh max-h-dvh overflow-hidden bg-white transition-colors duration-200 laptop:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <aside className="relative hidden flex-col justify-end gap-8 overflow-hidden bg-primary-700 px-12 pb-12 pt-20 laptop:flex xl:px-16">
                <span aria-hidden className="ds-bookmark absolute start-12 top-0 h-16 w-6 bg-accent-500 xl:start-16" />
                <Label variant={EVariantLabel.h2} color="text-white" className="block max-w-md">
                    {tEspace('panelTitle')}
                </Label>
                <ul className="flex max-w-md flex-col">
                    {(['panelQr', 'panelPoints', 'panelMembership'] as const).map((key) => (
                        <li key={key} className="border-t border-primary-500 py-3">
                            <Label variant={EVariantLabel.h6} color="text-primary-100">
                                {tEspace(key)}
                            </Label>
                        </li>
                    ))}
                </ul>
            </aside>

            <div className="flex min-h-0 flex-col overflow-hidden px-4 pb-4 pt-3 sm:px-6">
                <div className="flex shrink-0 items-center justify-end gap-2">
                    <LanguageSwitcher menuPlacement="top" className="w-auto" />
                    <ThemeToggle />
                </div>

                <div className="mx-auto flex w-full max-w-[440px] min-h-0 flex-1 flex-col justify-center">
                    <div className="mb-4 flex shrink-0 flex-col items-start gap-1">
                        <BrandLogo
                            alt={t('common.brandLogoAlt')}
                            width={150}
                            height={36}
                            className="h-8 w-auto object-contain"
                            priority
                        />
                        <Label variant={EVariantLabel.h5} color="text-gray-900" className="mt-3 block">
                            {tEspace('title')}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500">
                            {tEspace('subtitle')}
                        </Label>
                    </div>

                    <form
                        className="w-full shrink-0"
                        onSubmit={(e) => {
                            e.preventDefault();
                            void handleSubmit();
                        }}
                    >
                        <div className="grid gap-x-3 gap-y-0 tablet:grid-cols-2">
                            <Input
                                id="student-register-firstName"
                                containerClassName="mb-2.5"
                                label={t('auth.firstName')}
                                value={firstName}
                                onChange={(e) => setFirstName(e.target.value)}
                                hintText={errors.firstName}
                                error={Boolean(errors.firstName)}
                                required
                            />
                            <Input
                                id="student-register-lastName"
                                containerClassName="mb-2.5"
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
                            containerClassName="mb-2.5"
                            type={EInputType.email}
                            label={t('auth.email')}
                            placeholder={t('auth.enterYourEmail')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            hintText={errors.email}
                            error={Boolean(errors.email)}
                            required
                        />
                        <div className="grid gap-x-3 gap-y-0 tablet:grid-cols-2">
                            <Input
                                id="student-register-phone"
                                containerClassName="mb-2.5"
                                label={tEspace('phone')}
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                            />
                            <Input
                                id="student-register-cin"
                                containerClassName="mb-2.5"
                                label={tEspace('cin')}
                                placeholder={tEspace('cinPlaceholder')}
                                value={cin}
                                onChange={(e) => setCin(e.target.value)}
                                hintText={errors.cin}
                                error={Boolean(errors.cin)}
                            />
                        </div>
                        <div className="grid gap-x-3 gap-y-0 tablet:grid-cols-2">
                            <Input
                                id="student-register-password"
                                containerClassName="mb-2.5"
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
                                containerClassName="mb-3"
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
                        </div>

                        <Button
                            id="student-register-submit"
                            htmlType="submit"
                            type={EButtonType.primary}
                            size={EButtonSize.medium}
                            className="h-10 w-full justify-center rounded-xl"
                            text={tEspace('submit')}
                            isLoading={submitting}
                            onClick={() => void handleSubmit()}
                        />
                    </form>

                    <Label variant={EVariantLabel.caption} color="text-gray-500" className="mt-3 block shrink-0 text-center">
                        {tEspace('haveAccount')}{' '}
                        <Link href={Routes.Espace.login} className="font-semibold text-primary-600">
                            {t('auth.signIn')}
                        </Link>
                    </Label>
                    <Label variant={EVariantLabel.caption} color="text-gray-400" className="mt-1 block shrink-0 text-center">
                        {tEspace('existingClientHint')}
                    </Label>
                </div>
            </div>
        </div>
    );
}
