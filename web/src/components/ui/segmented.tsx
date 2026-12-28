"use client";

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Choix exclusif compact (filtres, périodes). */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="border-line bg-panel inline-flex rounded-lg border p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="text-muted aria-pressed:bg-panel-2 aria-pressed:text-text h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium whitespace-nowrap"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
