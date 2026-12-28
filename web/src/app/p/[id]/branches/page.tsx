import { BranchesView } from "@/components/views/branches-view";

export default async function Page({ params }: PageProps<"/p/[id]/branches">) {
  const { id } = await params;
  return <BranchesView projectId={id} />;
}
