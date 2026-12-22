import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useModal } from '@/contexts/ModalContext';
import { useToast } from '@/contexts/ToastContext';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { fetchPosProducts } from '@/lib/pos-api';
import { EToastType } from '@/Enum/Enum';

interface UsePosDocumentOptions<TDocument, TForm> {
    /** The saved document, once loaded. Undefined for a new one. */
    document: TDocument | undefined;
    toForm: (document: TDocument) => TForm;
    /** The form of a new document, or null while an existing one loads. */
    initialForm: () => TForm | null;
}

/** What the sale, invoice and subscription pages share: the form, its dialogs, messages and printing. */
export function usePosDocument<TDocument, TForm, TModal>({
    document,
    toForm,
    initialForm,
}: UsePosDocumentOptions<TDocument, TForm>) {
    const tCommon = useTranslations('common');
    const { openToast } = useToast();
    const [modalState, setModalState] = useState<TModal | null>(null);
    const { openModal, closeModal, modalPortal } = useModal({ closeCallBack: () => setModalState(null) });
    const [form, setForm] = useState<TForm | null>(initialForm);
    const [dirty, setDirty] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [showErrors, setShowErrors] = useState(false);
    const discard = useLeaveGuard(dirty);

    // A freshly loaded or saved document replaces what the form shows.
    const [synced, setSynced] = useState<TDocument>();
    if (document && document !== synced) {
        setSynced(document);
        setForm(toForm(document));
        setDirty(false);
        setShowErrors(false);
    }

    const patchForm = (patch: Partial<TForm>) => {
        setForm((current) => (current ? { ...current, ...patch } : current));
        setDirty(true);
    };

    const open = useCallback(
        (state: TModal) => {
            setModalState(state);
            openModal();
        },
        [openModal],
    );

    const showError = (message: string) => openToast(tCommon('error'), message, { type: EToastType.ERROR });
    const showSuccess = (message: string) => openToast(tCommon('success'), message, { type: EToastType.SUCCESS });
    const onError = (error: Error) => showError(error.message);

    /** The form cannot be sent: mark its fields and say why. */
    const refuse = (message: string) => {
        setShowErrors(true);
        showError(message);
    };

    const print = async (run: () => Promise<void>) => {
        setPrinting(true);
        try {
            await run();
        } catch (error) {
            onError(error instanceof Error ? error : new Error(String(error)));
        } finally {
            setPrinting(false);
        }
    };

    return {
        form,
        setForm,
        patchForm,
        dirty,
        showErrors,
        discard,
        modalState,
        open,
        closeModal,
        modalPortal,
        onError,
        refuse,
        showSuccess,
        print,
        printing,
    };
}

/** The catalog offered on the lines of a sale or an invoice. */
export function usePosDocumentProducts(enabled: boolean) {
    return useQuery({
        queryKey: ['pos-products', 'documents'],
        queryFn: () => fetchPosProducts({ page: 1, perPage: 100 }),
        enabled,
    });
}
