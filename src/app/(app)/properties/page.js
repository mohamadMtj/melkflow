import { PropertiesView } from "./properties-view";

export const metadata = {
  title: "فایل‌های ملکی",
};

export default async function PropertiesPage({ searchParams }) {
  const params = await searchParams;
  const initialQuery = typeof params?.q === "string" ? params.q : "";
  return <PropertiesView initialQuery={initialQuery} />;
}
