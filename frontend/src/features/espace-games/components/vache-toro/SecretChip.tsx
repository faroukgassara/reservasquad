interface SecretChipProps {
  label: string;
  secret: string;
}

export function SecretChip({ label, secret }: SecretChipProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-stone-600 dark:text-stone-400">{label}</span>
      <span
        dir="ltr"
        className="rounded-lg bg-amber-500/15 px-2.5 py-1 font-mono text-lg font-bold tracking-[0.2em] text-amber-700 dark:text-amber-300"
      >
        {secret}
      </span>
    </div>
  );
}
