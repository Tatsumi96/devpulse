import type { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  color?: string;
  className?: string;
  title?: string;
}

/** Étiquette courte ; une pastille de couleur porte l'identité, le texte reste lisible. */
export function Badge({ children, color, className = "", title }: BadgeProps) {
  return (
    <span
      title={title}
      className={`border-line bg-panel-2 text-muted inline-flex max-w-full items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[11px] leading-4 ${className}`}
    >
      {color && <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="truncate">{children}</span>
    </span>
  );
}
