import { PropertyWizard } from "@/components/properties/property-wizard";

export const metadata = {
  title: "ثبت ملک جدید",
};

export default function NewPropertyPage() {
  return <PropertyWizard mode="create" />;
}
