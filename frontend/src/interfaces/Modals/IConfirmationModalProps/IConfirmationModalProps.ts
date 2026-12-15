import { IconComponentsEnum } from "@/Enum/Enum";

export default interface IConfirmationModalProps {
    overlay?: boolean;
    cancelBtnText?: string;
    submitBtnText?: string;
    title?: string;
    description?: string;
    onSubmit?: () => void;
    onCancel?: () => void;
    isLoading?: boolean;
    /** Confirm button label while loading. Defaults to "Deleting…" for a deletion, else "Working…". */
    loadingText?: string;
    containerClassName?: string;
    icon?: IconComponentsEnum;
    iconBgColor?: string;
    iconColor?: string;
    /** For actions that destroy something: red confirm button and trash icon. */
    danger?: boolean;
    /** The record being acted on, shown in bold. */
    itemName?: string;
}