import { ProgressView } from "@/components/views/progress-view";

export default async function Page({ params }: PageProps<"/p/[id]/progression">) {
  const { id } = await params;
  return <ProgressView projectId={id} />;
}
