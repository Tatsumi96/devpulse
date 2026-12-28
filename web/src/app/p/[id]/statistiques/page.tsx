import { StatsView } from "@/components/views/stats-view";

export default async function Page({ params }: PageProps<"/p/[id]/statistiques">) {
  const { id } = await params;
  return <StatsView projectId={id} />;
}
