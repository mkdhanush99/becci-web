// Business details for invoices: name, GSTIN, address, logo and colour, numbering, payment details, default terms.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { getProfile } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { InvoicesFrame, NoAccess } from "../parts";
import { ProfileForm } from "./ProfileForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Business details · Invoices" };

export default async function InvoiceSettings() {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const p = await getProfile(m);
  const { saved, logoOk, ...values } = p;
  return (
    <InvoicesFrame title="Business details" lead="Printed on every invoice. Issued invoices keep the details they were issued with." active="settings">
      <ProfileForm initial={{ ...Object.fromEntries(Object.entries(values).map(([k, v]) => [k, String(v)])) }} saved={saved} logoUrl={logoOk ? `/api/media/${p.logoDoc}` : null} />
    </InvoicesFrame>
  );
}
