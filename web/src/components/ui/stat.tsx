import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface StatProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  Icon?: LucideIcon;
}

/** Chiffre clé : libellé, valeur en grand, précision en dessous. */
export function Stat({ label, value, hint, Icon }: StatProps) {
  return (
    <div className="border-line bg-panel min-w-0 rounded-xl border p-4">
      <p className="text-muted flex items-center gap-2 text-xs font-medium tracking-wide uppercase">
        {Icon && <Icon aria-hidden size={14} className="text-faint" />}
        {label}
      </p>
      <p className="mt-2 font-mono text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-faint mt-1 truncate text-xs">{hint}</p>}
    </div>
  );
}
