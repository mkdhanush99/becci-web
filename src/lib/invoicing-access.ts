import "server-only";
// Who may use Invoices and Quotations. One rule for the website, the mobile pages, actions, downloads and search:
// an active or approved member, whose membership level includes the section, while the section is switched on.
import { canInvoice } from "./invoices";
import { sectionOpen } from "./levels-server";

export type InvoicingSection = "/invoices" | "/quotes";
type M = Parameters<typeof sectionOpen>[0];

export const invoicingOpen = async (m: M, section: InvoicingSection = "/invoices") => canInvoice(m) && (await sectionOpen(m, section));
