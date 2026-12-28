"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { areaColor, areaLabel } from "@/lib/colors";
import { formatDate, formatDuration, formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { projectKey } from "@/lib/live";

import { lastDays } from "../charts/fill-days";
import { Sparkline } from "../charts/sparkline";
import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Empty, ErrorState, Loading } from "../ui/states";

import { Churn } from "./shared";

export function ContributorsView({ projectId }: { projectId: string }) {
  const people = useQuery({ queryKey: projectKey(projectId, "contributors"), queryFn: () => api.contributors(projectId) });
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const areas = projects.data?.find((p) => p.id === projectId)?.areas ?? [];
  if (people.isPending) return <Loading />;
  if (people.isError) return <ErrorState error={people.error} onRetry={() => void people.refetch()} />;
  const total = people.data.reduce((s, p) => s + p.commits, 0) || 1;

  return (
    <div>
      <PageTitle title="Contributeurs" description="Regroupés par nom ; plusieurs adresses e-mail d’une même personne sont fusionnées." />
      {people.data.length === 0 ? <Empty>Aucun contributeur.</Empty> : (
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {people.data.map((p) => {
            const areaTotal = Object.values(p.areas).reduce((a, b) => a + b, 0) || 1;
            const series = lastDays(Object.entries(p.days).map(([date, commits]) => ({ date, commits, additions: 0, deletions: 0, minutes: 0, areas: {} })), 30).map((d) => d.commits);
            return (
              <Panel key={p.name}>
                <div className="flex items-start gap-3">
                  <span className="bg-accent-soft text-accent grid size-10 shrink-0 place-items-center rounded-full font-mono font-semibold">
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-faint truncate text-xs">{p.emails.join(", ")}</p>
                  </div>
                  <Sparkline values={series} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="bg-panel-2 rounded-lg py-2"><dd className="font-mono text-lg font-semibold">{p.commits}</dd><dt className="text-faint text-[11px]">commits · {formatPercent((p.commits / total) * 100)}</dt></div>
                  <div className="bg-panel-2 rounded-lg py-2"><dd className="font-mono text-lg font-semibold">{p.activeDays}</dd><dt className="text-faint text-[11px]">jours actifs</dt></div>
                  <div className="bg-panel-2 rounded-lg py-2"><dd className="font-mono text-lg font-semibold">{formatDuration(p.minutes)}</dd><dt className="text-faint text-[11px]">temps estimé</dt></div>
                </dl>
                <p className="mt-3 flex items-center justify-between text-xs">
                  <Churn additions={p.additions} deletions={p.deletions} />
                  <span className="text-faint">depuis le {formatDate(p.first)} · dernier {formatRelative(p.last)}</span>
                </p>
                <div className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full" role="img"
                  aria-label={Object.entries(p.areas).map(([a, n]) => `${areaLabel(a, areas)} ${formatPercent((n / areaTotal) * 100)}`).join(", ")}>
                  {Object.entries(p.areas).sort((a, b) => b[1] - a[1]).map(([a, n]) => (
                    <span key={a} style={{ width: `${(n / areaTotal) * 100}%`, background: areaColor(a, areas) }} />
                  ))}
                </div>
                <p className="text-muted mt-1.5 flex flex-wrap gap-x-3 text-[11px]">
                  {Object.entries(p.areas).sort((a, b) => b[1] - a[1]).map(([a, n]) => (
                    <span key={a}>{areaLabel(a, areas)} {formatPercent((n / areaTotal) * 100)} <span className="text-faint">({formatNumber(n)} l.)</span></span>
                  ))}
                </p>
              </Panel>
            );
          })}
        </div>
      )}
    </div>
  );
}
