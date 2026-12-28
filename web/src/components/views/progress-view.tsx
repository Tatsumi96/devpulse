"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, CircleDot, Download, Plus, Search, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { api } from "@/lib/api";
import { areaColor, areaLabel } from "@/lib/colors";
import { formatPercent, formatRelative } from "@/lib/format";
import { projectKey } from "@/lib/live";
import type { Area, ProgressReport, Task, TaskStatus } from "@/lib/types";

import { Badge } from "../ui/badge";
import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { ProgressBar, ProgressRing } from "../ui/progress";
import { Segmented } from "../ui/segmented";
import { Empty, ErrorState, Loading } from "../ui/states";

const STATUS = {
  todo: { label: "À faire", Icon: Circle, color: "var(--color-faint)", next: "doing" },
  doing: { label: "En cours", Icon: CircleDot, color: "var(--color-warning)", next: "done" },
  done: { label: "Terminé", Icon: CheckCircle2, color: "var(--color-good)", next: "todo" },
} as const satisfies Record<TaskStatus, unknown>;

type StatusFilter = "all" | TaskStatus;
const STATUS_FILTERS = [
  { value: "all", label: "Toutes" },
  { value: "todo", label: "À faire" },
  { value: "doing", label: "En cours" },
  { value: "done", label: "Terminées" },
] as const;

const inputClass =
  "border-line bg-panel-2 placeholder:text-faint focus:border-line-strong h-9 rounded-lg border px-3 text-sm outline-none";

export function ProgressView({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const checklist = useQuery({ queryKey: projectKey(projectId, "checklist"), queryFn: () => api.checklist(projectId) });
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const areas = projects.data?.find((p) => p.id === projectId)?.areas ?? [];
  const [status, setStatus] = useState<StatusFilter>("all");
  const [area, setArea] = useState("all");
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<"none" | "add" | "import">("none");

  const refresh = () => queryClient.invalidateQueries({ queryKey: projectKey(projectId) });
  const update = useMutation({
    mutationFn: ({ id, change }: { id: string; change: Parameters<typeof api.updateTask>[2] }) =>
      api.updateTask(projectId, id, change),
    onSuccess: refresh,
  });
  const remove = useMutation({ mutationFn: (id: string) => api.removeTask(projectId, id), onSuccess: refresh });

  const items = checklist.data?.items;
  const groups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const filtered = (items ?? []).filter(
      (t) =>
        (status === "all" || t.status === status) &&
        (area === "all" || t.area === area) &&
        (!needle || `${t.id} ${t.title} ${t.refs.join(" ")} ${t.note}`.toLowerCase().includes(needle)),
    );
    const map = new Map<string, Task[]>();
    for (const task of filtered) {
      const key = task.group || "Sans étape";
      map.set(key, [...(map.get(key) ?? []), task]);
    }
    return [...map.entries()];
  }, [items, status, area, search]);

  if (checklist.isPending) return <Loading />;
  if (checklist.isError) return <ErrorState error={checklist.error} onRetry={() => void checklist.refetch()} />;
  const { progress } = checklist.data;
  const allGroups = [...new Set((items ?? []).map((t) => t.group).filter(Boolean))];

  return (
    <div className="grid gap-4">
      <PageTitle title="Progression" description="Checklist propre à DevPulse : rien n’est écrit dans le dépôt suivi.">
        <button type="button" onClick={() => setPanel(panel === "import" ? "none" : "import")} className="border-line-strong hover:bg-panel-2 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm">
          <Upload aria-hidden size={15} /> Importer
        </button>
        <a href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(items ?? [], null, 1))}`} download={`${projectId}-checklist.json`}
          className="border-line-strong hover:bg-panel-2 inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm">
          <Download aria-hidden size={15} /> Exporter
        </a>
        <button type="button" onClick={() => setPanel(panel === "add" ? "none" : "add")} className="bg-accent hover:bg-accent/90 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-semibold text-black">
          <Plus aria-hidden size={15} /> Nouvelle tâche
        </button>
      </PageTitle>

      {panel === "add" && <AddTask projectId={projectId} areas={areas} groups={allGroups} onDone={() => { setPanel("none"); void refresh(); }} />}
      {panel === "import" && <ImportTasks projectId={projectId} onDone={() => { setPanel("none"); void refresh(); }} />}

      <Summary progress={progress} areas={areas} />

      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search aria-hidden size={14} className="text-faint absolute top-1/2 left-3 -translate-y-1/2" />
            <label htmlFor="task-search" className="sr-only">Rechercher une tâche</label>
            <input id="task-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher (titre, T-012, US-04…)" className={`${inputClass} w-72 pl-8`} />
          </div>
          <Segmented label="Statut" value={status} options={STATUS_FILTERS} onChange={setStatus} />
          <label htmlFor="task-area" className="sr-only">Partie</label>
          <select id="task-area" value={area} onChange={(e) => setArea(e.target.value)} className={inputClass}>
            <option value="all">Toutes les parties</option>
            {[...areas.map((a) => a.id), "other"].map((id) => <option key={id} value={id}>{areaLabel(id, areas)}</option>)}
          </select>
          {update.isError && <p role="alert" className="text-critical text-sm">{update.error.message}</p>}
        </div>

        {(items ?? []).length === 0 ? (
          <Empty>La checklist est vide : ajoutez une tâche ou importez une liste (JSON ou Markdown).</Empty>
        ) : groups.length === 0 ? (
          <Empty>Aucune tâche ne correspond aux filtres.</Empty>
        ) : (
          <div className="grid gap-6">
            {groups.map(([group, tasks]) => (
              <section key={group}>
                <h2 className="text-muted mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
                  {group}
                  <span className="text-faint font-mono normal-case">{tasks.filter((t) => t.status === "done").length}/{tasks.length}</span>
                </h2>
                <ul className="border-line divide-line divide-y rounded-lg border">
                  {tasks.map((task) => (
                    <TaskRow key={task.id} task={task} areas={areas} projectId={projectId}
                      isBusy={update.isPending && update.variables?.id === task.id}
                      onStatus={(next) => update.mutate({ id: task.id, change: { status: next } })}
                      onArea={(next) => update.mutate({ id: task.id, change: { area: next } })}
                      onRemove={() => {
                        if (window.confirm(`Supprimer la tâche « ${task.title} » ?`)) remove.mutate(task.id);
                      }} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

function Summary({ progress, areas }: { progress: ProgressReport; areas: Area[] }) {
  return (
    <div className="grid gap-4 xl:grid-cols-[auto_1fr_1fr]">
      <Panel>
        <div className="flex items-center gap-5">
          <ProgressRing percent={progress.global.percent} label="Progression globale" caption="global" />
          <dl className="grid gap-2 text-sm">
            {(["done", "doing", "todo"] as const).map((s) => {
              const S = STATUS[s];
              return (
                <div key={s} className="flex items-center gap-2">
                  <S.Icon aria-hidden size={14} style={{ color: S.color }} />
                  <dt className="text-muted w-20">{S.label}</dt>
                  <dd className="font-mono font-semibold tabular-nums">{progress.global[s]}</dd>
                </div>
              );
            })}
          </dl>
        </div>
      </Panel>
      <Panel title="Par partie">
        <ul className="grid gap-3">
          {progress.areas.map((a) => (
            <li key={a.key}>
              <p className="mb-1 flex text-sm">
                <span className="font-medium">{areaLabel(a.key, areas)}</span>
                <span className="text-faint ml-auto font-mono text-xs">{a.done}/{a.total} · {formatPercent(a.percent)}</span>
              </p>
              <ProgressBar percent={a.percent} color={areaColor(a.key, areas)} label={areaLabel(a.key, areas)} />
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Par étape">
        <ul className="grid max-h-56 gap-2.5 overflow-y-auto pr-1">
          {progress.groups.map((g) => (
            <li key={g.key}>
              <p className="mb-1 flex gap-2 text-xs">
                <span className="truncate">{g.key}</span>
                <span className="text-faint ml-auto shrink-0 font-mono">{g.done}/{g.total} · {formatPercent(g.percent)}</span>
              </p>
              <ProgressBar percent={g.percent} height={4} label={g.key} />
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

interface TaskRowProps {
  task: Task;
  areas: Area[];
  projectId: string;
  isBusy: boolean;
  onStatus: (status: TaskStatus) => void;
  onArea: (area: string) => void;
  onRemove: () => void;
}

function TaskRow({ task, areas, projectId, isBusy, onStatus, onArea, onRemove }: TaskRowProps) {
  const S = STATUS[task.status];
  return (
    <li className="group hover:bg-panel-2/60 flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
      <button type="button" disabled={isBusy} onClick={() => onStatus(STATUS[task.status].next)}
        title={`Statut : ${S.label} (cliquer pour passer à « ${STATUS[S.next].label} »)`}
        className="border-line hover:border-line-strong inline-flex h-7 w-28 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs disabled:opacity-50">
        <S.Icon aria-hidden size={14} style={{ color: S.color }} />
        {S.label}
      </button>
      <span className="text-faint w-14 shrink-0 font-mono text-xs">{task.id}</span>
      <span className={`min-w-0 flex-1 text-sm ${task.status === "done" ? "text-muted line-through decoration-faint" : ""}`}>
        {task.title}
        {task.note && <span className="text-faint block text-xs no-underline">{task.note}</span>}
      </span>
      {task.refs.map((r) => <Badge key={r}>{r}</Badge>)}
      {task.commitCount > 0 && (
        <Link href={`/p/${projectId}/commits?q=${encodeURIComponent(task.refs[0] ?? task.id)}`}
          title={task.lastCommit ? `Dernier commit lié ${formatRelative(task.lastCommit)}` : undefined}
          className="text-series-1 font-mono text-xs hover:underline">
          {task.commitCount} commit(s)
        </Link>
      )}
      <label className="sr-only" htmlFor={`area-${task.id}`}>Partie de {task.id}</label>
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: areaColor(task.area, areas) }} />
      <select id={`area-${task.id}`} value={task.area} onChange={(e) => onArea(e.target.value)}
        className="border-line bg-panel text-muted h-7 rounded-md border px-1.5 text-xs">
        {[...areas.map((a) => a.id), "other"].map((id) => <option key={id} value={id}>{areaLabel(id, areas)}</option>)}
      </select>
      <button type="button" onClick={onRemove} aria-label={`Supprimer ${task.id}`}
        className="text-faint hover:text-critical cursor-pointer opacity-0 group-hover:opacity-100 focus:opacity-100">
        <Trash2 aria-hidden size={14} />
      </button>
    </li>
  );
}

function AddTask({ projectId, areas, groups, onDone }: { projectId: string; areas: Area[]; groups: string[]; onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [group, setGroup] = useState("");
  const [area, setArea] = useState("auto");
  const add = useMutation({
    mutationFn: () => api.addTask(projectId, { title, group, area: area === "auto" ? undefined : area }),
    onSuccess: onDone,
  });
  return (
    <Panel title="Nouvelle tâche" subtitle="Une référence dans le titre (US-12, T-040…) relie la tâche aux commits qui la citent.">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <label className="grid min-w-72 flex-1 gap-1 text-xs text-muted">Titre
          <input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </label>
        <label className="grid gap-1 text-xs text-muted">Étape
          <input list="task-groups" value={group} onChange={(e) => setGroup(e.target.value)} className={inputClass} />
          <datalist id="task-groups">{groups.map((g) => <option key={g} value={g} />)}</datalist>
        </label>
        <label className="grid gap-1 text-xs text-muted">Partie
          <select value={area} onChange={(e) => setArea(e.target.value)} className={inputClass}>
            <option value="auto">Deviner d’après le titre</option>
            {[...areas.map((a) => a.id), "other"].map((id) => <option key={id} value={id}>{areaLabel(id, areas)}</option>)}
          </select>
        </label>
        <button type="submit" disabled={add.isPending} className="bg-accent h-9 cursor-pointer rounded-lg px-4 text-sm font-semibold text-black disabled:opacity-50">Ajouter</button>
        {add.isError && <p role="alert" className="text-critical w-full text-sm">{add.error.message}</p>}
      </form>
    </Panel>
  );
}

const MARKDOWN_EXAMPLE = `# Étape 1
- [x] US-01 Créer la table des comptes
- [~] T-009 Écran de connexion
- [ ] Déconnexion #front`;

function ImportTasks({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [format, setFormat] = useState<"markdown" | "json">("markdown");
  const [content, setContent] = useState("");
  const [replace, setReplace] = useState(false);
  const run = useMutation({ mutationFn: () => api.importChecklist(projectId, format, content, replace), onSuccess: onDone });
  return (
    <Panel title="Importer une checklist" subtitle="Markdown : - [ ] à faire, - [~] en cours, - [x] fait ; # titres = étapes ; #front / #back forcent la partie.">
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); run.mutate(); }}>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="Format" value={format} onChange={setFormat}
            options={[{ value: "markdown", label: "Markdown" }, { value: "json", label: "JSON" }]} />
          <label className="text-muted flex items-center gap-2 text-sm">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            Remplacer toute la checklist
          </label>
          <label className="border-line-strong hover:bg-panel-2 ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm">
            Choisir un fichier
            <input type="file" accept=".md,.markdown,.txt,.json" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setContent(await file.text());
              setFormat(file.name.endsWith(".json") ? "json" : "markdown");
            }} />
          </label>
        </div>
        <label className="sr-only" htmlFor="import-content">Contenu</label>
        <textarea id="import-content" required value={content} onChange={(e) => setContent(e.target.value)} rows={8}
          placeholder={format === "markdown" ? MARKDOWN_EXAMPLE : '[{ "id": "T-001", "title": "…", "group": "…", "status": "done", "area": "backend" }]'}
          className="border-line bg-panel-2 placeholder:text-faint rounded-lg border p-3 font-mono text-xs outline-none" />
        <div className="flex items-center gap-3">
          <button type="submit" disabled={run.isPending} className="bg-accent h-9 cursor-pointer rounded-lg px-4 text-sm font-semibold text-black disabled:opacity-50">Importer</button>
          {run.isError && <p role="alert" className="text-critical text-sm">{run.error.message}</p>}
        </div>
      </form>
    </Panel>
  );
}
