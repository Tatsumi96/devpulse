import { JournalView } from "@/components/views/journal-view";

export default async function Page({ params }: PageProps<"/p/[id]/journal">) {
  const { id } = await params;
  return <JournalView projectId={id} />;
}
