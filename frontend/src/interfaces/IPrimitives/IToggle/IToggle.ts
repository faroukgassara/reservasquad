import { EToggleSize } from "@/Enum/Enum";

export interface IToggle {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  disabled?: boolean;
  size?: EToggleSize;
  variant?: 'rounded' ;
  id?: string;
  /** What the switch turns on, read by screen readers. */
  label?: string;
  className?: string;
}
