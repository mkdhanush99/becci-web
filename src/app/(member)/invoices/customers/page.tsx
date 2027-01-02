// Saved customers for invoices.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { listCustomers } from "@/lib/invoices";
import { invoicingOpen } from "@/lib/invoicing-access";
import { InvoicesFrame, NoAccess } from "../parts";
import { CustomersClient } from "./CustomersClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customers · Invoices" };

export default async function CustomersPage() {
  const m = await requireMember();
  if (!(await invoicingOpen(m))) return <NoAccess />;
  const rows = await listCustomers(m);
  return (
    <InvoicesFrame title="Customers" lead="Saved billing details. Pick a customer when you create an invoice." active="customers">
      <CustomersClient rows={rows.map((c) => ({ id: c.id, name: c.name, gstin: c.gstin, address: c.address, city: c.city, stateCode: c.stateCode, pincode: c.pincode, email: c.email, phone: c.phone, invoices: c._count.invoices }))} />
    </InvoicesFrame>
  );
}
