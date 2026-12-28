import { OverviewView } from "@/components/views/overview-view";

export default async function Page({ params }: PageProps<"/p/[id]">) {
  const { id } = await params;
  return <OverviewView projectId={id} />;
}
