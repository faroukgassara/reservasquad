import type { ButtonHTMLAttributes } from "react";
import { twMerge } from "tailwind-merge";
import { BUTTON_SIZES, TYPE_VARIANT_CLASSES } from "@/common/Data/Data";
import { EButtonSize, EButtonType } from "@/Enum/Enum";

// The games take the app's own button looks, so a button reads the same in a game as anywhere else.
const variants = {
  primary: TYPE_VARIANT_CLASSES[EButtonType.primary],
  secondary: TYPE_VARIANT_CLASSES[EButtonType.secondary],
  danger: "bg-white text-danger-700 font-semibold cursor-pointer border border-danger-300 shadow-xs hover:bg-danger-25 disabled:text-gray-400 disabled:border-gray-100 disabled:cursor-not-allowed",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
}

export function Button({ variant = "primary", className = "", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={twMerge(
        "ds-btn inline-flex items-center justify-center gap-2 rounded-xl py-2 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2",
        BUTTON_SIZES[EButtonSize.medium],
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
