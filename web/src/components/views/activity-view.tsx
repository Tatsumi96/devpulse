"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock3, Flame, Timer } from "lucide-react";
import { useState } from "react";

import { api } from "@/lib/api";
import { formatDay, formatDuration, formatNumber } from "@/lib/format";
import { projectKey } from "@/lib/live";

import { DailyBars } from "../charts/bars";
import type { DayMetric } from "../charts/bars";
import { lastDays } from "../charts/fill-days";
import { Heatmap } from "../charts/heatmap";
import { Punchcard } from "../charts/punchcard";
import { StackedWeeks } from "../charts/stacked-weeks";
import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Segmented } from "../ui/segmented";
import { Stat } from "../ui/stat";
import { ErrorState, Loading } from "../ui/states";

const METRICS = [
  { value: "commits", label: "Commits" },
  { value: "minutes", label: "Temps" },
  { value: "churn", label: "Lignes" },
] as const;
const RANGES = [
  { value: "14", label: "14 j" },
  { value: "30", label: "30 j" },
  { value: "90", label: "90 j" },
] as const;

export function ActivityView({ projectId }: { projectId: string }) {
  const [metric, setMetric] = useState<DayMetric>("commits");
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("30");
  const activity = useQuery({ queryKey: projectKey(projectId, "activity"), queryFn: () => api.activity(projectId) });
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const areas = projects.data?.find((p) => p.id === projectId)?.areas ?? [];

  if (activity.isPending) return <Loading />;
  if (activity.isError) return <ErrorState error={activity.error} onRetry={() => void activity.refetch()} />;
  const data = activity.data;
  const visibleDays = lastDays(data.days, Number(range));
  const busiest = [...data.days].sort((a, b) => b.commits - a.commits)[0];
  const perActiveDay = data.activeDays ? data.totalMinutes / data.activeDays : 0;

  return (
    <div className="grid gap-4">
      <PageTitle title="Activité" description="Trafic de développement au jour le jour. Le temps est estimé d’après l’écart entre commits (séance coupée après 2 h sans commit, 30 min comptées pour le premier commit d’une séance)." />
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="Jours actifs" Icon={CalendarDays} value={data.activeDays} hint={busiest ? `Record : ${busiest.commits} commits le ${formatDay(busiest.date)}` : undefined} />
        <Stat label="Série en cours" Icon={Flame} value={`${data.streak} j`} hint={`Plus longue : ${data.longestStreak} j`} />
        <Stat label="Temps total estimé" Icon={Clock3} value={formatDuration(data.totalMinutes)} hint={`${formatNumber(data.days.reduce((s, d) => s + d.commits, 0))} commits`} />
        <Stat label="Par jour actif" Icon={Timer} value={formatDuration(perActiveDay)} hint="Temps moyen estimé" />
      </div>
      <Panel title="Activité quotidienne" subtitle="Lignes : ajouts au-dessus de l’axe, suppressions en dessous"
        action={<><Segmented label="Mesure" value={metric} options={METRICS} onChange={setMetric} /><Segmented label="Période" value={range} options={RANGES} onChange={setRange} /></>}>
        <DailyBars days={visibleDays} metric={metric} height={180} />
      </Panel>
      <Panel title="Calendrier" subtitle="Commits par jour sur les 12 derniers mois">
        <Heatmap days={data.days} />
      </Panel>
      <div className="grid gap-4 2xl:grid-cols-2">
        <Panel title="Heures de travail" subtitle="Commits par jour de la semaine et par heure (heure de l’auteur)">
          <Punchcard grid={data.punchcard} />
        </Panel>
        <Panel title="Front, back et le reste" subtitle="Lignes changées par semaine, par partie du projet">
          <StackedWeeks days={data.days} areas={areas} />
        </Panel>
      </div>
    </div>
  );
}
