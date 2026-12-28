import { ContributorsView } from "@/components/views/contributors-view";

export default async function Page({ params }: PageProps<"/p/[id]/contributeurs">) {
  const { id } = await params;
  return <ContributorsView projectId={id} />;
}
