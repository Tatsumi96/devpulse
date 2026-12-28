"use client";

import { useRef } from "react";

import { pointer, useTooltip } from "../ui/tooltip";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

/** Heures de travail : un point par jour et par heure, sa taille suit le nombre de commits. */
export function Punchcard({ grid }: { grid: number[][] }) {
  const box = useRef<HTMLDivElement>(null);
  const { show, hide, node } = useTooltip();
  const max = Math.max(1, ...grid.flat());
  const cell = 26;
  const left = 74;
  const width = left + 24 * cell;
  const height = 7 * cell + 22;

  return (
    <div ref={box} className="relative overflow-x-auto" onMouseLeave={hide}>
      <svg width={width} height={height} role="img" aria-label="Commits par jour de la semaine et par heure">
        {DAYS.map((day, d) => (
          <g key={day}>
            <text x={0} y={d * cell + cell / 2 + 4} fontSize={11} fill="var(--color-muted)">{day}</text>
            <line x1={left} x2={width} y1={d * cell + cell / 2} y2={d * cell + cell / 2} stroke="var(--color-line)" />
            {grid[d]?.map((count, h) => {
              const r = count === 0 ? 0 : 3 + (count / max) * (cell / 2 - 4);
              return (
                <g key={h}>
                  <rect x={left + h * cell} y={d * cell} width={cell} height={cell} fill="transparent"
                    onMouseMove={(e) => show({ ...pointer(e, box.current), content: <p className="font-mono">{day} {h} h–{h + 1} h : {count} commit(s)</p> })} />
                  {r > 0 && <circle cx={left + h * cell + cell / 2} cy={d * cell + cell / 2} r={r} fill="var(--color-series-1)"
                    stroke="var(--color-panel)" strokeWidth={2} pointerEvents="none" />}
                </g>
              );
            })}
          </g>
        ))}
        {Array.from({ length: 24 }, (_, h) => h).filter((h) => h % 3 === 0).map((h) => (
          <text key={h} x={left + h * cell + cell / 2} y={7 * cell + 16} fontSize={10} textAnchor="middle" fill="var(--color-faint)">{h} h</text>
        ))}
      </svg>
      {node}
    </div>
  );
}
