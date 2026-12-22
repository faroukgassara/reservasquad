'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import EspacePushSettings from '@/components/Organisms/Espace/EspacePushSettings';
import { Link } from '@/i18n/navigation';
import { Routes } from '@/lib/routes';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EInputType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import {
    getPwaServerSnapshot,
    getPwaSnapshot,
    isIosDevice,
    promptPwaInstall,
    subscribePwa,
} from '@/lib/pwa';
import { signOutStudent } from '@/lib/espace-device';
import { focusFirstInvalid } from '@/lib/focus-invalid';
import {
    changeStudentPassword,
    fetchStudentMe,
    updateStudentProfile,
    uploadStudentAvatar,
} from '@/lib/student-api';
import { formatDateNumeric } from '@/lib/format';

const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

function InstallApp() {
    const t = useTranslations('espace.profil');
    const pwa = useSyncExternalStore(subscribePwa, getPwaSnapshot, getPwaServerSnapshot);

    if (pwa.isInstalled) return null;

    if (pwa.canPrompt) {
        return (
            <Div className="mt-6 border-t border-gray-200 pt-6">
                <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                    {t('installTitle')}
                </Label>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mb-4 mt-1 block">
                    {t('installBody')}
                </Label>
                <Button
                    id="espace-profil-install"
                    type={EButtonType.primary}
                    text={t('installAction')}
                    className="w-full justify-center tablet:w-auto"
                    onClick={() => void promptPwaInstall()}
                />
            </Div>
        );
    }

    if (isIosDevice()) {
        return (
            <Div className="mt-6 border-t border-gray-200 pt-6">
                <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                    {t('installTitle')}
                </Label>
                <Label variant={EVariantLabel.bodySmall} color="text-gray-500" className="mt-1 block">
                    {t('installIos')}
                </Label>
            </Div>
        );
    }

    return null;
}

export default function EspaceProfilPage() {
    const t = useTranslations('espace');
    const tAuth = useTranslations('auth');
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const { data, isLoading, refetch } = useQuery({
        queryKey: ['student-me'],
        queryFn: fetchStudentMe,
    });

    const [leaving, setLeaving] = useState(false);
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [cin, setCin] = useState('');
    const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
    const [isPasswordOpen, setPasswordOpen] = useState(false);

    // Filled during render when new data arrives, so the old values never flash.
    const [shownProfile, setShownProfile] = useState<NonNullable<typeof data>['profile']>();
    if (data?.profile && data.profile !== shownProfile) {
        setShownProfile(data.profile);
        setFirstName(data.profile.firstName);
        setLastName(data.profile.lastName);
        setEmail(data.profile.email);
        setPhone(data.profile.phone ?? '');
        setCin(data.profile.cin ?? '');
    }

    const profileMutation = useMutation({
        mutationFn: updateStudentProfile,
        onSuccess: async (next) => {
            queryClient.setQueryData(['student-me'], next);
            openToast(tCommon('success'), t('profil.profileSaved'), { type: EToastType.SUCCESS });
        },
        onError: (err: Error) => {
            openToast(tCommon('error'), err.message || t('profil.profileFailed'), {
                type: EToastType.ERROR,
            });
        },
    });

    const passwordMutation = useMutation({
        mutationFn: changeStudentPassword,
        onSuccess: () => {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setPasswordErrors({});
            // The backend revokes every session on a password change, this one included.
            openToast(tCommon('success'), t('profil.passwordSavedSignIn'), { type: EToastType.SUCCESS });
            void signOutStudent('passwordChanged');
        },
        onError: (err: Error) => {
            openToast(tCommon('error'), err.message || t('profil.passwordFailed'), {
                type: EToastType.ERROR,
            });
        },
    });

    const avatarMutation = useMutation({
        mutationFn: uploadStudentAvatar,
        onSuccess: async (next) => {
            queryClient.setQueryData(['student-me'], next);
            openToast(tCommon('success'), t('profil.photoSaved'), { type: EToastType.SUCCESS });
        },
        onError: (err: Error) => {
            openToast(tCommon('error'), err.message || t('profil.photoFailed'), {
                type: EToastType.ERROR,
            });
        },
    });

    if (isLoading) {
        return (
            <Div className="flex justify-center py-24">
                <h1 className="sr-only">{t('profil.title')}</h1>
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    if (!data) {
        return (
            <Div className="py-10">
                <h1 className="sr-only">{t('profil.title')}</h1>
                <ErrorState message={t('loadError')} onRetry={() => void refetch()} />
            </Div>
        );
    }

    const { profile, subscription, points } = data;

    let subscriptionValue = t('profil.noSubscription');
    if (subscription) {
        subscriptionValue = subscription.isExpired ? t('profil.subscriptionExpired') : subscription.productName;
    }

    const validateProfile = () => {
        const next: Record<string, string> = {};
        if (!firstName.trim()) next.firstName = t('profil.validation.firstName');
        if (!lastName.trim()) next.lastName = t('profil.validation.lastName');
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            next.email = tAuth('validation.invalidEmail');
        }
        const cinValue = cin.trim();
        if (cinValue && !/^\d{8}$/.test(cinValue)) {
            next.cin = t('profil.validation.cin');
        }
        setProfileErrors(next);
        return Object.keys(next).length === 0;
    };

    const validatePassword = () => {
        const next: Record<string, string> = {};
        if (!currentPassword) next.currentPassword = t('profil.validation.currentPassword');
        // Student passwords only need to be filled in (no length or character rules).
        if (!newPassword) next.newPassword = tAuth('validation.passwordRequired');
        if (newPassword !== confirmPassword) {
            next.confirmPassword = tAuth('validation.passwordsDoNotMatch');
        }
        setPasswordErrors(next);
        return Object.keys(next).length === 0;
    };

    const onPickPhoto = (file: File | undefined) => {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            openToast(tCommon('error'), t('profil.photoInvalid'), { type: EToastType.ERROR });
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            openToast(tCommon('error'), t('profil.photoTooLarge'), { type: EToastType.ERROR });
            return;
        }
        avatarMutation.mutate(file);
    };

    return (
        <Div className="mx-auto w-full max-w-6xl">
            <Label as="h1" variant={EVariantLabel.h3} color="text-gray-900" className="sr-only laptop:not-sr-only laptop:mb-5 laptop:block">
                {t('profil.title')}
            </Label>

            <Div className="rounded-2xl border border-gray-200 bg-white p-5 tablet:p-8">
                <Div className="flex flex-col items-center text-center tablet:flex-row tablet:items-center tablet:gap-5 tablet:text-start">
                    <Div className="relative">
                        <EspaceAvatar
                            firstName={profile.firstName}
                            lastName={profile.lastName}
                            imageUrl={profile.imageUrl}
                            tone="navy"
                            size="lg"
                        />
                        <button
                            type="button"
                            id="espace-profil-photo"
                            className="absolute -bottom-1 -end-1 flex size-9 items-center justify-center rounded-full border border-gray-200 bg-white text-primary-500 shadow-sm transition hover:bg-primary-25"
                            aria-label={t('profil.changePhoto')}
                            disabled={avatarMutation.isPending}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {avatarMutation.isPending ? (
                                <Spinner size={ESize.sm} color="text-primary-500" />
                            ) : (
                                <Icon name={IconComponentsEnum.edit} size={ESize.sm} color="text-primary-500" />
                            )}
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept={IMAGE_ACCEPT}
                            className="hidden"
                            onChange={(e) => {
                                onPickPhoto(e.target.files?.[0]);
                                e.target.value = '';
                            }}
                        />
                    </Div>
                    <Div className="mt-3 min-w-0 tablet:mt-0">
                        <Label as="p" variant={EVariantLabel.h5} color="text-gray-900" className="block">
                            {`${profile.firstName} ${profile.lastName}`.trim()}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                            {profile.email}
                        </Label>
                        <Button
                            id="espace-profil-change-photo"
                            type={EButtonType.tertiary}
                            text={t('profil.changePhoto')}
                            className="mt-2"
                            disabled={avatarMutation.isPending}
                            onClick={() => fileInputRef.current?.click()}
                        />
                    </Div>
                </Div>

                <Div className="mt-6 grid grid-cols-2 gap-3">
                    <Div className="rounded-2xl bg-primary-25 px-4 py-4 text-center">
                        <Label as="p" variant={EVariantLabel.h4} color="text-primary-500" className="block tabular-nums">
                            {points.balance}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                            {t('profil.points')}
                        </Label>
                    </Div>
                    <Div className="rounded-2xl bg-primary-25 px-4 py-4 text-center">
                        <Label as="p" variant={EVariantLabel.h4} color="text-primary-500" className="block tabular-nums">
                            {points.monthlyRank ? `#${points.monthlyRank}` : '—'}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                            {t('profil.rank')}
                        </Label>
                    </Div>
                </Div>

                <Div className="mt-4 divide-y divide-gray-200 border-y border-gray-200">
                    <Div className="flex items-start justify-between gap-4 py-3">
                        <Label variant={EVariantLabel.hint} color="text-gray-500" className="shrink-0">
                            {t('profil.subscription')}
                        </Label>
                        <Label
                            variant={EVariantLabel.bodySmall}
                            color="text-gray-900"
                            className="min-w-0 break-words text-end"
                        >
                            {subscriptionValue}
                        </Label>
                    </Div>
                    {subscription ? (
                        <Div className="flex items-start justify-between gap-4 py-3">
                            <Label variant={EVariantLabel.hint} color="text-gray-500" className="shrink-0">
                                {t('profil.validUntil')}
                            </Label>
                            <Label
                                variant={EVariantLabel.bodySmall}
                                color="text-gray-900"
                                className="min-w-0 break-words text-end"
                            >
                                {formatDateNumeric(subscription.endDate)}
                            </Label>
                        </Div>
                    ) : null}
                </Div>

                <form
                    className="mt-8"
                    noValidate
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (profileMutation.isPending) return;
                        if (!validateProfile()) {
                            focusFirstInvalid(event.currentTarget);
                            return;
                        }
                        // Emptied phone or ID are sent as such: the server clears them.
                        profileMutation.mutate({
                            firstName: firstName.trim(),
                            lastName: lastName.trim(),
                            email: email.trim(),
                            phone: phone.trim(),
                            cin: cin.trim(),
                        });
                    }}
                >
                    <Label as="h2" variant={EVariantLabel.h6} color="text-gray-900" className="block">
                        {t('profil.editInfo')}
                    </Label>
                    <Div className="mt-4 grid gap-3 tablet:grid-cols-2">
                        <Input
                            id="espace-profil-firstName"
                            autoComplete="given-name"
                            label={t('profil.firstName')}
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            hintText={profileErrors.firstName}
                            error={Boolean(profileErrors.firstName)}
                        />
                        <Input
                            id="espace-profil-lastName"
                            autoComplete="family-name"
                            label={t('profil.lastName')}
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            hintText={profileErrors.lastName}
                            error={Boolean(profileErrors.lastName)}
                        />
                        <Input
                            id="espace-profil-email"
                            autoComplete="email"
                            label={t('profil.email')}
                            type={EInputType.email}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            hintText={profileErrors.email}
                            error={Boolean(profileErrors.email)}
                        />
                        <Input
                            id="espace-profil-phone"
                            autoComplete="tel"
                            label={t('profil.phone')}
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                        />
                        <Input
                            id="espace-profil-cin"
                            label={t('profil.cin')}
                            value={cin}
                            onChange={(e) => setCin(e.target.value)}
                            hintText={profileErrors.cin}
                            error={Boolean(profileErrors.cin)}
                            containerClassName="tablet:col-span-2"
                        />
                    </Div>
                    <Button
                        id="espace-profil-save"
                        htmlType="submit"
                        type={EButtonType.primary}
                        text={t('profil.saveInfo')}
                        className="mt-4 w-full justify-center tablet:w-auto"
                        isLoading={profileMutation.isPending}
                        loadingText={tCommon('saving')}
                    />
                </form>

                <Div className="mt-6 border-t border-gray-200 pt-4">
                    <h2>
                        <button
                            type="button"
                            id="espace-profil-password-toggle"
                            aria-expanded={isPasswordOpen}
                            aria-controls="espace-profil-password-form"
                            onClick={() => setPasswordOpen((open) => !open)}
                            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 text-start text-base font-semibold text-gray-900"
                        >
                            {t('profil.changePassword')}
                            <Icon
                                name={IconComponentsEnum.chevronDown}
                                size={ESize.sm}
                                color="text-gray-500"
                                className={isPasswordOpen ? 'rotate-180' : undefined}
                            />
                        </button>
                    </h2>
                    <form
                        id="espace-profil-password-form"
                        hidden={!isPasswordOpen}
                        noValidate
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (passwordMutation.isPending) return;
                            if (!validatePassword()) {
                                focusFirstInvalid(event.currentTarget);
                                return;
                            }
                            passwordMutation.mutate({ currentPassword, newPassword });
                        }}
                    >
                    <Div className="mt-2 grid gap-3 tablet:grid-cols-2">
                        <Input
                            id="espace-profil-current-password"
                            autoComplete="current-password"
                            label={t('profil.currentPassword')}
                            isPassword
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            hintText={passwordErrors.currentPassword}
                            error={Boolean(passwordErrors.currentPassword)}
                            containerClassName="tablet:col-span-2"
                        />
                        <Input
                            id="espace-profil-new-password"
                            autoComplete="new-password"
                            label={t('profil.newPassword')}
                            isPassword
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            hintText={passwordErrors.newPassword}
                            error={Boolean(passwordErrors.newPassword)}
                        />
                        <Input
                            id="espace-profil-confirm-password"
                            autoComplete="new-password"
                            label={t('profil.confirmPassword')}
                            isPassword
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            hintText={passwordErrors.confirmPassword}
                            error={Boolean(passwordErrors.confirmPassword)}
                        />
                    </Div>
                    <Button
                        id="espace-profil-password-save"
                        htmlType="submit"
                        type={EButtonType.secondary}
                        text={t('profil.savePassword')}
                        className="mt-4 w-full justify-center tablet:w-auto"
                        isLoading={passwordMutation.isPending}
                        loadingText={tCommon('saving')}
                    />
                    </form>
                </Div>

                <InstallApp />

                <EspacePushSettings />

                <Link
                    href={Routes.Espace.infos}
                    id="espace-profil-infos"
                    className="mt-6 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3 transition-colors hover:border-gray-300"
                >
                    <Icon name={IconComponentsEnum.clock} size={ESize.md} color="text-primary-600" />
                    <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-gray-900">{t('infos.profileLink')}</span>
                        <span className="block text-xs text-gray-500">{t('infos.profileLinkHint')}</span>
                    </span>
                    <Icon
                        name={IconComponentsEnum.chevronRight}
                        size={ESize.sm}
                        color="text-gray-400"
                        className="shrink-0 rtl:rotate-180"
                    />
                </Link>

                <Button
                    id="espace-profil-signout"
                    type={EButtonType.secondary}
                    text={t('profil.signOut')}
                    className="mt-8 w-full justify-center tablet:w-auto"
                    isLoading={leaving}
                    loadingText={tCommon('signingOut')}
                    onClick={() => {
                        setLeaving(true);
                        void signOutStudent().catch(() => setLeaving(false));
                    }}
                />
            </Div>
        </Div>
    );
}
