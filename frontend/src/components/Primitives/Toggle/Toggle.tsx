'use client'

import { useState } from 'react';
import Spinner from '@/components/Primitives/Spinner/Spinner';
import { EToggleSize } from '@/Enum/Enum';
import { IToggle } from '@/interfaces/IPrimitives/IToggle/IToggle';

const Toggle = ({
  checked = false,
  onChange,
  disabled: isDisabled = false,
  isLoading = false,
  size = EToggleSize.md,
  variant = 'rounded',
  id,
  label,
  className = '',
}: IToggle) => {
  const [isChecked, setIsChecked] = useState(checked);
  const [prevChecked, setPrevChecked] = useState(checked);
  if (prevChecked !== checked) {
    setPrevChecked(checked);
    setIsChecked(checked);
  }
  const [wasLoading, setWasLoading] = useState(isLoading);
  if (wasLoading !== isLoading) {
    setWasLoading(isLoading);
    // Once saving is over, show the saved value: a failed change goes back.
    if (!isLoading) setIsChecked(checked);
  }
  const disabled = isDisabled || isLoading;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    const newValue = e.target.checked;
    setIsChecked(newValue);
    onChange?.(newValue);
  };

  const sizes = {
    sm: {
      switch: 'w-9 h-5',
      slider: 'h-4 w-4',
      translate: 'translate-x-4 rtl:-translate-x-4',
    },
    md: {
      switch: 'w-11 h-6',
      slider: 'h-5 w-5',
      translate: 'translate-x-5 rtl:-translate-x-5',
    },
    lg: {
      switch: 'w-14 h-7',
      slider: 'h-6 w-6',
      translate: 'translate-x-7 rtl:-translate-x-7',
    },
  };

  const sizeConfig = sizes[size];

  return (
    <label
      className={`
        relative inline-block shrink-0 cursor-pointer
        ${sizeConfig.switch}
        ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
        ${className}
      `}
    >

      <input
        type="checkbox"
        role="switch"
        aria-checked={isChecked}
        aria-label={label}
        id={id}
        checked={isChecked}
        onChange={handleChange}
        disabled={disabled}
        aria-busy={isLoading || undefined}
        className="peer sr-only"
      />


      <span
        className={`
          absolute inset-0
          peer-focus-visible:ring-2 peer-focus-visible:ring-primary-500 peer-focus-visible:ring-offset-2
          transition-colors duration-200 ease-in-out
          ${isChecked ? 'bg-primary-600 dark:bg-primary-400' : 'bg-gray-300'}
          ${variant === 'rounded' ? 'rounded-full' : 'rounded-md'}
          ${disabled ? '' : 'hover:bg-opacity-90'}
        `}
      >

        <span
          className={`
            absolute start-0.5 top-0.5 flex items-center justify-center
            bg-on-brand
            transition-transform duration-200 ease-in-out
            shadow-sm
            ${sizeConfig.slider}
            ${variant === 'rounded' ? 'rounded-full' : 'rounded'}
            ${isChecked ? sizeConfig.translate : 'translate-x-0'}
          `}
        >
          {isLoading ? <Spinner size="size-3" color="text-primary-600" /> : null}
        </span>
      </span>
    </label>
  );
};

export default Toggle;