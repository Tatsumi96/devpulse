"use client";

import { ChevronsUpDown } from "lucide-react";
import { useRouter } from "next/navigation";

import type { Project } from "@/lib/types";

/** Changement de projet suivi ; garde la section courante. */
export function ProjectSwitcher({ current, projects }: { current: string; projects: Project[] }) {
  const router = useRouter();
  return (
    <div className="relative">
      <label htmlFor="project-switcher" className="sr-only">Projet</label>
      <select
        id="project-switcher"
        value={current}
        onChange={(event) => {
          const value = event.target.value;
          if (value === "__add") {
            router.push("/");
            return;
          }
          const section = window.location.pathname.split("/").slice(3).join("/");
          router.push(`/p/${value}${section ? `/${section}` : ""}`);
        }}
        className="border-line bg-panel hover:border-line-strong h-9 w-full cursor-pointer appearance-none rounded-lg border pr-8 pl-3 text-sm font-medium"
      >
        {projects.map((p) => (
          <option key={p.id} value={p.id}>{p.name}</option>
        ))}
        <option value="__add">+ Ajouter un projet…</option>
      </select>
      <ChevronsUpDown aria-hidden size={14} className="text-faint pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2" />
    </div>
  );
}
