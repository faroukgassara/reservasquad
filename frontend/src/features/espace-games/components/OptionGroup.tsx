"use client";

import { useId } from "react";

interface OptionGroupProps<T extends string | number> {
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of radio buttons styled as segmented cards. */
export function OptionGroup<T extends string | number>({ legend, options, value, onChange }: OptionGroupProps<T>) {
  const name = useId();

  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-gray-600">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-xl border border-gray-300 px-3 py-2.5 text-center text-sm font-semibold transition hover:bg-gray-100 has-checked:border-primary-500 has-checked:bg-primary-500 has-checked:text-[#fff] has-focus-visible:ring-4 has-focus-visible:ring-primary-500"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
