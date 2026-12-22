"use client";

import type { KeyboardEvent } from "react";
import { twMerge } from "tailwind-merge";

interface TabsProps<T extends string> {
  /** Shared by the ids of these tabs and of their panels. */
  id: string;
  label: string;
  tabs: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export const tabId = (group: string, value: string) => `${group}-tab-${value}`;
export const panelId = (group: string, value: string) => `${group}-panel-${value}`;

/** Equal tabs side by side. The arrow keys go from one to the next. */
export function Tabs<T extends string>({ id, label, tabs, value, onChange, className }: TabsProps<T>) {
  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const forward = (event.key === "ArrowRight") === (document.documentElement.dir !== "rtl");
    const selected = tabs.findIndex((tab) => tab.value === value);
    const next = tabs[(selected + (forward ? 1 : tabs.length - 1)) % tabs.length].value;
    onChange(next);
    document.getElementById(tabId(id, next))?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      className={twMerge("grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-gray-100 p-1", className)}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={tabId(id, tab.value)}
            aria-selected={selected}
            aria-controls={panelId(id, tab.value)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.value)}
            onKeyDown={handleKeyDown}
            className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-500 ${
              selected
                ? "bg-white text-primary-700 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
