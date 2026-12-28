import { SettingsView } from "@/components/views/settings-view";

export default async function Page({ params }: PageProps<"/p/[id]/reglages">) {
  const { id } = await params;
  return <SettingsView projectId={id} />;
}
