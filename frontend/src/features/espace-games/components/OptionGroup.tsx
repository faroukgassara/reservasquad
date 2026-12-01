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
      <legend className="mb-2 text-sm font-medium text-stone-600 dark:text-stone-400">{legend}</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="cursor-pointer rounded-xl border border-stone-300 px-3 py-2.5 text-center text-sm font-semibold transition hover:bg-stone-100 has-checked:border-amber-500 has-checked:bg-amber-500 has-checked:text-stone-950 has-focus-visible:ring-4 has-focus-visible:ring-amber-500/50 dark:border-stone-700 dark:hover:bg-stone-800 dark:has-checked:bg-amber-500"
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
