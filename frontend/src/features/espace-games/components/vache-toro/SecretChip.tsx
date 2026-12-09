interface SecretChipProps {
  label: string;
  secret: string;
}

export function SecretChip({ label, secret }: SecretChipProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-gray-600">{label}</span>
      <span
        dir="ltr"
        className="rounded-lg bg-accent-25 px-2.5 py-1 font-mono text-lg font-bold tracking-[0.2em] text-primary-700"
      >
        {secret}
      </span>
    </div>
  );
}
