import { GraphView } from "@/components/views/graph-view";

export default async function Page({ params }: PageProps<"/p/[id]/graphe">) {
  const { id } = await params;
  return <GraphView projectId={id} />;
}
