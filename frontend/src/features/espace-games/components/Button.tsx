import type { ButtonHTMLAttributes } from "react";

const variants = {
  primary:
    "ds-btn bg-primary-500 text-white shadow-sm hover:bg-primary-600 active:bg-primary-700",
  secondary:
    "border border-gray-300 bg-white text-gray-800 hover:bg-gray-100",
  danger:
    "border border-danger-300 bg-white text-danger-700 hover:bg-danger-25",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof variants;
}

export function Button({ variant = "primary", className = "", type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2.5 font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
