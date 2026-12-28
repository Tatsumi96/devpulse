"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderGit2, FolderSearch, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/api";
import { areaColor, areaLabel } from "@/lib/colors";
import { formatNumber, formatPercent, formatRelative } from "@/lib/format";
import { projectKey } from "@/lib/live";
import type { Project } from "@/lib/types";

import { Badge } from "../ui/badge";
import { Panel } from "../ui/panel";
import { ProgressBar } from "../ui/progress";
import { Empty, ErrorState, Loading } from "../ui/states";

const inputClass = "border-line bg-panel-2 placeholder:text-faint h-10 rounded-lg border px-3 text-sm outline-none";

export function HomeView() {
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  return (
    <main className="relative min-h-screen">
      <div aria-hidden className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-96 opacity-50" />
      <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-10 md:px-6">
        <header className="flex items-center gap-3">
          <span className="bg-accent-soft text-accent grid size-10 place-items-center rounded-xl"><FolderGit2 aria-hidden size={20} /></span>
          <div>
            <h1 className="font-mono text-2xl font-semibold tracking-tight">dev<span className="text-accent">pulse</span></h1>
            <p className="text-muted text-sm">Suivi local de vos dépôts git : progression, activité, graphe, statistiques.</p>
          </div>
        </header>
        {projects.isPending && <Loading />}
        {projects.isError && <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />}
        {projects.data && (
          <section aria-label="Projets suivis" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.data.map((p) => <ProjectCard key={p.id} project={p} />)}
          </section>
        )}
        <AddProject existing={projects.data ?? []} />
      </div>
    </main>
  );
}

function ProjectCard({ project }: { project: Project }) {
  const overview = useQuery({ queryKey: projectKey(project.id, "overview"), queryFn: () => api.overview(project.id), refetchInterval: 15_000 });
  const data = overview.data;
  return (
    <Link href={`/p/${project.id}`} className="border-line bg-panel hover:border-line-strong group rounded-xl border p-5 transition-colors">
      <p className="flex items-center gap-2">
        <span className="font-semibold group-hover:underline">{project.name}</span>
        {data?.workingTree.branch && <Badge color="var(--color-accent)" className="ml-auto">{data.workingTree.branch}</Badge>}
      </p>
      <p className="text-faint mt-1 truncate font-mono text-[11px]" title={project.path}>{project.path}</p>
      {overview.isError && <p className="text-critical mt-4 text-sm">{overview.error.message}</p>}
      {data && (
        <>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-semibold tabular-nums">{formatPercent(data.progress.global.percent)}</span>
            <span className="text-faint text-xs">{data.progress.global.total ? `${data.progress.global.done}/${data.progress.global.total} tâches` : "pas de checklist"}</span>
          </div>
          <ul className="mt-3 grid gap-2">
            {data.progress.areas.filter((a) => a.key !== "other").map((a) => (
              <li key={a.key} className="grid grid-cols-[5.5rem_1fr_3rem] items-center gap-2 text-xs">
                <span className="text-muted truncate">{areaLabel(a.key, project.areas)}</span>
                <ProgressBar percent={a.percent} color={areaColor(a.key, project.areas)} height={4} label={areaLabel(a.key, project.areas)} />
                <span className="text-right font-mono">{formatPercent(a.percent)}</span>
              </li>
            ))}
          </ul>
          <p className="text-faint mt-4 flex flex-wrap gap-x-3 font-mono text-[11px]">
            <span>{formatNumber(data.totals.commits)} commits</span>
            <span>{formatNumber(data.totals.lines)} lignes</span>
            <span>{data.workingTree.files.length} modif.</span>
            {data.lastCommit && <span>dernier {formatRelative(data.lastCommit)}</span>}
          </p>
        </>
      )}
    </Link>
  );
}

function AddProject({ existing }: { existing: Project[] }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [path, setPath] = useState("");
  const [name, setName] = useState("");
  const [root, setRoot] = useState("~");
  const [searched, setSearched] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: (target: string) => api.addProject(target, name || undefined),
    onSuccess: async (project) => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push(`/p/${project.id}`);
    },
  });
  const discovery = useQuery({ queryKey: ["discover", searched], queryFn: () => api.discover(searched ?? undefined), enabled: searched !== null });
  const tracked = new Set(existing.map((p) => p.path));

  return (
    <Panel title="Suivre un dépôt git" subtitle="Lecture seule : DevPulse ne modifie jamais le dépôt.">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate(path); }}>
        <label className="text-muted grid min-w-80 flex-1 gap-1 text-xs">Chemin du dépôt
          <input required value={path} onChange={(e) => setPath(e.target.value)} placeholder="~/projets/mon-app" className={`${inputClass} font-mono`} />
        </label>
        <label className="text-muted grid gap-1 text-xs">Nom (facultatif)
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <button type="submit" disabled={add.isPending} className="bg-accent inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-4 text-sm font-semibold text-black disabled:opacity-50">
          <Plus aria-hidden size={16} /> Suivre
        </button>
        {add.isError && <p role="alert" className="text-critical w-full text-sm">{add.error.message}</p>}
      </form>
      <form className="border-line mt-5 flex flex-wrap items-end gap-3 border-t pt-5" onSubmit={(e) => { e.preventDefault(); setSearched(root); }}>
        <label className="text-muted grid min-w-64 flex-1 gap-1 text-xs">Chercher les dépôts sous
          <input value={root} onChange={(e) => setRoot(e.target.value)} className={`${inputClass} font-mono`} />
        </label>
        <button type="submit" className="border-line-strong hover:bg-panel-2 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border px-4 text-sm">
          <FolderSearch aria-hidden size={16} /> Découvrir
        </button>
      </form>
      {discovery.isFetching && <p role="status" className="text-muted mt-3 text-sm">Recherche…</p>}
      {discovery.isError && <div className="mt-3"><ErrorState error={discovery.error} /></div>}
      {discovery.data && (discovery.data.repositories.length === 0 ? <Empty>Aucun dépôt sous {discovery.data.root}.</Empty> : (
        <ul className="mt-3 grid max-h-80 gap-1 overflow-y-auto font-mono text-xs">
          {discovery.data.repositories.map((repo) => (
            <li key={repo} className="hover:bg-panel-2 flex items-center gap-3 rounded-md px-2 py-1.5">
              <span className="text-muted min-w-0 flex-1 truncate" title={repo}>{repo}</span>
              {tracked.has(repo) ? <span className="text-good">suivi</span> : (
                <button type="button" disabled={add.isPending} onClick={() => add.mutate(repo)} className="text-accent cursor-pointer hover:underline">Suivre</button>
              )}
            </li>
          ))}
        </ul>
      ))}
    </Panel>
  );
}
