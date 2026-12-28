"use client";

import { useRef } from "react";

import { formatDay, formatDuration, formatNumber } from "@/lib/format";
import type { Day } from "@/lib/types";

import { pointer, useTooltip } from "../ui/tooltip";

export type DayMetric = "commits" | "minutes" | "churn";

interface DailyBarsProps {
  days: Day[];
  metric: DayMetric;
  height?: number;
  color?: string;
}

const HEIGHT = 140;

/** Colonnes par jour ; pour `churn`, ajouts au-dessus et suppressions en dessous de l'axe. */
export function DailyBars({ days, metric, height = HEIGHT, color = "var(--color-series-1)" }: DailyBarsProps) {
  const box = useRef<HTMLDivElement>(null);
  const { show, hide, node } = useTooltip();
  const width = 1000;
  const slot = width / Math.max(days.length, 1);
  const bar = Math.max(2, slot - 2); // 2px d'écart entre colonnes
  const isChurn = metric === "churn";
  const up = (d: Day) => (isChurn ? d.additions : metric === "commits" ? d.commits : d.minutes);
  const down = (d: Day) => (isChurn ? d.deletions : 0);
  const maxUp = Math.max(1, ...days.map(up));
  const maxDown = Math.max(1, ...days.map(down));
  const baseline = isChurn ? height * (maxUp / (maxUp + maxDown)) : height;
  const scaleUp = (isChurn ? baseline : height) / maxUp;
  const scaleDown = (height - baseline) / maxDown;
  const labelEvery = Math.ceil(days.length / 8);

  const describe = (d: Day) => (
    <>
      <p className="text-text font-medium">{formatDay(d.date)}</p>
      <p className="text-muted mt-1 font-mono">
        {formatNumber(d.commits)} commit(s) · {formatDuration(d.minutes)}
      </p>
      <p className="font-mono">
        <span className="text-series-3">+{formatNumber(d.additions)}</span>{" "}
        <span className="text-series-8">−{formatNumber(d.deletions)}</span>
      </p>
    </>
  );

  return (
    <div ref={box} className="relative" onMouseLeave={hide}>
      <svg viewBox={`0 0 ${width} ${height + 18}`} className="h-auto w-full" role="img"
        aria-label={`Activité par jour sur ${days.length} jours`}>
        <line x1={0} x2={width} y1={baseline} y2={baseline} stroke="var(--color-line-strong)" strokeWidth={1} />
        {days.map((d, i) => {
          const x = i * slot + (slot - bar) / 2;
          const hUp = up(d) * scaleUp;
          const hDown = down(d) * scaleDown;
          return (
            <g key={d.date}>
              {/* Cible de survol plus grande que la marque. */}
              <rect x={i * slot} y={0} width={slot} height={height} fill="transparent"
                onMouseMove={(e) => show({ ...pointer(e, box.current), content: describe(d) })} />
              {hUp > 0 && (
                <rect x={x} y={baseline - hUp} width={bar} height={hUp} rx={Math.min(2, bar / 2)}
                  fill={isChurn ? "var(--color-series-3)" : color} pointerEvents="none" />
              )}
              {hDown > 0 && (
                <rect x={x} y={baseline + 1} width={bar} height={hDown} rx={Math.min(2, bar / 2)}
                  fill="var(--color-series-8)" pointerEvents="none" />
              )}
              {i % labelEvery === 0 && (
                <text x={i * slot + slot / 2} y={height + 15} textAnchor="middle" fontSize={14}
                  fill="var(--color-faint)" className="font-mono">
                  {d.date.slice(5).replace("-", "/")}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {node}
    </div>
  );
}
