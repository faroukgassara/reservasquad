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
    containerClassName?: string;
    icon?: IconComponentsEnum;
    iconBgColor?: string;
    iconColor?: string;
    /** For actions that destroy something: red confirm button and trash icon. */
    danger?: boolean;
    /** The record being acted on, shown in bold. */
    itemName?: string;
}