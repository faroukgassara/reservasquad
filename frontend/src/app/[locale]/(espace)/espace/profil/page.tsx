'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { signOut } from 'next-auth/react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import EspaceAvatar from '@/components/Organisms/Espace/EspaceAvatar';
import { useToast } from '@/contexts/ToastContext';
import { EButtonType, EInputType, ESize, EToastType, EVariantLabel, IconComponentsEnum } from '@/Enum/Enum';
import {
    getPwaServerSnapshot,
    getPwaSnapshot,
    isIosDevice,
    promptPwaInstall,
    subscribePwa,
} from '@/lib/pwa';
import { Routes } from '@/lib/routes';
import {
    changeStudentPassword,
    fetchStudentMe,
    updateStudentProfile,
    uploadStudentAvatar,
} from '@/lib/student-api';

const PASSWORD_COMPLEXITY = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[^A-Za-z0-9]).+$/;
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

function InstallApp() {
    const t = useTranslations('espace.profil');
    const pwa = useSyncExternalStore(subscribePwa, getPwaSnapshot, getPwaServerSnapshot);

    if (pwa.isInstalled) return null;

    if (pwa.canPrompt) {
        return (
            <Div className="mt-6 border-t border-gray-200 pt-6">
                <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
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
                <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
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
    const locale = useLocale();
    const { openToast } = useToast();
    const queryClient = useQueryClient();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const { data, isLoading, error, refetch, isFetching } = useQuery({
        queryKey: ['student-me'],
        queryFn: fetchStudentMe,
    });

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

    useEffect(() => {
        if (!data?.profile) return;
        setFirstName(data.profile.firstName);
        setLastName(data.profile.lastName);
        setEmail(data.profile.email);
        setPhone(data.profile.phone ?? '');
        setCin(data.profile.cin ?? '');
    }, [data?.profile]);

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
            void signOut({ callbackUrl: Routes.Espace.login });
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
                <Spinner size={ESize.lg} color="text-primary-500" />
            </Div>
        );
    }

    if (error || !data) {
        return (
            <Div className="flex flex-col items-center gap-4 px-2 py-16 text-center">
                <Label variant={EVariantLabel.body} color="text-gray-700">
                    {t('loadError')}
                </Label>
                <Button
                    id="espace-profil-retry"
                    type={EButtonType.primary}
                    text={t('retry')}
                    isLoading={isFetching}
                    onClick={() => void refetch()}
                />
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
        if (newPassword.length < 8) next.newPassword = tAuth('validation.passwordMinLength');
        else if (!PASSWORD_COMPLEXITY.test(newPassword)) {
            next.newPassword = tAuth('validation.passwordSpecialChar');
        }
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
            <Label variant={EVariantLabel.h3} color="text-gray-900" className="mb-5 hidden laptop:block">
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
                        <Label variant={EVariantLabel.h5} color="text-gray-900" className="block">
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
                        <Label variant={EVariantLabel.h4} color="text-primary-500" className="block tabular-nums">
                            {points.balance}
                        </Label>
                        <Label variant={EVariantLabel.caption} color="text-gray-500" className="block">
                            {t('profil.points')}
                        </Label>
                    </Div>
                    <Div className="rounded-2xl bg-primary-25 px-4 py-4 text-center">
                        <Label variant={EVariantLabel.h4} color="text-primary-500" className="block tabular-nums">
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
                                {new Date(subscription.endDate).toLocaleDateString(locale)}
                            </Label>
                        </Div>
                    ) : null}
                </Div>

                <Div className="mt-8">
                    <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
                        {t('profil.editInfo')}
                    </Label>
                    <Div className="mt-4 grid gap-3 tablet:grid-cols-2">
                        <Input
                            id="espace-profil-firstName"
                            label={t('profil.firstName')}
                            value={firstName}
                            onChange={(e) => setFirstName(e.target.value)}
                            hintText={profileErrors.firstName}
                            error={Boolean(profileErrors.firstName)}
                        />
                        <Input
                            id="espace-profil-lastName"
                            label={t('profil.lastName')}
                            value={lastName}
                            onChange={(e) => setLastName(e.target.value)}
                            hintText={profileErrors.lastName}
                            error={Boolean(profileErrors.lastName)}
                        />
                        <Input
                            id="espace-profil-email"
                            label={t('profil.email')}
                            type={EInputType.email}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            hintText={profileErrors.email}
                            error={Boolean(profileErrors.email)}
                        />
                        <Input
                            id="espace-profil-phone"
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
                        type={EButtonType.primary}
                        text={t('profil.saveInfo')}
                        className="mt-4 w-full justify-center tablet:w-auto"
                        isLoading={profileMutation.isPending}
                        onClick={() => {
                            if (!validateProfile()) return;
                            profileMutation.mutate({
                                firstName: firstName.trim(),
                                lastName: lastName.trim(),
                                email: email.trim(),
                                phone: phone.trim() || undefined,
                                cin: cin.trim() || undefined,
                            });
                        }}
                    />
                </Div>

                <Div className="mt-8 border-t border-gray-200 pt-8">
                    <Label variant={EVariantLabel.h6} color="text-gray-900" className="block">
                        {t('profil.changePassword')}
                    </Label>
                    <Div className="mt-4 grid gap-3 tablet:grid-cols-2">
                        <Input
                            id="espace-profil-current-password"
                            label={t('profil.currentPassword')}
                            type={EInputType.password}
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            hintText={passwordErrors.currentPassword}
                            error={Boolean(passwordErrors.currentPassword)}
                            containerClassName="tablet:col-span-2"
                        />
                        <Input
                            id="espace-profil-new-password"
                            label={t('profil.newPassword')}
                            type={EInputType.password}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            hintText={passwordErrors.newPassword}
                            error={Boolean(passwordErrors.newPassword)}
                        />
                        <Input
                            id="espace-profil-confirm-password"
                            label={t('profil.confirmPassword')}
                            type={EInputType.password}
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            hintText={passwordErrors.confirmPassword}
                            error={Boolean(passwordErrors.confirmPassword)}
                        />
                    </Div>
                    <Button
                        id="espace-profil-password-save"
                        type={EButtonType.secondary}
                        text={t('profil.savePassword')}
                        className="mt-4 w-full justify-center tablet:w-auto"
                        isLoading={passwordMutation.isPending}
                        onClick={() => {
                            if (!validatePassword()) return;
                            passwordMutation.mutate({ currentPassword, newPassword });
                        }}
                    />
                </Div>

                <InstallApp />

                <Button
                    id="espace-profil-signout"
                    type={EButtonType.secondary}
                    text={t('profil.signOut')}
                    className="mt-8 w-full justify-center tablet:w-auto"
                    onClick={() => void signOut({ callbackUrl: Routes.Espace.login })}
                />
            </Div>
        </Div>
    );
}
