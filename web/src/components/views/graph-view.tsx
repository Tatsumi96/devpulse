"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "@/lib/api";
import { projectKey } from "@/lib/live";

import { GitGraph } from "../charts/git-graph";
import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Segmented } from "../ui/segmented";
import { Empty, ErrorState, Loading } from "../ui/states";

import { CommitDetailPanel } from "./commit-detail";

const LIMITS = [
  { value: "200", label: "200" },
  { value: "500", label: "500" },
  { value: "2000", label: "2 000" },
] as const;

export function GraphView({ projectId }: { projectId: string }) {
  const [limit, setLimit] = useState<(typeof LIMITS)[number]["value"]>("200");
  const [selected, setSelected] = useState<string | null>(null);
  const graph = useQuery({ queryKey: projectKey(projectId, "graph", limit), queryFn: () => api.graph(projectId, Number(limit)) });
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const areas = projects.data?.find((p) => p.id === projectId)?.areas ?? [];

  return (
    <div>
      <PageTitle title="Graphe git" description="Toutes les branches ; un cercle évidé marque une fusion. Cliquez un commit pour son détail.">
        <Segmented label="Nombre de commits" value={limit} options={LIMITS} onChange={setLimit} />
      </PageTitle>
      <div className={`grid items-start gap-4 ${selected ? "xl:grid-cols-[1fr_32rem]" : ""}`}>
        <Panel>
          {graph.isPending && <Loading />}
          {graph.isError && <ErrorState error={graph.error} onRetry={() => void graph.refetch()} />}
          {graph.data && (graph.data.rows.length === 0 ? <Empty>Aucun commit.</Empty> : (
            <div className="overflow-x-auto">
              <GitGraph rows={graph.data.rows} lanes={graph.data.lanes} selected={selected} onSelect={setSelected} />
            </div>
          ))}
        </Panel>
        {selected && <CommitDetailPanel projectId={projectId} hash={selected} areas={areas} onClose={() => setSelected(null)} />}
      </div>
    </div>
  );
}
