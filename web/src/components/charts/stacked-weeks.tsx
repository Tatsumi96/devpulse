"use client";

import { useRef } from "react";

import { areaColor, areaLabel } from "@/lib/colors";
import { formatDate, formatNumber } from "@/lib/format";
import type { Area, Day } from "@/lib/types";

import { pointer, useTooltip } from "../ui/tooltip";

interface StackedWeeksProps {
  days: Day[];
  areas: Area[];
  weeks?: number;
}

/** Lignes changées par semaine, empilées par partie du projet. */
export function StackedWeeks({ days, areas, weeks = 16 }: StackedWeeksProps) {
  const box = useRef<HTMLDivElement>(null);
  const { show, hide, node } = useTooltip();
  const order = [...areas.map((a) => a.id), "other"];
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const start = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - (weeks - 1 - i) * 7);
    return { start, totals: {} as Record<string, number> };
  });
  for (const day of days) {
    const [y, m, d] = day.date.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    const index = Math.floor((date.getTime() - buckets[0].start.getTime()) / (7 * 86_400_000));
    if (index < 0 || index >= weeks) continue;
    for (const [area, lines] of Object.entries(day.areas)) {
      buckets[index].totals[area] = (buckets[index].totals[area] ?? 0) + lines;
    }
  }
  const sum = (t: Record<string, number>) => Object.values(t).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...buckets.map((b) => sum(b.totals)));
  const width = 1000;
  const height = 160;
  const slot = width / weeks;
  const bar = slot * 0.62;
  const present = order.filter((id) => buckets.some((b) => (b.totals[id] ?? 0) > 0));

  return (
    <div ref={box} className="relative" onMouseLeave={hide}>
      <svg viewBox={`0 0 ${width} ${height + 18}`} className="h-auto w-full" role="img" aria-label="Lignes changées par semaine et par partie">
        <line x1={0} x2={width} y1={height} y2={height} stroke="var(--color-line-strong)" />
        {buckets.map((bucket, i) => {
          let y = height;
          const x = i * slot + (slot - bar) / 2;
          return (
            <g key={i}>
              <rect x={i * slot} y={0} width={slot} height={height} fill="transparent"
                onMouseMove={(e) =>
                  show({
                    ...pointer(e, box.current),
                    content: (
                      <>
                        <p className="text-text font-medium">Semaine du {formatDate(bucket.start.toISOString())}</p>
                        {present.map((id) => (
                          <p key={id} className="text-muted flex gap-3 font-mono">
                            <span>{areaLabel(id, areas)}</span>
                            <span className="ml-auto">{formatNumber(bucket.totals[id] ?? 0)}</span>
                          </p>
                        ))}
                      </>
                    ),
                  })
                } />
              {present.map((id) => {
                const h = ((bucket.totals[id] ?? 0) / max) * (height - 4);
                if (h <= 0) return null;
                y -= h;
                // 2px de fond entre segments empilés.
                return <rect key={id} x={x} y={y} width={bar} height={Math.max(1, h - 2)} rx={2} fill={areaColor(id, areas)} pointerEvents="none" />;
              })}
              {i % 2 === 0 && (
                <text x={i * slot + slot / 2} y={height + 15} fontSize={14} textAnchor="middle" fill="var(--color-faint)" className="font-mono">
                  {String(bucket.start.getDate()).padStart(2, "0")}/{String(bucket.start.getMonth() + 1).padStart(2, "0")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-4 text-xs">
        {present.map((id) => (
          <li key={id} className="text-muted flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-full" style={{ background: areaColor(id, areas) }} />
            {areaLabel(id, areas)}
          </li>
        ))}
      </ul>
      {node}
    </div>
  );
}
