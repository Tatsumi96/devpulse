"use client";

import { formatNumber, formatPercent } from "@/lib/format";

export interface Share {
  key: string;
  label: string;
  value: number;
  color: string;
}

interface ShareBarProps {
  items: Share[];
  unit?: string;
  /** Au-delà, les plus petites parts sont regroupées dans « Autres ». */
  maxItems?: number;
}

/** Répartition en une barre segmentée, avec légende chiffrée (l'identité n'est jamais portée par la seule couleur). */
export function ShareBar({ items, unit = "lignes", maxItems = 7 }: ShareBarProps) {
  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const visible = sorted.slice(0, maxItems);
  const rest = sorted.slice(maxItems).reduce((sum, i) => sum + i.value, 0);
  if (rest > 0) visible.push({ key: "__rest", label: "Autres", value: rest, color: "var(--color-series-other)" });
  const total = visible.reduce((sum, i) => sum + i.value, 0) || 1;

  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img"
        aria-label={visible.map((i) => `${i.label} ${formatPercent((i.value / total) * 100)}`).join(", ")}>
        {visible.map((item) => (
          <div key={item.key} style={{ width: `${(item.value / total) * 100}%`, background: item.color }} title={item.label} />
        ))}
      </div>
      <ul className="mt-3 grid gap-y-1.5 text-xs">
        {visible.map((item) => (
          <li key={item.key} className="flex items-center gap-2">
            <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: item.color }} />
            <span className="text-text truncate">{item.label}</span>
            <span className="text-faint ml-auto font-mono tabular-nums">
              {formatNumber(item.value)} {unit} · {formatPercent((item.value / total) * 100)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
