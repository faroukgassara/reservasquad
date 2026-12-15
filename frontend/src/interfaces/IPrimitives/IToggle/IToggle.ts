import { EToggleSize } from "@/Enum/Enum";

export interface IToggle {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  /** The change is being saved: the switch is locked and its knob shows a spinner. */
  isLoading?: boolean;
  size?: EToggleSize;
  variant?: 'rounded' ;
  id?: string;
  /** What the switch turns on, read by screen readers. */
  label?: string;
  className?: string;
}
