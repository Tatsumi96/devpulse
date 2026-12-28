"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { api } from "@/lib/api";
import { areaLabel } from "@/lib/colors";
import { formatNumber } from "@/lib/format";
import { projectKey } from "@/lib/live";

import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { Empty, ErrorState, Loading } from "../ui/states";

import { CommitDetailPanel } from "./commit-detail";
import { CommitLine } from "./shared";

const PAGE = 50;
const inputClass = "border-line bg-panel-2 placeholder:text-faint h-9 rounded-lg border px-3 text-sm outline-none";

export function CommitsView({ projectId, initialQuery = "", initialHash = null }: { projectId: string; initialQuery?: string; initialHash?: string | null }) {
  const [q, setQ] = useState(initialQuery);
  const [author, setAuthor] = useState("");
  const [area, setArea] = useState("");
  const [selected, setSelected] = useState<string | null>(initialHash);
  const deferredQ = useDeferredValue(q);
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const areas = projects.data?.find((p) => p.id === projectId)?.areas ?? [];
  const people = useQuery({ queryKey: projectKey(projectId, "contributors"), queryFn: () => api.contributors(projectId) });

  const list = useInfiniteQuery({
    queryKey: projectKey(projectId, "commits", deferredQ, author, area),
    queryFn: ({ pageParam }) => api.commits(projectId, { limit: PAGE, offset: pageParam, q: deferredQ, author, area }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });
  const commits = list.data?.pages.flatMap((p) => p.items) ?? [];
  const total = list.data?.pages[0]?.total ?? 0;

  return (
    <div>
      <PageTitle title="Commits" description={`${formatNumber(total)} commit(s) sur toutes les branches, du plus récent au plus ancien.`} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search aria-hidden size={14} className="text-faint absolute top-1/2 left-3 -translate-y-1/2" />
          <label htmlFor="commit-search" className="sr-only">Rechercher un commit</label>
          <input id="commit-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Message, hash, US-04…" className={`${inputClass} w-72 pl-8`} />
        </div>
        <label htmlFor="commit-author" className="sr-only">Auteur</label>
        <select id="commit-author" value={author} onChange={(e) => setAuthor(e.target.value)} className={inputClass}>
          <option value="">Tous les auteurs</option>
          {people.data?.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
        </select>
        <label htmlFor="commit-area" className="sr-only">Partie</label>
        <select id="commit-area" value={area} onChange={(e) => setArea(e.target.value)} className={inputClass}>
          <option value="">Toutes les parties</option>
          {[...areas.map((a) => a.id), "other"].map((id) => <option key={id} value={id}>{areaLabel(id, areas)}</option>)}
        </select>
      </div>

      <div className={`grid items-start gap-4 ${selected ? "xl:grid-cols-[1fr_32rem]" : ""}`}>
        <Panel>
          {list.isPending && <Loading />}
          {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
          {list.isSuccess && commits.length === 0 && <Empty>Aucun commit ne correspond.</Empty>}
          <div className="-mx-2 grid">
            {commits.map((c) => (
              <CommitLine key={c.hash} commit={c} areas={areas} isSelected={c.hash === selected} onSelect={setSelected} />
            ))}
          </div>
          {list.hasNextPage && (
            <button type="button" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}
              className="border-line-strong hover:bg-panel-2 mt-3 h-9 w-full cursor-pointer rounded-lg border text-sm disabled:opacity-50">
              {list.isFetchingNextPage ? "Chargement…" : `Charger ${PAGE} de plus`}
            </button>
          )}
        </Panel>
        {selected && <CommitDetailPanel projectId={projectId} hash={selected} areas={areas} onClose={() => setSelected(null)} />}
      </div>
    </div>
  );
}
