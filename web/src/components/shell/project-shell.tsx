"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  BarChart3,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  GitFork,
  LayoutDashboard,
  ListChecks,
  ScrollText,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { api } from "@/lib/api";
import { useLiveProject } from "@/lib/live";

import { ProjectSwitcher } from "./project-switcher";

const NAV = [
  { href: "", label: "Vue d’ensemble", Icon: LayoutDashboard },
  { href: "/progression", label: "Progression", Icon: ListChecks },
  { href: "/commits", label: "Commits", Icon: GitCommitHorizontal },
  { href: "/graphe", label: "Graphe git", Icon: GitFork },
  { href: "/activite", label: "Activité", Icon: Activity },
  { href: "/statistiques", label: "Statistiques", Icon: BarChart3 },
  { href: "/contributeurs", label: "Contributeurs", Icon: Users },
  { href: "/branches", label: "Branches", Icon: GitBranch },
  { href: "/journal", label: "Journal", Icon: ScrollText },
  { href: "/reglages", label: "Réglages", Icon: Settings },
] as const;

/** Cadre d'un projet : navigation, état du dépôt en direct et contenu. */
export function ProjectShell({ projectId, children }: { projectId: string; children: ReactNode }) {
  const pathname = usePathname();
  const live = useLiveProject(projectId);
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const project = projects.data?.find((p) => p.id === projectId);
  const base = `/p/${projectId}`;

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-line bg-bg/80 flex shrink-0 flex-col border-b backdrop-blur md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0">
        <Link href="/" className="flex items-center gap-2 px-4 pt-4 pb-3">
          <span className="bg-accent-soft text-accent grid size-7 place-items-center rounded-lg">
            <FolderGit2 aria-hidden size={16} />
          </span>
          <span className="font-mono text-sm font-semibold tracking-tight">
            dev<span className="text-accent">pulse</span>
          </span>
        </Link>
        <div className="px-3 pb-3">
          <ProjectSwitcher current={projectId} projects={projects.data ?? []} />
        </div>
        <nav aria-label="Sections du projet" className="overflow-x-auto px-3 pb-3 md:flex-1 md:overflow-y-auto">
          <ul className="flex gap-0.5 md:flex-col">
            {NAV.map(({ href, label, Icon }) => {
              const target = `${base}${href}`;
              const isCurrent = href === "" ? pathname === base : pathname.startsWith(target);
              return (
                <li key={href}>
                  <Link
                    href={target}
                    aria-current={isCurrent ? "page" : undefined}
                    className="text-muted hover:bg-panel hover:text-text aria-[current=page]:bg-panel aria-[current=page]:text-text flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap"
                  >
                    <Icon aria-hidden size={15} className="shrink-0" />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="border-line hidden border-t p-4 md:block">
          <LiveIndicator isConnected={live.isConnected} />
          {project && <p className="text-faint mt-2 truncate font-mono text-[11px]" title={project.path}>{project.path}</p>}
        </div>
      </aside>
      <main className="relative min-w-0 flex-1">
        <div aria-hidden className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-72 opacity-40" />
        <div className="relative mx-auto w-full max-w-[110rem] p-4 md:p-6">
          <div className="mb-4 md:hidden">
            <LiveIndicator isConnected={live.isConnected} />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

function LiveIndicator({ isConnected }: { isConnected: boolean }) {
  return (
    <p className="flex items-center gap-2 text-xs" role="status">
      <span className="relative flex size-2">
        {isConnected && <span className="bg-good animate-pulse-ring absolute inline-flex size-full rounded-full" />}
        <span className={`relative inline-flex size-2 rounded-full ${isConnected ? "bg-good" : "bg-critical"}`} />
      </span>
      <span className={isConnected ? "text-muted" : "text-critical"}>
        {isConnected ? "En direct" : "Serveur injoignable"}
      </span>
    </p>
  );
}
