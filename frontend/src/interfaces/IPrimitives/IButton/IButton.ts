import type { MouseEventHandler } from "react";
import { EButtonSize, EButtonType, ESize } from "@/Enum/Enum";
import { IIcon } from "@/interfaces/IPrimitives/IIcon/IIcon";

export default interface IButton {
  text?: string;
  icon?: IIcon;
  iconPosition?: 'left' | 'right' | 'only';
  size?: EButtonSize;
  type?: EButtonType;
  htmlType?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  isLoading?: boolean;
  /** Shown beside the spinner while loading ("Saving…"). Its width is always reserved, so the button never resizes. */
  loadingText?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>,
  className?: string,
  id: string
  spinnerColor?: string;
  spinnerSize?: ESize;
  'aria-label'?: string;
  'aria-expanded'?: boolean;
}
