"use client";

import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import { api } from "@/lib/api";
import { areaColor } from "@/lib/colors";
import { formatDateTime, shortHash } from "@/lib/format";
import { projectKey } from "@/lib/live";
import type { Area } from "@/lib/types";

import { Panel } from "../ui/panel";
import { ErrorState, Loading } from "../ui/states";

import { Churn } from "./shared";

/** Détail d'un commit : message complet, auteur, fichiers et lignes changées. */
export function CommitDetailPanel({ projectId, hash, areas, onClose }: { projectId: string; hash: string; areas: Area[]; onClose: () => void }) {
  const query = useQuery({ queryKey: projectKey(projectId, "commit", hash), queryFn: () => api.commit(projectId, hash) });
  return (
    <Panel title={`Commit ${shortHash(hash)}`} className="xl:sticky xl:top-6"
      action={<button type="button" onClick={onClose} aria-label="Fermer le détail" className="text-faint hover:text-text cursor-pointer"><X aria-hidden size={16} /></button>}>
      {query.isPending && <Loading />}
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && (() => {
        const c = query.data;
        const additions = c.files.reduce((s, f) => s + f.additions, 0);
        const deletions = c.files.reduce((s, f) => s + f.deletions, 0);
        return (
          <div className="grid gap-4">
            <div>
              <p className="text-[15px] font-medium">{c.subject}</p>
              {c.body && <pre className="text-muted mt-2 font-sans text-xs whitespace-pre-wrap">{c.body}</pre>}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
              <dt className="text-faint">Auteur</dt><dd>{c.author} <span className="text-faint">&lt;{c.email}&gt;</span></dd>
              <dt className="text-faint">Date</dt><dd>{formatDateTime(c.date)}</dd>
              {c.committer !== c.author && (<><dt className="text-faint">Commité par</dt><dd>{c.committer}</dd></>)}
              <dt className="text-faint">Hash</dt><dd className="font-mono break-all">{c.hash}</dd>
              <dt className="text-faint">Parents</dt><dd className="font-mono">{c.parents.map(shortHash).join(", ") || "—"}</dd>
              <dt className="text-faint">Changements</dt><dd>{c.files.length} fichier(s) · <Churn additions={additions} deletions={deletions} /></dd>
            </dl>
            <ul className="border-line divide-line max-h-[50vh] divide-y overflow-y-auto rounded-lg border font-mono text-xs">
              {c.files.map((f) => {
                const total = f.additions + f.deletions || 1;
                return (
                  <li key={f.path} className="flex items-center gap-2 px-2 py-1.5">
                    <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: areaColor(f.area, areas) }} />
                    <span className="text-muted min-w-0 flex-1 truncate" title={f.path}>{f.path}</span>
                    <span className="bg-panel-2 flex h-1.5 w-12 shrink-0 gap-px overflow-hidden rounded-full" aria-hidden>
                      <span className="bg-series-3" style={{ width: `${(f.additions / total) * 100}%` }} />
                      <span className="bg-series-8" style={{ width: `${(f.deletions / total) * 100}%` }} />
                    </span>
                    <Churn additions={f.additions} deletions={f.deletions} />
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })()}
    </Panel>
  );
}
