import { EditPropertyView } from "./edit-property-view";

export const metadata = {
  title: "ویرایش ملک",
};

export default async function EditPropertyPage({ params }) {
  const { id } = await params;
  return <EditPropertyView propertyId={id} />;
}
