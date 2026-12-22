'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import LayoutWrapper from '@/components/Layouts/LayoutWrapper';
import PosFormFooter from '@/components/Organisms/Pos/PosFormFooter';
import PosStatusPipeline from '@/components/Organisms/Pos/PosStatusPipeline';
import BackButton from '@/components/Primitives/BackButton/BackButton';
import Badge from '@/components/Primitives/Badge/Badge';
import Div from '@/components/Primitives/Div/Div';
import ErrorState from '@/components/Primitives/ErrorState/ErrorState';
import Label from '@/components/Primitives/Label/Label';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import type { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { EBadgeSize, EBadgeType, ESize, EVariantLabel } from '@/Enum/Enum';

interface PosDocumentLayoutProps {
    /** Prefix of the element ids: "sale", "invoice", "subscription". */
    id: string;
    /** Name of the section, above the document's own title. */
    section: string;
    title: string;
    /** The list this document belongs to: where back and cancel lead. */
    listHref: string;
    discard: ReturnType<typeof useLeaveGuard>;
    modal: ReactNode;
    failed: boolean;
    onRetry: () => void;
    loading: boolean;
    actions: ReactNode;
    steps: { key: string; label: string }[];
    activeStep: string;
    /** Set on a cancelled document: replaces the steps. */
    cancelledLabel?: string;
    /** Links to the related documents. */
    stats?: ReactNode;
    badge?: ReactNode;
    /** Absent when the document can no longer be changed. */
    footer?: { dirty: boolean; onSave: () => void; isSaving: boolean; disabled: boolean };
    children: ReactNode;
}

/** The frame of the sale, invoice and subscription pages. */
export default function PosDocumentLayout({
    id,
    section,
    title,
    listHref,
    discard,
    modal,
    failed,
    onRetry,
    loading,
    actions,
    steps,
    activeStep,
    cancelledLabel,
    stats,
    badge,
    footer,
    children,
}: Readonly<PosDocumentLayoutProps>) {
    const router = useRouter();
    const leave = () => discard.guard(() => router.push(listHref));

    const card = (
        <Div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
            <Div className="flex flex-col gap-3 border-b border-gray-100 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                <Div className="flex flex-wrap gap-2">{actions}</Div>
                {cancelledLabel ? (
                    <Badge id={`${id}-status`} text={cancelledLabel} type={EBadgeType.error} size={EBadgeSize.medium} />
                ) : (
                    <PosStatusPipeline steps={steps} active={activeStep} />
                )}
            </Div>
            {stats ? (
                <Div className="flex flex-col justify-end border-b border-gray-100 sm:flex-row">{stats}</Div>
            ) : null}
            <Div className="space-y-5 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-5">
                <Div className="flex flex-wrap items-center gap-3">
                    <Label as="h2" variant={EVariantLabel.h3} color="text-gray-900" className="break-all">
                        {title}
                    </Label>
                    {badge}
                </Div>
                {children}
            </Div>
            {footer ? <PosFormFooter id={id} onCancel={leave} {...footer} /> : null}
        </Div>
    );

    const spinner = (
        <Div className="flex min-h-48 items-center justify-center py-16">
            <Spinner color="text-primary-500" size={ESize.lg} />
        </Div>
    );

    return (
        <>
            {discard.dialog}
            {modal}
            <LayoutWrapper
                title={section}
                subTitle={title}
                leftActions={<BackButton id={`${id}-back`} onClick={leave} />}
                mainSection={failed ? <ErrorState onRetry={onRetry} /> : loading ? spinner : card}
            />
        </>
    );
}
