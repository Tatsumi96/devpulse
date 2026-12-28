import { ProjectShell } from "@/components/shell/project-shell";

export default async function ProjectLayout({ children, params }: LayoutProps<"/p/[id]">) {
  const { id } = await params;
  return <ProjectShell projectId={id}>{children}</ProjectShell>;
}
