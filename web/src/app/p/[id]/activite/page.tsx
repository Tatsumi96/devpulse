import { ActivityView } from "@/components/views/activity-view";

export default async function Page({ params }: PageProps<"/p/[id]/activite">) {
  const { id } = await params;
  return <ActivityView projectId={id} />;
}
