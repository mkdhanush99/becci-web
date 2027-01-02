"use server";
// Invoice actions. Every one re-checks the signed-in member and works only on that member's records.
import { revalidatePath } from "next/cache";
import { audit, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendNow } from "@/lib/email/send";
import { cancelDocument, convertQuote, setQuoteStatus, decidePayment, ensurePayToken, payUrl, recordPayment, deleteCustomer, issueCreditNote, type CreditInput, deleteDraft, emailAllowance, getInvoice, issue, pdfName, saveCustomer, saveInvoice, saveProfile, setPaid, type Errors, type InvoiceInput } from "@/lib/invoices";
import { invoicingOpen, type InvoicingSection } from "@/lib/invoicing-access";
import { renderInvoice } from "@/lib/pdf/invoice-pdf";
import { rupees } from "@/lib/gst";

/** The member, if this section is open to them (`any`: customers and business details serve invoices and quotations). */
async function me(section: InvoicingSection | "any" = "/invoices") {
  const m = await requireMember();
  const ok = section === "any" ? (await invoicingOpen(m)) || (await invoicingOpen(m, "/quotes")) : await invoicingOpen(m, section);
  if (!ok) throw new Error("Invoicing is not part of this membership level.");
  return m;
}
/** For actions shared by invoices and quotations: the section is that of the document itself. */
async function meFor(id: string) {
  const m = await me("any");
  const d = await db.invoice.findFirst({ where: { id, memberId: m.id }, select: { kind: true } });
  return me(d?.kind === "quote" ? "/quotes" : "/invoices");
}
const nice = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export type FormState = { ok?: boolean; errors?: Errors; at?: number; values?: Record<string, string> };

export async function saveProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const m = await me("any");
  const values = Object.fromEntries([...fd.entries()].filter(([k, v]) => typeof v === "string" && !k.startsWith("$")).map(([k, v]) => [k, String(v)]));
  const r = await saveProfile(m, values);
  if (!r.ok) return { errors: r.errors, at: Date.now(), values };
  revalidatePath("/invoices");
  return { ok: true, at: Date.now() };
}

export async function saveCustomerAction(raw: Record<string, unknown>) {
  const m = await me("any");
  const r = await saveCustomer(m, raw);
  if (r.ok) revalidatePath("/invoices/customers");
  return r;
}

export async function deleteCustomerAction(id: string) {
  const m = await me("any");
  const ok = await deleteCustomer(m, String(id));
  revalidatePath("/invoices/customers");
  return { ok };
}

export async function saveInvoiceAction(input: InvoiceInput, id: string | null, doIssue: boolean, kind: "invoice" | "quote" = "invoice") {
  const m = await me(kind === "quote" ? "/quotes" : "/invoices");
  const r = await saveInvoice(m, input, { id: id ?? undefined, issue: doIssue, kind: kind === "quote" ? "quote" : "invoice" });
  if (r.ok) { revalidatePath("/invoices"); revalidatePath("/quotes"); }
  return r;
}

export async function issueAction(id: string) {
  const m = await meFor(String(id));
  const r = await issue(m, String(id));
  revalidatePath(`/invoices/${id}`);
  return r;
}

export async function deleteDraftAction(id: string) {
  const m = await meFor(String(id));
  const ok = await deleteDraft(m, String(id));
  revalidatePath("/invoices"); revalidatePath("/quotes");
  return { ok };
}

export async function setPaidAction(id: string, paid: boolean, date: string, note: string, method = "other") {
  const m = await me();
  const r = await setPaid(m, String(id), !!paid, String(date || ""), String(note || ""), String(method || "other"));
  revalidatePath(`/invoices/${id}`); revalidatePath("/invoices");
  return r;
}

export async function emailInvoiceAction(id: string, to: string, message: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const m = await meFor(String(id));
  const email = String(to || "").trim().toLowerCase().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: "Enter a valid email address." };
  const inv = await db.invoice.findFirst({ where: { id: String(id), memberId: m.id } });
  const qt = inv?.kind === "quote";
  if (!inv) return { ok: false, error: "Invoice not found." };
  if (inv.status !== "issued") return { ok: false, error: qt ? "Send the quotation before emailing it." : "Issue the invoice before emailing it." };
  if (inv.cancelledAt) return { ok: false, error: "Cancelled documents cannot be emailed." };
  const limit = await emailAllowance(m, inv);
  if (limit) return { ok: false, error: limit };
  // An open invoice gets a "Pay" button that opens its private payment page (money goes to the member directly).
  const payToken = inv.kind === "invoice" && !inv.paidAt ? await ensurePayToken(m, inv.id) : null;
  const v = (await getInvoice(m, inv.id))!;
  const payLink = payToken && v.balance > 0 ? payUrl(payToken) : null;
  const pdf = Buffer.from(await renderInvoice(v, m.id));
  const n = inv.emailCount + 1;
  const r = await sendNow("invoiceToCustomer", { email, name: v.buyer.name }, {
    name: v.buyer.name, business: v.seller.name, number: v.number!, date: nice(v.invoiceDate), due: nice(v.dueDate), amount: rupees(v.totals.total),
    ...(v.kind === "credit" ? { doc: "credit" as const, against: v.original ? `${v.original.number} dated ${nice(v.original.date)}` : "" } : qt ? { doc: "quote" as const } : {}),
    ...(payLink ? { payUrl: payLink, balance: rupees(v.balance) } : {}), message: String(message || "").trim().slice(0, 1000) || undefined,
  }, { idem: `inv:${m.id}:${inv.id}:${n}`, entity: `inv:${m.id}:${inv.id}`, attachments: [{ filename: pdfName(v), content: pdf }], fromName: v.seller.name, replyTo: v.seller.email || undefined });
  if (r.status !== "sent") {
    return { ok: false, error: r.status === "suppressed" ? "This address has bounced or complained before, so BECCI cannot email it. Download the PDF and send it yourself." : r.status === "skipped" ? "Email is not set up on this server yet. Download the PDF and send it yourself." : "The email could not be sent. Try again in a few minutes." };
  }
  await db.invoice.update({ where: { id: inv.id }, data: { emailedAt: new Date(), emailCount: n } });
  if (v.buyer.email !== email && inv.customerId) await db.invoiceCustomer.updateMany({ where: { id: inv.customerId, memberId: m.id, email: "" }, data: { email } });
  await audit(m.id, qt ? "quote.email" : "invoice.email", `invoice:${inv.id}`, inv.number ?? "");
  revalidatePath(qt ? `/quotes/${inv.id}` : `/invoices/${inv.id}`);
  return { ok: true };
}

export async function issueCreditNoteAction(invoiceId: string, input: CreditInput) {
  const m = await me();
  const r = await issueCreditNote(m, String(invoiceId), input);
  if (r.ok) { revalidatePath(`/invoices/${invoiceId}`); revalidatePath("/invoices"); }
  return r;
}

export async function cancelAction(id: string, reason: string) {
  const m = await me();
  const r = await cancelDocument(m, String(id), String(reason || ""));
  revalidatePath(`/invoices/${id}`); revalidatePath("/invoices");
  return r;
}

export async function recordPaymentAction(id: string, raw: { amount: string; date: string; method: string; reference: string }) {
  const m = await me();
  const r = await recordPayment(m, String(id), { amount: String(raw?.amount ?? ""), date: String(raw?.date ?? ""), method: String(raw?.method ?? ""), reference: String(raw?.reference ?? "") });
  revalidatePath(`/invoices/${id}`); revalidatePath("/invoices");
  return r;
}

export async function decidePaymentAction(invoiceId: string, paymentId: string, decision: string) {
  const m = await me();
  if (!["confirm", "reject", "remove"].includes(decision)) return { ok: false as const, error: "Unknown action." };
  const r = await decidePayment(m, String(paymentId), decision as "confirm" | "reject" | "remove");
  revalidatePath(`/invoices/${invoiceId}`); revalidatePath("/invoices");
  return r;
}

export async function payLinkAction(id: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const m = await me();
  const t = await ensurePayToken(m, String(id));
  if (!t) return { ok: false, error: "Payment links are available for issued invoices only." };
  revalidatePath(`/invoices/${id}`);
  return { ok: true, url: payUrl(t) };
}

// Quotations: mark the customer's answer, or turn an accepted quotation into a draft invoice.
export async function setQuoteStatusAction(id: string, status: string) {
  const m = await me("/quotes");
  if (!["accepted", "declined", ""].includes(status)) return { ok: false as const, error: "Unknown status." };
  const r = await setQuoteStatus(m, String(id), status as "accepted" | "declined" | "");
  revalidatePath(`/quotes/${id}`); revalidatePath("/quotes");
  return r;
}

export async function convertQuoteAction(id: string) {
  const m = await me();
  const r = await convertQuote(m, String(id));
  if (r.ok) { revalidatePath(`/quotes/${id}`); revalidatePath("/quotes"); revalidatePath("/invoices"); }
  return r;
}
