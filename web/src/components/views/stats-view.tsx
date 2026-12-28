"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { areaColor, areaLabel, languageColor } from "@/lib/colors";
import { formatNumber } from "@/lib/format";
import { projectKey } from "@/lib/live";

import { ShareBar } from "../charts/share-bar";
import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Stat } from "../ui/stat";
import { ErrorState, Loading } from "../ui/states";

import { Churn } from "./shared";

export function StatsView({ projectId }: { projectId: string }) {
  const stats = useQuery({ queryKey: projectKey(projectId, "stats"), queryFn: () => api.stats(projectId) });
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const areas = projects.data?.find((p) => p.id === projectId)?.areas ?? [];
  if (stats.isPending) return <Loading />;
  if (stats.isError) return <ErrorState error={stats.error} onRetry={() => void stats.refetch()} />;
  const s = stats.data;
  const maxMonth = Math.max(1, ...s.months.map((m) => m.commits));

  return (
    <div className="grid gap-4">
      <PageTitle title="Statistiques" description={`Fichiers suivis par git, lus dans l’arbre de travail. ${s.skippedFiles} fichier(s) ignoré(s) : verrous de dépendances ou plus de 1 Mo.`} />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Lignes" value={formatNumber(s.lines)} />
        <Stat label="Fichiers" value={formatNumber(s.files)} />
        <Stat label="Langages" value={s.languages.filter((l) => l.lines > 0).length} />
        <Stat label="Mois actifs" value={s.months.length} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Langages">
          <ShareBar items={s.languages.map((l) => ({ key: l.name, label: l.name, value: l.lines, color: languageColor(l.name) }))} />
          <table className="mt-4 w-full text-sm">
            <thead className="text-faint text-left text-xs"><tr><th className="py-1 font-medium">Langage</th><th className="text-right font-medium">Fichiers</th><th className="text-right font-medium">Lignes</th></tr></thead>
            <tbody className="font-mono text-xs">
              {s.languages.map((l) => (
                <tr key={l.name} className="border-line border-t">
                  <td className="py-1.5 font-sans text-sm">{l.name}</td>
                  <td className="text-muted text-right tabular-nums">{formatNumber(l.files)}</td>
                  <td className="text-right tabular-nums">{formatNumber(l.lines)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="Parties du projet">
          <ShareBar items={s.areas.map((a) => ({ key: a.area, label: areaLabel(a.area, areas), value: a.lines, color: areaColor(a.area, areas) }))} />
          <ul className="mt-4 grid gap-4">
            {s.areas.map((a) => (
              <li key={a.area}>
                <p className="flex items-center gap-2 text-sm font-medium">
                  <span aria-hidden className="size-2 rounded-full" style={{ background: areaColor(a.area, areas) }} />
                  {areaLabel(a.area, areas)}
                  <span className="text-faint ml-auto font-mono text-xs">{formatNumber(a.files)} fichiers · {formatNumber(a.lines)} lignes</span>
                </p>
                <p className="text-muted mt-1 text-xs">{a.languages.filter((l) => l.lines > 0).slice(0, 5).map((l) => `${l.name} ${formatNumber(l.lines)}`).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Fichiers les plus modifiés" subtitle="Nombre de commits qui les touchent">
          <ol className="grid gap-1 font-mono text-xs">
            {s.churn.map((f, i) => (
              <li key={f.path} className="flex items-center gap-3">
                <span className="text-faint w-5 text-right">{i + 1}</span>
                <span className="text-muted min-w-0 flex-1 truncate" title={f.path}>{f.path}</span>
                <span className="w-20 shrink-0 text-right whitespace-nowrap">{f.commits} commits</span>
                <Churn additions={f.additions} deletions={f.deletions} />
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Plus gros fichiers">
          <ol className="grid gap-1 font-mono text-xs">
            {s.largestFiles.map((f) => (
              <li key={f.path} className="flex items-center gap-3">
                <span aria-hidden className="size-1.5 rounded-full" style={{ background: areaColor(f.area, areas) }} />
                <span className="text-muted min-w-0 flex-1 truncate" title={f.path}>{f.path}</span>
                <span className="tabular-nums">{formatNumber(f.lines)} l.</span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
      <Panel title="Par mois">
        <ul className="grid gap-2">
          {s.months.map((m) => (
            <li key={m.month} className="grid grid-cols-[5rem_1fr_auto_auto] items-center gap-3 text-xs">
              <span className="text-muted font-mono">{m.month}</span>
              <span className="bg-panel-2 h-2 overflow-hidden rounded-full">
                <span className="bg-series-1 block h-full rounded-full" style={{ width: `${(m.commits / maxMonth) * 100}%` }} />
              </span>
              <span className="w-20 text-right font-mono">{m.commits} commits</span>
              <Churn additions={m.additions} deletions={m.deletions} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
