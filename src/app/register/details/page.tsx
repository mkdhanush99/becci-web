import type { Metadata } from "next";
import RegistrationWizard from "./RegistrationWizard";
export const metadata: Metadata = { title: "Membership form" };

export default function Page() {
  return <RegistrationWizard />;
}
