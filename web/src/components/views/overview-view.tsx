"use client";

import { useQuery } from "@tanstack/react-query";
import { Clock3, Code2, Flame, GitBranch, GitCommitHorizontal, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/api";
import { areaColor, areaLabel, languageColor } from "@/lib/colors";
import { formatDuration, formatNumber, formatPercent, formatRelative, shortHash } from "@/lib/format";
import { projectKey } from "@/lib/live";
import type { Overview } from "@/lib/types";

import { DailyBars } from "../charts/bars";
import type { DayMetric } from "../charts/bars";
import { lastDays } from "../charts/fill-days";
import { ShareBar } from "../charts/share-bar";
import { Badge } from "../ui/badge";
import { Panel } from "../ui/panel";
import { ProgressBar, ProgressRing } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { Stat } from "../ui/stat";
import { Empty, ErrorState, Loading } from "../ui/states";

import { CommitLine, EventLine } from "./shared";

const METRICS = [
  { value: "commits", label: "Commits" },
  { value: "minutes", label: "Temps" },
  { value: "churn", label: "Lignes" },
] as const;

export function OverviewView({ projectId }: { projectId: string }) {
  const query = useQuery({ queryKey: projectKey(projectId, "overview"), queryFn: () => api.overview(projectId) });
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <OverviewContent data={query.data} projectId={projectId} />;
}

function OverviewContent({ data, projectId }: { data: Overview; projectId: string }) {
  const [metric, setMetric] = useState<DayMetric>("commits");
  const router = useRouter();
  const { project, workingTree: tree, totals, progress } = data;
  const base = `/p/${projectId}`;
  const dirty = tree.files.length;

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{project.name}</h1>
        {tree.branch && <Badge color="var(--color-accent)">{tree.branch}</Badge>}
        {tree.upstream && (
          <span className="text-faint font-mono text-xs">
            ↑{tree.ahead} ↓{tree.behind} <span className="text-muted">{tree.upstream}</span>
          </span>
        )}
        {data.head && (
          <span className="text-faint ml-auto font-mono text-xs">
            HEAD {shortHash(data.head.hash)} · {formatRelative(data.head.date)}
          </span>
        )}
      </header>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Progression" subtitle="Checklist du projet ; une tâche en cours compte pour moitié" className="xl:col-span-2"
          action={<Link href={`${base}/progression`} className="text-accent text-xs hover:underline">Ouvrir la checklist →</Link>}>
          {progress.global.total === 0 ? (
            <Empty>
              Aucune tâche. <Link href={`${base}/progression`} className="text-accent hover:underline">Créer ou importer une checklist</Link>
            </Empty>
          ) : (
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              <ProgressRing percent={progress.global.percent} label="Progression globale"
                caption={`${progress.global.done}/${progress.global.total} tâches`} />
              <ul className="grid w-full gap-4">
                {progress.areas.map((area) => (
                  <li key={area.key}>
                    <p className="mb-1.5 flex items-center gap-2 text-sm">
                      <span aria-hidden className="size-2 rounded-full" style={{ background: areaColor(area.key, project.areas) }} />
                      <span className="font-medium">{areaLabel(area.key, project.areas)}</span>
                      <span className="text-faint ml-auto font-mono text-xs tabular-nums">
                        {area.done} faites · {area.doing} en cours · {area.total} au total
                      </span>
                      <span className="w-14 text-right font-mono text-sm font-semibold tabular-nums">{formatPercent(area.percent)}</span>
                    </p>
                    <ProgressBar percent={area.percent} color={areaColor(area.key, project.areas)}
                      label={`Progression ${areaLabel(area.key, project.areas)}`} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="Arbre de travail" subtitle={dirty === 0 ? "Rien à commiter" : `${dirty} fichier(s) modifié(s)`}>
          <dl className="grid grid-cols-4 gap-2 text-center">
            {[
              ["Indexés", tree.staged, "var(--color-good)"],
              ["Modifiés", tree.modified, "var(--color-warning)"],
              ["Nouveaux", tree.untracked, "var(--color-series-1)"],
              ["Conflits", tree.conflicted, "var(--color-critical)"],
            ].map(([label, value, color]) => (
              <div key={label as string} className="bg-panel-2 rounded-lg py-2">
                <dd className="font-mono text-lg font-semibold tabular-nums" style={{ color: (value as number) > 0 ? (color as string) : undefined }}>{value}</dd>
                <dt className="text-faint text-[11px]">{label}</dt>
              </div>
            ))}
          </dl>
          {dirty > 0 ? (
            <ul className="mt-3 grid max-h-40 gap-1 overflow-y-auto font-mono text-xs">
              {tree.files.map((f) => (
                <li key={f.path} className="flex gap-2">
                  <span className="text-warning w-5 shrink-0">{f.code.trim()}</span>
                  <span className="text-muted truncate" title={f.path}>{f.path}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-faint mt-3 text-center text-xs">Arbre propre ✓</p>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 2xl:grid-cols-6">
        <Stat label="Commits" Icon={GitCommitHorizontal} value={formatNumber(totals.commits)}
          hint={`${data.today.commits} aujourd’hui · ${data.week.commits} sur 7 jours`} />
        <Stat label="Temps estimé" Icon={Clock3} value={formatDuration(data.week.minutes)}
          hint={`7 derniers jours · ${formatDuration(data.totalMinutes)} au total`} />
        <Stat label="Série" Icon={Flame} value={`${data.streak} j`} hint={`Record ${data.longestStreak} j · ${data.activeDays} jours actifs`} />
        <Stat label="Lignes de code" Icon={Code2} value={formatNumber(totals.lines)} hint={`${formatNumber(totals.files)} fichiers suivis`} />
        <Stat label="Contributeurs" Icon={Users} value={totals.contributors} hint={data.lastCommit ? `Dernier commit ${formatRelative(data.lastCommit)}` : "Aucun commit"} />
        <Stat label="Branches" Icon={GitBranch} value={totals.branches} hint={`${totals.remoteBranches} distantes · ${totals.tags} tags`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="30 derniers jours" subtitle="Survolez une colonne pour le détail" className="xl:col-span-2"
          action={<Segmented label="Mesure" value={metric} options={METRICS} onChange={setMetric} />}>
          <DailyBars days={lastDays(data.days, 30)} metric={metric} />
        </Panel>
        <Panel title="Code" subtitle={`${formatNumber(totals.lines)} lignes`}>
          <p className="text-muted mb-2 text-xs font-medium">Par partie</p>
          <ShareBar items={data.codeAreas.map((a) => ({ key: a.area, label: areaLabel(a.area, project.areas), value: a.lines, color: areaColor(a.area, project.areas) }))} />
          <p className="text-muted mt-5 mb-2 text-xs font-medium">Par langage</p>
          <ShareBar maxItems={5} items={data.languages.map((l) => ({ key: l.name, label: l.name, value: l.lines, color: languageColor(l.name) }))} />
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Derniers commits" action={<Link href={`${base}/commits`} className="text-accent text-xs hover:underline">Tout l’historique →</Link>}>
          {data.recentCommits.length === 0 ? <Empty>Aucun commit.</Empty> : (
            <div className="-mx-2 grid">
              {data.recentCommits.map((c) => <CommitLine key={c.hash} commit={c} areas={project.areas} onSelect={(hash) => router.push(`${base}/commits?c=${hash}`)} />)}
            </div>
          )}
        </Panel>
        <Panel title="Journal en direct" subtitle="Commits, checkouts, fichiers modifiés…"
          action={<Link href={`${base}/journal`} className="text-accent text-xs hover:underline">Tout le journal →</Link>}>
          {data.recentEvents.length === 0 ? <Empty>Rien pour l’instant.</Empty> : (
            <ul className="divide-line divide-y">
              {data.recentEvents.map((e, i) => <EventLine key={`${e.at}-${i}`} event={e} />)}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
