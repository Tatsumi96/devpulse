"use client";

import {
  Eye,
  GitBranchPlus,
  GitCommitHorizontal,
  GitPullRequestArrow,
  ListChecks,
  Pencil,
  RefreshCw,
  Undo2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { areaColor, areaLabel } from "@/lib/colors";
import { formatNumber, formatRelative, formatDateTime, shortHash } from "@/lib/format";
import type { Area, CommitSummary, ToolEvent } from "@/lib/types";

import { Badge } from "../ui/badge";

/** Ajouts et suppressions, avec signe : la couleur n'est jamais la seule information. */
export function Churn({ additions, deletions }: { additions: number; deletions: number }) {
  return (
    <span className="font-mono text-xs tabular-nums whitespace-nowrap">
      <span className="text-series-3">+{formatNumber(additions)}</span>{" "}
      <span className="text-series-8">−{formatNumber(deletions)}</span>
    </span>
  );
}

export function AreaBadges({ ids, areas }: { ids: string[]; areas: Area[] }) {
  return (
    <>
      {ids.map((id) => (
        <Badge key={id} color={areaColor(id, areas)}>{areaLabel(id, areas)}</Badge>
      ))}
    </>
  );
}

interface CommitLineProps {
  commit: CommitSummary;
  areas: Area[];
  onSelect?: (hash: string) => void;
  isSelected?: boolean;
}

export function CommitLine({ commit, areas, onSelect, isSelected }: CommitLineProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(commit.hash)}
      aria-pressed={isSelected}
      className="hover:bg-panel-2 aria-pressed:bg-accent-soft grid w-full cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2 text-left"
    >
      <span className="text-faint font-mono text-xs">{shortHash(commit.hash)}</span>
      <span className="truncate text-[13px]">{commit.subject}</span>
      <Churn additions={commit.additions} deletions={commit.deletions} />
      <span />
      <span className="text-faint flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted">{commit.author}</span>·<time dateTime={commit.date} title={formatDateTime(commit.date)}>{formatRelative(commit.date)}</time>
        <AreaBadges ids={commit.areas} areas={areas} />
        {commit.references.map((r) => <Badge key={r}>{r}</Badge>)}
      </span>
      <span className="text-faint font-mono text-xs">{commit.parents.length > 1 ? "fusion" : `${commit.files} fich.`}</span>
    </button>
  );
}

const EVENT_STYLES: Record<string, { Icon: LucideIcon; color: string; label: string }> = {
  commit: { Icon: GitCommitHorizontal, color: "var(--color-series-1)", label: "Commit" },
  checkout: { Icon: GitPullRequestArrow, color: "var(--color-series-7)", label: "Checkout" },
  ref: { Icon: GitBranchPlus, color: "var(--color-series-3)", label: "Branche" },
  sync: { Icon: RefreshCw, color: "var(--color-series-4)", label: "Synchro" },
  rewrite: { Icon: Undo2, color: "var(--color-series-8)", label: "Réécriture" },
  worktree: { Icon: Pencil, color: "var(--color-series-2)", label: "Fichiers" },
  task: { Icon: ListChecks, color: "var(--color-good)", label: "Tâche" },
  watch: { Icon: Eye, color: "var(--color-series-other)", label: "Suivi" },
};

export const EVENT_KINDS = Object.entries(EVENT_STYLES).map(([value, s]) => ({ value, label: s.label }));

export function EventLine({ event }: { event: ToolEvent }) {
  const style = EVENT_STYLES[event.kind] ?? EVENT_STYLES.watch;
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-3 py-2">
      <span className="bg-panel-2 grid size-7 place-items-center rounded-lg" style={{ color: style.color }}>
        <style.Icon aria-hidden size={14} />
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span className="text-text">{event.message}</span>
          <span className="text-faint font-mono text-[11px]">
            {style.label} · <time dateTime={event.at} title={formatDateTime(event.at)}>{formatRelative(event.at)}</time>
          </span>
        </p>
        {event.detail.length > 0 && (
          <ul className="text-muted mt-1 grid gap-0.5 font-mono text-[11px]">
            {event.detail.map((line, i) => <li key={i} className="truncate">{line}</li>)}
          </ul>
        )}
      </div>
    </li>
  );
}
