import type { ReactNode } from "react";

interface PanelProps {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Bloc titré du tableau de bord. */
export function Panel({ title, subtitle, action, className = "", children }: PanelProps) {
  return (
    <section className={`border-line bg-panel min-w-0 rounded-xl border ${className}`}>
      {(title || action) && (
        <header className="border-line flex items-center gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold tracking-tight">{title}</h2>}
            {subtitle && <p className="text-faint truncate text-xs">{subtitle}</p>}
          </div>
          {action && <div className="ml-auto flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}
