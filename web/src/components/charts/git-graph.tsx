"use client";

import { laneColor } from "@/lib/colors";
import { formatRelative, shortHash } from "@/lib/format";
import type { GraphEdge, GraphRow } from "@/lib/types";

import { Badge } from "../ui/badge";

export const ROW_HEIGHT = 34;
const LANE = 16;
const PAD = 10;

const x = (lane: number) => PAD + lane * LANE;

function path(edge: GraphEdge, y1: number, y2: number) {
  const [a, b] = [x(edge.from), x(edge.to)];
  if (a === b) return `M${a},${y1} L${b},${y2}`;
  const mid = (y1 + y2) / 2;
  return `M${a},${y1} C${a},${mid} ${b},${mid} ${b},${y2}`;
}

function refColor(ref: string) {
  if (ref.startsWith("tag: ")) return "var(--color-series-4)";
  if (ref.startsWith("origin/") || ref.includes("/")) return "var(--color-series-other)";
  return "var(--color-accent)";
}

interface GitGraphProps {
  rows: GraphRow[];
  lanes: number;
  selected: string | null;
  onSelect: (hash: string) => void;
}

/** Graphe des branches : une ligne par commit, les colonnes suivent les branches. */
export function GitGraph({ rows, lanes, selected, onSelect }: GitGraphProps) {
  const width = PAD * 2 + Math.max(1, lanes) * LANE;
  const mid = ROW_HEIGHT / 2;

  return (
    <ol className="font-mono text-xs">
      {rows.map((row) => (
        <li key={row.hash}>
          <button
            type="button"
            onClick={() => onSelect(row.hash)}
            aria-pressed={selected === row.hash}
            className="hover:bg-panel-2 aria-pressed:bg-accent-soft flex w-full cursor-pointer items-center gap-3 rounded-md pr-3 text-left"
            style={{ height: ROW_HEIGHT }}
          >
            <svg width={width} height={ROW_HEIGHT} className="shrink-0" aria-hidden>
              {row.up.map((e, i) => (
                <path key={`u${i}`} d={path(e, 0, mid)} stroke={laneColor(e.color)} strokeWidth={2} fill="none" />
              ))}
              {row.down.map((e, i) => (
                <path key={`d${i}`} d={path(e, mid, ROW_HEIGHT)} stroke={laneColor(e.color)} strokeWidth={2} fill="none" />
              ))}
              <circle cx={x(row.lane)} cy={mid} r={row.isMerge ? 4 : 5} fill={row.isMerge ? "var(--color-panel)" : laneColor(row.color)}
                stroke={row.isMerge ? laneColor(row.color) : "var(--color-panel)"} strokeWidth={row.isMerge ? 2.5 : 2} />
            </svg>
            <span className="text-faint w-16 shrink-0">{shortHash(row.hash)}</span>
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              {row.refs.map((ref) => (
                <Badge key={ref} color={refColor(ref)} className="shrink-0">{ref}</Badge>
              ))}
              <span className={`truncate font-sans text-[13px] ${row.isMerge ? "text-muted" : "text-text"}`}>{row.subject}</span>
            </span>
            <span className="text-muted hidden w-32 shrink-0 truncate font-sans md:block">{row.author}</span>
            <span className="text-faint hidden w-28 shrink-0 text-right lg:block">{formatRelative(row.date)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
