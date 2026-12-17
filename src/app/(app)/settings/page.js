import { SettingsView } from "./settings-view";

export default async function SettingsPage({ searchParams }) {
  const params = await searchParams;
  const initialTab = ["workspace", "profile", "preferences"].includes(params?.tab)
    ? params.tab
    : "workspace";

  return <SettingsView initialTab={initialTab} />;
}
