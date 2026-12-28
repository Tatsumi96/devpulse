"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/api";
import { areaColor } from "@/lib/colors";
import type { Area, Project } from "@/lib/types";

import { PageTitle } from "../ui/page-title";
import { Panel } from "../ui/panel";
import { ErrorState, Loading } from "../ui/states";

const inputClass = "border-line bg-panel-2 h-9 rounded-lg border px-3 text-sm outline-none";

export function SettingsView({ projectId }: { projectId: string }) {
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const project = projects.data?.find((p) => p.id === projectId);
  if (projects.isPending) return <Loading />;
  if (projects.isError) return <ErrorState error={projects.error} onRetry={() => void projects.refetch()} />;
  if (!project) return <ErrorState error={new Error("Projet inconnu.")} />;
  return <SettingsForm key={project.id} project={project} />;
}

function SettingsForm({ project }: { project: Project }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState(project.name);
  const [areas, setAreas] = useState<Area[]>(project.areas);
  const save = useMutation({
    mutationFn: () =>
      api.updateProject(project.id, {
        name,
        areas: areas.map((a) => ({ ...a, prefixes: a.prefixes.map((p) => (p && !p.endsWith("/") && !p.includes(".") ? `${p}/` : p)) })),
      }),
    onSuccess: () => queryClient.invalidateQueries(),
  });
  const remove = useMutation({
    mutationFn: () => api.removeProject(project.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      router.push("/");
    },
  });
  const change = (index: number, patch: Partial<Area>) => setAreas(areas.map((a, i) => (i === index ? { ...a, ...patch } : a)));

  return (
    <div className="grid max-w-3xl gap-4">
      <PageTitle title="Réglages" description={project.path} />
      <Panel title="Projet">
        <label className="text-muted grid gap-1 text-xs">Nom affiché
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
      </Panel>
      <Panel title="Parties du projet" subtitle="Un fichier appartient à la première partie dont un préfixe correspond à son chemin ; sinon à « Autre ».">
        <ul className="grid gap-3">
          {areas.map((area, i) => (
            <li key={i} className="grid grid-cols-[auto_8rem_10rem_1fr_auto] items-center gap-2">
              <span aria-hidden className="size-2.5 rounded-full" style={{ background: areaColor(area.id, areas) }} />
              <input aria-label="Identifiant" value={area.id} onChange={(e) => change(i, { id: e.target.value.trim() })} className={`${inputClass} font-mono`} />
              <input aria-label="Libellé" value={area.label} onChange={(e) => change(i, { label: e.target.value })} className={inputClass} />
              <input aria-label="Préfixes séparés par des virgules" value={area.prefixes.join(", ")}
                onChange={(e) => change(i, { prefixes: e.target.value.split(",").map((p) => p.trim()) })} className={`${inputClass} font-mono`} />
              <button type="button" aria-label={`Retirer ${area.label}`} onClick={() => setAreas(areas.filter((_, j) => j !== i))} className="text-faint hover:text-critical cursor-pointer">
                <Trash2 aria-hidden size={15} />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => setAreas([...areas, { id: `partie-${areas.length + 1}`, label: "Nouvelle partie", prefixes: [] }])}
          className="text-accent mt-3 inline-flex cursor-pointer items-center gap-1.5 text-sm">
          <Plus aria-hidden size={14} /> Ajouter une partie
        </button>
      </Panel>
      <div className="flex items-center gap-3">
        <button type="button" disabled={save.isPending} onClick={() => save.mutate()} className="bg-accent h-9 cursor-pointer rounded-lg px-4 text-sm font-semibold text-black disabled:opacity-50">
          Enregistrer
        </button>
        {save.isSuccess && <p role="status" className="text-good text-sm">Enregistré.</p>}
        {save.isError && <p role="alert" className="text-critical text-sm">{save.error.message}</p>}
      </div>
      <Panel title="Arrêter le suivi">
        <p className="text-muted mb-3 text-sm">Retire le projet de DevPulse et efface sa checklist et son journal. Le dépôt git n’est jamais modifié.</p>
        <button type="button" disabled={remove.isPending}
          onClick={() => { if (window.confirm(`Arrêter le suivi de « ${project.name} » et effacer sa checklist ?`)) remove.mutate(); }}
          className="border-critical/50 text-critical hover:bg-critical/10 h-9 cursor-pointer rounded-lg border px-4 text-sm">
          Arrêter le suivi
        </button>
        {remove.isError && <p role="alert" className="text-critical mt-2 text-sm">{remove.error.message}</p>}
      </Panel>
    </div>
  );
}
