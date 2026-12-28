"use client";

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { formatDateTime, formatRelative, shortHash } from "@/lib/format";
import { projectKey } from "@/lib/live";
import type { Branch } from "@/lib/types";

import { Badge } from "../ui/badge";
import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Empty, ErrorState, Loading } from "../ui/states";

export function BranchesView({ projectId }: { projectId: string }) {
  const query = useQuery({ queryKey: projectKey(projectId, "branches"), queryFn: () => api.branches(projectId) });
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const local = query.data.branches.filter((b) => !b.isRemote);
  const remote = query.data.branches.filter((b) => b.isRemote);

  return (
    <div className="grid gap-4">
      <PageTitle title="Branches" description="Triées par dernier commit. ↑ commits à pousser, ↓ commits à récupérer par rapport à la branche suivie." />
      <Panel title={`Locales (${local.length})`}><BranchTable branches={local} /></Panel>
      <Panel title={`Distantes (${remote.length})`}><BranchTable branches={remote} /></Panel>
      <Panel title={`Tags (${query.data.tags.length})`}>
        {query.data.tags.length === 0 ? <Empty>Aucun tag.</Empty> : (
          <ul className="grid gap-1 font-mono text-xs">
            {query.data.tags.map((t) => (
              <li key={t.name} className="flex gap-3"><Badge color="var(--color-series-4)">{t.name}</Badge><span className="text-faint">{shortHash(t.hash)}</span><span className="text-muted ml-auto">{formatDateTime(t.date)}</span></li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function BranchTable({ branches }: { branches: Branch[] }) {
  if (branches.length === 0) return <Empty>Aucune branche.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead className="text-faint text-left text-xs">
          <tr><th className="pb-2 font-medium">Branche</th><th className="font-medium">Dernier commit</th><th className="font-medium">Auteur</th><th className="font-medium">Suivi</th><th className="text-right font-medium">Date</th></tr>
        </thead>
        <tbody>
          {branches.map((b) => (
            <tr key={b.name} className="border-line border-t">
              <td className="py-2 pr-3">
                <span className="flex items-center gap-2 font-mono text-xs">
                  {b.isCurrent && <span className="bg-good size-1.5 rounded-full" title="Branche courante" />}
                  <span className={b.isCurrent ? "text-text font-semibold" : "text-muted"}>{b.name}</span>
                  {b.isCurrent && <span className="text-good text-[11px]">courante</span>}
                </span>
              </td>
              <td className="max-w-md truncate pr-3"><span className="text-faint mr-2 font-mono text-xs">{shortHash(b.hash)}</span>{b.subject}</td>
              <td className="text-muted pr-3 text-xs whitespace-nowrap">{b.author}</td>
              <td className="pr-3 font-mono text-xs whitespace-nowrap">
                {b.upstream ? <><span className={b.ahead ? "text-warning" : "text-faint"}>↑{b.ahead}</span> <span className={b.behind ? "text-series-1" : "text-faint"}>↓{b.behind}</span> <span className="text-faint">{b.upstream}</span></> : <span className="text-faint">—</span>}
              </td>
              <td className="text-faint text-right text-xs whitespace-nowrap" title={formatDateTime(b.date)}>{formatRelative(b.date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
