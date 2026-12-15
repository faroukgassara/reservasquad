'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Div from '@/components/Primitives/Div/Div';
import Label from '@/components/Primitives/Label/Label';
import { EButtonSize, EButtonType, EVariantLabel } from '@/Enum/Enum';

export default function UnsavedBar({
    visible,
    isSaving,
    onDiscard,
    onSave,
}: Readonly<{ visible: boolean; isSaving: boolean; onDiscard: () => void; onSave: () => void }>) {
    const t = useTranslations('settings');
    const tCommon = useTranslations('common');

    return (
        <AnimatePresence>
            {visible ? (
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 16 }}
                    transition={{ duration: 0.18, ease: 'easeOut' }}
                    className="sticky bottom-4 z-20 mt-4"
                >
                    <Div className="flex flex-col gap-3 rounded-2xl bg-primary-900 px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:justify-between">
                        <Div className="flex items-center gap-2.5">
                            <span aria-hidden className="size-2 animate-pulse rounded-full bg-warning-400" />
                            <Label variant={EVariantLabel.bodySmall} color="text-white" className="font-medium">
                                {t('unsavedChanges')}
                            </Label>
                        </Div>
                        <Div className="flex gap-2">
                            <Button
                                id="settings-discard"
                                type={EButtonType.secondary}
                                size={EButtonSize.small}
                                text={tCommon('cancel')}
                                disabled={isSaving}
                                onClick={onDiscard}
                                className="flex-1 justify-center sm:flex-none"
                            />
                            <Button
                                id="settings-save"
                                type={EButtonType.primary}
                                size={EButtonSize.small}
                                text={tCommon('save')}
                                isLoading={isSaving}
                                loadingText={tCommon('saving')}
                                onClick={onSave}
                                className="flex-1 justify-center bg-accent-500! hover:bg-accent-600! sm:flex-none"
                            />
                        </Div>
                    </Div>
                </motion.div>
            ) : null}
        </AnimatePresence>
    );
}
