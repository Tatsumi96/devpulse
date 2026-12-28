import { CommitsView } from "@/components/views/commits-view";

export default async function Page({ params, searchParams }: PageProps<"/p/[id]/commits">) {
  const { id } = await params;
  const { q, c } = await searchParams;
  return (
    <CommitsView
      projectId={id}
      initialQuery={typeof q === "string" ? q : ""}
      initialHash={typeof c === "string" ? c : null}
    />
  );
}
