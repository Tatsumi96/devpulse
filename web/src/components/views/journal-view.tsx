"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "@/lib/api";
import { formatDateTime, shortHash } from "@/lib/format";
import { projectKey } from "@/lib/live";

import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Segmented } from "../ui/segmented";
import { Empty, ErrorState, Loading } from "../ui/states";

import { EVENT_KINDS, EventLine } from "./shared";

export function JournalView({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<"events" | "reflog">("events");
  const [kind, setKind] = useState("all");
  const logs = useQuery({ queryKey: projectKey(projectId, "logs"), queryFn: () => api.logs(projectId), refetchInterval: 5000 });

  return (
    <div className="grid gap-4">
      <PageTitle title="Journal" description="Ce que DevPulse a vu se passer dans le dépôt (vérifié toutes les 3 s), et le reflog git.">
        <Segmented label="Source" value={tab} onChange={setTab}
          options={[{ value: "events", label: "Événements" }, { value: "reflog", label: "Reflog git" }]} />
      </PageTitle>
      {logs.isPending && <Loading />}
      {logs.isError && <ErrorState error={logs.error} onRetry={() => void logs.refetch()} />}
      {logs.data && tab === "events" && (
        <Panel action={
          <label className="text-muted flex items-center gap-2 text-xs">Type
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="border-line bg-panel-2 h-8 rounded-md border px-2">
              <option value="all">Tous</option>
              {EVENT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
          </label>} title={`${logs.data.events.length} événement(s)`}>
          {(() => {
            const events = logs.data.events.filter((e) => kind === "all" || e.kind === kind);
            return events.length === 0 ? <Empty>Aucun événement.</Empty> : (
              <ul className="divide-line divide-y">{events.map((e, i) => <EventLine key={`${e.at}-${i}`} event={e} />)}</ul>
            );
          })()}
        </Panel>
      )}
      {logs.data && tab === "reflog" && (
        <Panel title="Reflog de HEAD" subtitle="Chaque déplacement de HEAD : commit, checkout, reset, rebase, merge…">
          {logs.data.reflog.length === 0 ? <Empty>Reflog vide.</Empty> : (
            <ol className="grid gap-1 font-mono text-xs">
              {logs.data.reflog.map((r) => (
                <li key={r.selector} className="grid grid-cols-[4rem_6rem_1fr_auto] gap-3 py-0.5">
                  <span className="text-faint">{shortHash(r.hash)}</span>
                  <span className="text-series-7">{r.selector}</span>
                  <span className="text-muted truncate">{r.message}</span>
                  <span className="text-faint">{formatDateTime(r.date)}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
    </div>
  );
}
