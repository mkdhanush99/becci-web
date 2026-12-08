import type { Metadata } from "next";
import RegistrationWizard from "./RegistrationWizard";
export const metadata: Metadata = { title: "Register" };

export default function Page() {
  return <RegistrationWizard />;
}
