"use client";

import { useRef } from "react";

import { addDays, formatDay, formatDuration, localDay } from "@/lib/format";
import type { Day } from "@/lib/types";

import { pointer, useTooltip } from "../ui/tooltip";

const CELL = 12;
const GAP = 3;
const WEEKS = 53;
const STEPS = ["var(--color-heat-0)", "var(--color-heat-1)", "var(--color-heat-2)", "var(--color-heat-3)", "var(--color-heat-4)"];
const DAY_LABELS = ["Lun", "", "Mer", "", "Ven", "", ""];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Calendrier des commits sur un an : une rampe bleue, du plus clair (peu) au plus vif (beaucoup). */
export function Heatmap({ days, today = new Date() }: { days: Day[]; today?: Date }) {
  const box = useRef<HTMLDivElement>(null);
  const { show, hide, node } = useTooltip();
  const byDate = new Map(days.map((d) => [d.date, d]));
  const mondayOffset = (today.getDay() + 6) % 7;
  const start = addDays(today, -mondayOffset - (WEEKS - 1) * 7);
  const max = Math.max(1, ...days.map((d) => d.commits));
  const step = (n: number) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / max) * 4)));
  const left = 30;
  const top = 18;
  const width = left + WEEKS * (CELL + GAP);
  const height = top + 7 * (CELL + GAP);

  const cells = [];
  const monthLabels = [];
  for (let w = 0; w < WEEKS; w++) {
    const first = addDays(start, w * 7);
    if (first.getDate() <= 7) {
      monthLabels.push(
        <text key={`m${w}`} x={left + w * (CELL + GAP)} y={11} fontSize={10} fill="var(--color-faint)">
          {MONTHS[first.getMonth()]}
        </text>,
      );
    }
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      if (date > today) continue;
      const key = localDay(date);
      const day = byDate.get(key);
      const commits = day?.commits ?? 0;
      cells.push(
        <rect key={key} x={left + w * (CELL + GAP)} y={top + d * (CELL + GAP)} width={CELL} height={CELL} rx={3}
          fill={STEPS[step(commits)]}
          onMouseMove={(e) =>
            show({
              ...pointer(e, box.current),
              content: (
                <>
                  <p className="text-text font-medium">{formatDay(key)}</p>
                  <p className="text-muted font-mono">
                    {commits} commit(s){day ? ` · ${formatDuration(day.minutes)}` : ""}
                  </p>
                </>
              ),
            })
          } />,
      );
    }
  }

  return (
    <div ref={box} className="relative overflow-x-auto" onMouseLeave={hide}>
      <svg width={width} height={height} role="img" aria-label="Calendrier des commits sur un an">
        {monthLabels}
        {DAY_LABELS.map((label, d) => (
          <text key={d} x={0} y={top + d * (CELL + GAP) + 10} fontSize={10} fill="var(--color-faint)">{label}</text>
        ))}
        {cells}
      </svg>
      <div className="text-faint mt-2 flex items-center justify-end gap-1.5 text-[11px]">
        Moins
        {STEPS.map((color) => <span key={color} className="size-2.5 rounded-sm" style={{ background: color }} />)}
        Plus
      </div>
      {node}
    </div>
  );
}
