// Figma G1 · Create business (34:847 desktop, 11:1002 mobile).
import { requireMember } from "@/lib/auth";
import { NewBusinessForm } from "./NewBusinessForm";

export const metadata = { title: "Add your business · BECCI Digital Passport" };

export default async function NewBusiness() {
  await requireMember();
  return <NewBusinessForm />;
}
