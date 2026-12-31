import "server-only";
// GST invoicing for members: business details, customers, draft → issued invoices with per-year numbering,
// paid/unpaid tracking and email to the customer. Every query is scoped to the signed-in member.
import { db } from "./db";
import { audit } from "./auth";
import { randomBytes, createHash } from "node:crypto";
import { notify } from "./people";
import {
  ACCENTS, CREDIT_REASONS, PREFIX_RE, calcInvoice, creditDeadline, proRata, financialYear, fromIstDate, gstinProblem, gstinState, hsnProblem, invoiceNumber, istDate, normGstin,
  parseMilli, parsePaise, stateName, GST_RATES, UNITS, type LineIn, type Totals,
} from "./gst";

type M = { id: string; name: string; email: string; mobile: string; status: string; role: string; data: string };
export const canInvoice = (m: { status: string; role: string }) => m.role === "member" && ["ACTIVE", "APPROVED"].includes(m.status);

const s = (v: unknown, max = 200) => String(v ?? "").replace(/[\u0000-\u0008\u000B-\u001F]/g, "").trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ---------------- business details ---------------- */
export type ProfileInput = {
  businessName: string; gstin: string; pan: string; address: string; city: string; stateCode: string; pincode: string; email: string; phone: string;
  logoDoc: string; accent: string; prefix: string; creditPrefix: string; quotePrefix: string; dueDays: number; bankName: string; bankAccount: string; bankIfsc: string; upiId: string; terms: string;
};
export type Profile = ProfileInput & { saved: boolean; logoOk: boolean };
/** Sellers with a valid GSTIN issue tax invoices; everyone else issues a simple bill with no GST (the default). */
export const sellerHasGst = (gstin: string) => !!gstin && !gstinProblem(gstin);

export async function getProfile(m: M): Promise<Profile> {
  const p = await db.invoiceProfile.findUnique({ where: { memberId: m.id } });
  if (p) return { ...p, saved: true, logoOk: !!p.logoDoc && !!(await db.document.findFirst({ where: { id: p.logoDoc, memberId: m.id, kind: "business_logo" }, select: { id: true } })) };
  // First visit: prefill from the membership application (never saved until the member presses Save).
  const d = JSON.parse(m.data || "{}");
  // Not GST-registered by default (BECCI review 2026-12-12); members who are registered add their GSTIN in settings.
  return {
    businessName: s(d.enterpriseName || ""), gstin: "", pan: "", address: "", city: s(d.city || ""),
    stateCode: "", pincode: "", email: s(m.email), phone: s(m.mobile), logoDoc: "", accent: "becci", prefix: "INV", creditPrefix: "CN", quotePrefix: "QT", dueDays: 15,
    bankName: "", bankAccount: "", bankIfsc: "", upiId: "", terms: "", saved: false, logoOk: false,
  };
}

export type Errors = Record<string, string>;
export async function saveProfile(m: M, raw: Record<string, unknown>): Promise<{ ok: true } | { ok: false; errors: Errors }> {
  const e: Errors = {};
  const v: ProfileInput = {
    businessName: s(raw.businessName, 120), gstin: normGstin(s(raw.gstin, 20)), pan: s(raw.pan, 10).toUpperCase(), address: s(raw.address, 300), city: s(raw.city, 60),
    stateCode: s(raw.stateCode, 2), pincode: s(raw.pincode, 6), email: s(raw.email, 120).toLowerCase(), phone: s(raw.phone, 15),
    logoDoc: s(raw.logoDoc, 40), accent: ACCENTS[s(raw.accent)] ? s(raw.accent) : "becci", prefix: s(raw.prefix, 5).toUpperCase(), creditPrefix: (s(raw.creditPrefix, 5) || "CN").toUpperCase(), quotePrefix: (s(raw.quotePrefix, 5) || "QT").toUpperCase(),
    dueDays: Math.trunc(Number(raw.dueDays)), bankName: s(raw.bankName, 80), bankAccount: s(raw.bankAccount, 20).replace(/\s/g, ""),
    bankIfsc: s(raw.bankIfsc, 11).toUpperCase(), upiId: s(raw.upiId, 60), terms: s(raw.terms, 1000),
  };
  if (!v.businessName) e.businessName = "Enter the business name as registered for GST.";
  if (v.gstin) { const p = gstinProblem(v.gstin); if (p) e.gstin = p; }
  if (v.gstin && !e.gstin && v.stateCode && gstinState(v.gstin) !== v.stateCode) e.stateCode = `Your GSTIN is registered in ${stateName(gstinState(v.gstin))}. Choose that state.`;
  if (v.gstin && !e.gstin && !v.stateCode) v.stateCode = gstinState(v.gstin);
  if (v.pan && !/^[A-Z]{5}\d{4}[A-Z]$/.test(v.pan)) e.pan = "A PAN has 10 characters, like ABCDE1234F.";
  if (v.gstin && !e.gstin && v.pan && v.gstin.slice(2, 12) !== v.pan) e.pan = "This PAN does not match the PAN inside your GSTIN.";
  if (!v.address) e.address = "Enter the business address.";
  if (!v.stateCode || !stateName(v.stateCode)) e.stateCode = e.stateCode || "Choose the state.";
  if (v.pincode && !/^[1-9]\d{5}$/.test(v.pincode)) e.pincode = "A PIN code has 6 digits.";
  if (v.email && !EMAIL_RE.test(v.email)) e.email = "Enter a valid email address.";
  if (v.phone && !/^[0-9+\- ]{6,15}$/.test(v.phone)) e.phone = "Enter a valid phone number.";
  if (!PREFIX_RE.test(v.prefix)) e.prefix = "Use 1 to 5 letters or numbers, like INV.";
  if (!PREFIX_RE.test(v.creditPrefix)) e.creditPrefix = "Use 1 to 5 letters or numbers, like CN.";
  else if (v.creditPrefix === v.prefix) e.creditPrefix = "Use a different prefix from invoices, so the two number series never clash.";
  if (!PREFIX_RE.test(v.quotePrefix)) e.quotePrefix = "Use 1 to 5 letters or numbers, like QT.";
  else if (v.quotePrefix === v.prefix || v.quotePrefix === v.creditPrefix) e.quotePrefix = "Use a different prefix from invoices and credit notes.";
  if (!Number.isFinite(v.dueDays) || v.dueDays < 0 || v.dueDays > 365) e.dueDays = "Enter 0 to 365 days.";
  if (v.bankAccount && !/^\d{6,18}$/.test(v.bankAccount)) e.bankAccount = "An account number has 6 to 18 digits.";
  if (v.bankIfsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(v.bankIfsc)) e.bankIfsc = "An IFSC has 11 characters, like SBIN0001234.";
  if (v.upiId && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v.upiId)) e.upiId = "A UPI ID looks like name@bank.";
  if (v.logoDoc && !(await db.document.findFirst({ where: { id: v.logoDoc, memberId: m.id, kind: "business_logo" }, select: { id: true } }))) v.logoDoc = "";
  if (Object.keys(e).length) return { ok: false, errors: e };
  const prev = await db.invoiceProfile.findUnique({ where: { memberId: m.id }, select: { logoDoc: true } });
  if (!raw.logoDoc && raw.removeLogo !== "1" && prev) v.logoDoc = prev.logoDoc; // upload field left empty keeps the current logo
  await db.invoiceProfile.upsert({ where: { memberId: m.id }, create: { memberId: m.id, ...v }, update: v });
  await audit(m.id, "invoice.profile", `member:${m.id}`);
  return { ok: true };
}

/** What still blocks issuing a tax invoice (empty = ready). */
export function profileGaps(p: ProfileInput & { saved?: boolean }) {
  const g: string[] = [];
  if (!p.saved) g.push("Save your business details");
  if (!p.businessName) g.push("Business name");
  if (p.gstin && gstinProblem(p.gstin)) g.push("A valid GSTIN (or leave it empty to issue bills without GST)");
  if (!p.address) g.push("Business address");
  if (!p.stateCode) g.push("State");
  return g;
}

/* ---------------- customers ---------------- */
export type CustomerInput = { id?: string; name: string; gstin: string; address: string; city: string; stateCode: string; pincode: string; email: string; phone: string };
function cleanCustomer(raw: Record<string, unknown>): { v: CustomerInput; e: Errors } {
  const e: Errors = {};
  const v: CustomerInput = {
    id: s(raw.id, 40) || undefined, name: s(raw.name, 120), gstin: normGstin(s(raw.gstin, 20)), address: s(raw.address, 300), city: s(raw.city, 60),
    stateCode: s(raw.stateCode, 2), pincode: s(raw.pincode, 6), email: s(raw.email, 120).toLowerCase(), phone: s(raw.phone, 15),
  };
  if (!v.name) e.name = "Enter the customer's name.";
  if (v.gstin) {
    const p = gstinProblem(v.gstin);
    if (p) e.gstin = p;
    else if (!v.stateCode) v.stateCode = gstinState(v.gstin);
    else if (gstinState(v.gstin) !== v.stateCode) e.stateCode = `This GSTIN is registered in ${stateName(gstinState(v.gstin))}.`;
  }
  if (v.stateCode && !stateName(v.stateCode)) e.stateCode = "Choose the state.";
  if (v.pincode && !/^[1-9]\d{5}$/.test(v.pincode)) e.pincode = "A PIN code has 6 digits.";
  if (v.email && !EMAIL_RE.test(v.email)) e.email = "Enter a valid email address.";
  if (v.phone && !/^[0-9+\- ]{6,15}$/.test(v.phone)) e.phone = "Enter a valid phone number.";
  return { v, e };
}

export const listCustomers = (m: { id: string }) =>
  db.invoiceCustomer.findMany({ where: { memberId: m.id }, orderBy: { name: "asc" }, take: 1000, include: { _count: { select: { invoices: true } } } });

export async function saveCustomer(m: M, raw: Record<string, unknown>): Promise<{ ok: true; id: string } | { ok: false; errors: Errors }> {
  const { v, e } = cleanCustomer(raw);
  if (Object.keys(e).length) return { ok: false, errors: e };
  const { id, ...data } = v;
  if (id) {
    const r = await db.invoiceCustomer.updateMany({ where: { id, memberId: m.id }, data });
    if (r.count) return { ok: true, id };
  }
  if ((await db.invoiceCustomer.count({ where: { memberId: m.id } })) >= 1000) return { ok: false, errors: { name: "You have 1,000 saved customers. Delete some before adding more." } };
  return { ok: true, id: (await db.invoiceCustomer.create({ data: { memberId: m.id, ...data } })).id };
}

/** Issued invoices keep their own copy of the customer, so deleting a customer never changes them. */
export async function deleteCustomer(m: M, id: string) {
  const r = await db.invoiceCustomer.deleteMany({ where: { id, memberId: m.id } });
  return r.count > 0;
}

/* ---------------- invoices ---------------- */
export type ItemInput = { description: string; hsn: string; kind: "goods" | "service"; qty: string; unit: string; rate: string; discountType: "pct" | "amt"; discount: string; gstRate: number };
export type InvoiceInput = {
  customer: CustomerInput; invoiceDate: string; dueDate: string; placeOfSupply: string; reverseCharge: boolean; notes: string; terms: string; items: ItemInput[];
};
type CleanItem = LineIn & { description: string; hsn: string; kind: "goods" | "service"; unit: string };

function cleanItems(items: ItemInput[], e: Errors, strict: boolean, gst = true): CleanItem[] {
  const out: CleanItem[] = [];
  (Array.isArray(items) ? items : []).slice(0, 100).forEach((it, i) => {
    const kind = it?.kind === "service" ? "service" : "goods";
    const qtyMilli = parseMilli(it?.qty ?? "");
    const rate = parsePaise(it?.rate ?? "");
    const discountType = it?.discountType === "amt" ? "amt" : "pct";
    const dRaw = String(it?.discount ?? "").trim() || "0";
    const discountVal = discountType === "pct" ? parsePaise(dRaw) : parsePaise(dRaw); // pct as hundredths of a percent shares the 2-decimal parser
    const gstRate = gst ? Number(it?.gstRate) : 0;
    const description = s(it?.description, 300), hsn = s(it?.hsn, 8), unit = UNITS.some(([u]) => u === it?.unit) ? String(it.unit) : "NOS";
    const k = (f: string) => `items.${i}.${f}`;
    if (qtyMilli === null) e[k("qty")] = "Enter a quantity (up to 3 decimals).";
    if (rate === null) e[k("rate")] = "Enter a price, like 1500 or 1500.50.";
    if (discountVal === null) e[k("discount")] = "Enter a number.";
    else if (discountType === "pct" && discountVal > 10000) e[k("discount")] = "A discount cannot be more than 100%.";
    if (!GST_RATES.includes(gstRate)) e[k("gstRate")] = "Choose a GST rate.";
    if (strict) {
      if (!description) e[k("description")] = "Describe the product or service.";
      if (gst) { const h = hsnProblem(hsn, kind); if (h) e[k("hsn")] = h; }
      if (qtyMilli === 0) e[k("qty")] = "Quantity must be more than 0.";
    }
    out.push({ description, hsn, kind, unit, qtyMilli: qtyMilli ?? 0, rate: rate ?? 0, discountType, discountVal: discountVal ?? 0, gstRate: GST_RATES.includes(gstRate) ? gstRate : 1800 });
  });
  return out;
}

const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(fromIstDate(d).getTime()) && istDate(fromIstDate(d)) === d;

/** Save a draft (create or update). With `issue`, also checks everything a tax invoice needs and issues it. */
export async function saveInvoice(m: M, raw: InvoiceInput, opts: { id?: string; issue?: boolean; kind?: "invoice" | "quote" }): Promise<{ ok: true; id: string; number?: string } | { ok: false; errors: Errors }> {
  const e: Errors = {};
  const strict = !!opts.issue;
  const existing = opts.id ? await db.invoice.findFirst({ where: { id: opts.id, memberId: m.id } }) : null;
  const quote = existing ? existing.kind === "quote" : opts.kind === "quote";
  const docName = quote ? "quotation" : "invoice";
  if (opts.id && !existing) return { ok: false, errors: { form: `${quote ? "Quotation" : "Invoice"} not found.` } };
  if (existing && existing.status !== "draft") return { ok: false, errors: { form: quote ? "Sent quotations cannot be changed. Make a new one instead." : "Issued invoices cannot be changed." } };
  if (!existing && (await db.invoice.count({ where: { memberId: m.id, createdAt: { gt: new Date(Date.now() - 864e5) } } })) >= 300) return { ok: false, errors: { form: "Daily limit of 300 new invoices reached." } };

  const today = istDate(new Date());
  const invoiceDate = s(raw?.invoiceDate, 10) || today, dueDate = s(raw?.dueDate, 10) || invoiceDate;
  if (!validDate(invoiceDate)) e.invoiceDate = "Enter a valid date.";
  else if (invoiceDate > today) e.invoiceDate = `The ${docName} date cannot be in the future.`;
  if (!validDate(dueDate)) e.dueDate = "Enter a valid date.";
  else if (!e.invoiceDate && dueDate < invoiceDate) e.dueDate = quote ? "The valid-until date cannot be before the quotation date." : "The due date cannot be before the invoice date.";

  // Customer (saved to the member's customer list).
  const { v: cust, e: ce } = cleanCustomer((raw?.customer ?? {}) as Record<string, unknown>);
  const hasCustomer = !!cust.name || !!cust.id;
  if (hasCustomer || strict) for (const [k, msg] of Object.entries(ce)) e[`customer.${k}`] = msg;
  const profile = await getProfile(m);
  const gst = sellerHasGst(profile.gstin);
  if (strict && gst && !cust.stateCode) e["customer.stateCode"] = "Choose the customer's state.";

  let placeOfSupply = s(raw?.placeOfSupply, 2) || cust.stateCode;
  if (placeOfSupply && !stateName(placeOfSupply)) e.placeOfSupply = "Choose the place of supply.";
  if (strict && gst && !placeOfSupply) e.placeOfSupply = "Choose the place of supply (the state where the goods or services are delivered).";
  if (!stateName(placeOfSupply)) placeOfSupply = "";

  const items = cleanItems(raw?.items ?? [], e, strict, gst);
  if (strict && !items.length) e.items = "Add at least one product or service.";
  if (items.length > 100) e.items = `A ${docName} can have up to 100 lines.`;

  if (strict) {
    const gaps = profileGaps(profile);
    if (gaps.length) e.profile = `Complete your business details first: ${gaps.join(", ")}.`;
  }
  const { lines, totals } = calcInvoice(items, profile.stateCode, placeOfSupply);
  if (strict && totals.total <= 0) e.items = `The ${docName} total must be more than ₹0.`;
  if (totals.total > 1e13) e.items = "The total is too large.";
  if (Object.keys(e).length) return { ok: false, errors: e };

  let customerId: string | null = null;
  if (hasCustomer) {
    const r = await saveCustomer(m, cust as unknown as Record<string, unknown>);
    if (!r.ok) return { ok: false, errors: Object.fromEntries(Object.entries(r.errors).map(([k, v]) => [`customer.${k}`, v])) };
    customerId = r.id;
  }

  const data = {
    customerId, invoiceDate: fromIstDate(invoiceDate), dueDate: fromIstDate(dueDate), placeOfSupply, reverseCharge: gst && !!raw?.reverseCharge,
    notes: s(raw?.notes, 1000), terms: s(raw?.terms, 1000),
    subtotal: totals.subtotal, discount: totals.discount, taxable: totals.taxable, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, roundOff: totals.roundOff, total: totals.total,
  };
  const itemRows = items.map((it, i) => ({
    position: i, description: it.description, hsn: it.hsn, kind: it.kind, qtyMilli: it.qtyMilli, unit: it.unit, rate: it.rate,
    discountType: it.discountType, discountVal: it.discountVal, gstRate: it.gstRate, ...lines[i],
  }));
  const id = await db.$transaction(async (tx) => {
    if (existing) {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
      await tx.invoice.update({ where: { id: existing.id }, data: { ...data, items: { create: itemRows } } });
      return existing.id;
    }
    return (await tx.invoice.create({ data: { memberId: m.id, kind: quote ? "quote" : "invoice", ...data, items: { create: itemRows } } })).id;
  });
  if (!strict) return { ok: true, id };
  const r = await issue(m, id);
  return r.ok ? { ok: true, id, number: r.number } : { ok: false, errors: { form: r.error } };
}

/** Draft → issued: next number for the financial year (atomic), and frozen copies of seller and buyer. */
export async function issue(m: M, id: string): Promise<{ ok: true; number: string } | { ok: false; error: string }> {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id }, include: { customer: true } });
  if (!inv) return { ok: false, error: "Invoice not found." };
  if (inv.status !== "draft") return { ok: true, number: inv.number! };
  const quote = inv.kind === "quote";
  const p = await getProfile(m);
  if (profileGaps(p).length) return { ok: false, error: "Complete your business details first." };
  if (!inv.customer) return { ok: false, error: "Choose a customer." };
  const fy = financialYear(inv.invoiceDate);
  const seller = { businessName: p.businessName, gstin: p.gstin, pan: p.pan || p.gstin.slice(2, 12), address: p.address, city: p.city, stateCode: p.stateCode, pincode: p.pincode, email: p.email, phone: p.phone,
    logoDoc: p.logoOk ? p.logoDoc : "", accent: p.accent, bankName: p.bankName, bankAccount: p.bankAccount, bankIfsc: p.bankIfsc, upiId: p.upiId };
  const c = inv.customer;
  const buyer = { name: c.name, gstin: c.gstin, address: c.address, city: c.city, stateCode: c.stateCode, pincode: c.pincode, email: c.email, phone: c.phone };
  const number = await db.$transaction(async (tx) => {
    // Quotations have their own series (QT/26-27/0001) and never use an invoice number.
    const key = quote ? `QT:${fy}` : fy;
    const ctr = await tx.invoiceCounter.upsert({ where: { memberId_fy: { memberId: m.id, fy: key } }, create: { memberId: m.id, fy: key, next: 2 }, update: { next: { increment: 1 } } });
    const seq = ctr.next - 1;
    const n = invoiceNumber(quote ? p.quotePrefix || "QT" : p.prefix, fy, seq);
    const done = await tx.invoice.updateMany({ where: { id, status: "draft" }, data: { status: "issued", number: n, fy, seq, seller: JSON.stringify(seller), buyer: JSON.stringify(buyer), issuedAt: new Date(), terms: inv.terms || p.terms, payToken: quote ? null : newToken() } });
    if (!done.count) throw new Error("already issued");
    return n;
  }).catch(() => null);
  if (!number) {
    const again = await db.invoice.findUnique({ where: { id } });
    return again?.number ? { ok: true, number: again.number } : { ok: false, error: `Could not ${quote ? "send the quotation" : "issue the invoice"}. Try again.` };
  }
  await audit(m.id, quote ? "quote.send" : "invoice.issue", `invoice:${id}`, number);
  return { ok: true, number };
}

export async function deleteDraft(m: M, id: string) {
  const r = await db.invoice.deleteMany({ where: { id, memberId: m.id, status: "draft" } });
  if (r.count) {
    await db.invoice.updateMany({ where: { memberId: m.id, kind: "quote", convertedId: id }, data: { convertedId: null } }); // its quotation can be converted again
    await audit(m.id, "invoice.delete_draft", `invoice:${id}`);
  }
  return r.count > 0;
}

/** Mark paid = record the remaining balance as received. Mark unpaid = remove the payments recorded on it. */
export async function setPaid(m: M, id: string, paid: boolean, date: string, note: string, method = "other") {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id, status: "issued", kind: "invoice" } });
  if (!inv) return { ok: false as const, error: "Only issued invoices can be marked paid." };
  if (inv.cancelledAt) return { ok: false as const, error: "This invoice is cancelled." };
  if (paid) {
    const d = date && validDate(date) ? date : istDate(new Date());
    if (d > istDate(new Date())) return { ok: false as const, error: "The payment date cannot be in the future." };
    if (d < istDate(inv.invoiceDate)) return { ok: false as const, error: "The payment date cannot be before the invoice date." };
    const due = await amountDue(inv);
    if (due > 0) await db.invoicePayment.create({ data: { invoiceId: id, amount: due, paidOn: fromIstDate(d), method: PAY_METHODS.some(([k]) => k === method) ? method : "other", reference: s(note, 40), source: "member", status: "confirmed", decidedAt: new Date() } });
    await db.invoice.update({ where: { id }, data: { paidAt: fromIstDate(d), paidNote: s(note, 200) } });
  } else {
    await db.invoicePayment.deleteMany({ where: { invoiceId: id, status: "confirmed" } });
    await db.invoice.update({ where: { id }, data: { paidAt: null, paidNote: "" } });
  }
  await audit(m.id, paid ? "invoice.paid" : "invoice.unpaid", `invoice:${id}`, inv.number ?? "");
  return { ok: true as const };
}

/* ---------------- listing ---------------- */
export type ListFilter = { q?: string; status?: string; page?: number };
/** Lists show 50 documents a page, newest first (no silent cap). */
export const PAGE_SIZE = 50;
export type PageInfo = { page: number; pages: number; total: number };
async function paged<T>(where: Record<string, unknown>, page: number | undefined, find: (skip: number) => Promise<T[]>): Promise<{ rows: T[]; pageInfo: PageInfo }> {
  const total = await db.invoice.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const p = Math.min(pages, Math.max(1, Math.floor(Number(page) || 1)));
  return { rows: await find((p - 1) * PAGE_SIZE), pageInfo: { page: p, pages, total } };
}
export const STATUS_TABS = [["all", "All"], ["draft", "Drafts"], ["unpaid", "Unpaid"], ["overdue", "Overdue"], ["paid", "Paid"], ["credit", "Credit notes"], ["cancelled", "Cancelled"]] as const;

export function displayStatus(i: { status: string; paidAt: Date | null; dueDate: Date; kind?: string; cancelledAt?: Date | null; quoteStatus?: string; convertedId?: string | null }, now = new Date()) {
  if (i.cancelledAt) return "cancelled";
  if (i.kind === "quote") {
    if (i.status === "draft") return "draft";
    if (i.convertedId) return "invoiced";
    if (i.quoteStatus === "accepted" || i.quoteStatus === "declined") return i.quoteStatus;
    return istDate(i.dueDate) < istDate(now) ? "expired" : "sent";
  }
  if (i.kind === "credit") return "credit";
  if (i.status === "draft") return "draft";
  if (i.paidAt) return "paid";
  return istDate(i.dueDate) < istDate(now) ? "overdue" : "unpaid";
}

/** Active (not cancelled) credit-note totals per original invoice. */
async function creditsByInvoice(memberId: string, ids?: string[]) {
  const rows = await db.invoice.groupBy({ by: ["originalId"], where: { memberId, kind: "credit", status: "issued", cancelledAt: null, ...(ids ? { originalId: { in: ids } } : {}) }, _sum: { total: true } });
  return new Map(rows.map((r) => [r.originalId!, r._sum.total ?? 0]));
}

export async function listInvoices(m: { id: string }, f: ListFilter) {
  const today = fromIstDate(istDate(new Date()));
  const q = s(f.q, 80);
  const where: Record<string, unknown> = { memberId: m.id, kind: { not: "quote" } }; // quotations have their own list
  const live = { kind: "invoice", status: "issued", cancelledAt: null };
  const st = f.status;
  if (st === "draft") where.status = "draft";
  if (st === "paid") Object.assign(where, live, { paidAt: { not: null } });
  if (st === "unpaid") Object.assign(where, live, { paidAt: null });
  if (st === "overdue") Object.assign(where, live, { paidAt: null, dueDate: { lt: today } });
  if (st === "credit") Object.assign(where, { kind: "credit" });
  if (st === "cancelled") Object.assign(where, { cancelledAt: { not: null } });
  if (q) where.OR = [{ number: { contains: q } }, { buyer: { contains: q } }, { customer: { name: { contains: q } } }, { items: { some: { description: { contains: q } } } }];
  const { rows, pageInfo } = await paged(where, f.page, (skip) => db.invoice.findMany({ where, orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip, take: PAGE_SIZE, include: { customer: { select: { name: true } } } }));
  const all = await db.invoice.findMany({ where: { memberId: m.id, ...live }, select: { id: true, total: true, paidAt: true, dueDate: true, invoiceDate: true } });
  const credits = await creditsByInvoice(m.id);
  const originals = new Map((await db.invoice.findMany({ where: { id: { in: rows.filter((r) => r.originalId).map((r) => r.originalId!) } }, select: { id: true, number: true } })).map((o) => [o.id, o.number]));
  const fy = financialYear(new Date());
  const got = await receivedByInvoice([...new Set([...all.map((i) => i.id), ...rows.map((r) => r.id)])]);
  const pendingIds = new Set((await db.invoicePayment.findMany({ where: { status: "pending", invoice: { memberId: m.id } }, select: { invoiceId: true } })).map((x) => x.invoiceId));
  const bal = (i: { id: string; total: number }) => Math.max(0, i.total - (credits.get(i.id) ?? 0) - (got.get(i.id) ?? 0));
  const unpaid = all.filter((i) => !i.paidAt && bal(i) > 0);
  return {
    rows: rows.map((r) => ({
      id: r.id, number: r.number, status: displayStatus(r) === "unpaid" && (got.get(r.id) ?? 0) > 0 ? "partial" : displayStatus(r), kind: r.kind, reported: pendingIds.has(r.id),
      received: got.get(r.id) ?? 0, against: r.originalId ? originals.get(r.originalId) ?? null : null,
      customer: r.status === "issued" ? (JSON.parse(r.buyer).name as string) : r.customer?.name ?? "",
      invoiceDate: istDate(r.invoiceDate), dueDate: istDate(r.dueDate), total: r.kind === "credit" ? -r.total : r.total,
      credited: r.kind === "invoice" ? credits.get(r.id) ?? 0 : 0,
    })),
    pageInfo,
    summary: {
      outstanding: unpaid.reduce((a, i) => a + bal(i), 0), unpaidCount: unpaid.length,
      overdue: unpaid.filter((i) => istDate(i.dueDate) < istDate(new Date())).length,
      paidThisYear: all.filter((i) => i.paidAt && financialYear(i.invoiceDate) === fy).reduce((a, i) => a + i.total, 0), fy,
    },
  };
}

/* ---------------- one invoice, ready to render (HTML and PDF) ---------------- */
export type Party = { name: string; gstin: string; address: string; city: string; stateCode: string; pincode: string; email: string; phone: string };
export type InvoiceView = {
  id: string; status: "draft" | "unpaid" | "overdue" | "paid" | "credit" | "cancelled" | "sent" | "accepted" | "declined" | "expired" | "invoiced"; number: string | null; invoiceDate: string; dueDate: string; placeOfSupply: string; reverseCharge: boolean;
  seller: Party & { pan: string; logoDoc: string; accent: string; bankName: string; bankAccount: string; bankIfsc: string; upiId: string };
  buyer: Party; items: { description: string; hsn: string; kind: string; qtyMilli: number; unit: string; rate: number; discountType: string; discountVal: number; gstRate: number; gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; amount: number; creditQtyMilli: number }[];
  totals: Totals; notes: string; terms: string; paidAt: string | null; paidNote: string; emailedAt: string | null; emailCount: number;
  kind: "invoice" | "credit" | "quote"; issued: boolean; fy: string; gst: boolean;
  /** Quotations: the invoice made from it. Invoices: the quotation it came from. */
  convertedTo: { id: string; number: string | null } | null; fromQuote: { id: string; number: string | null } | null;
  reason: string; original: { id: string; number: string; date: string } | null;
  cancelled: { at: string; reason: string } | null;
  credits: { id: string; number: string; date: string; total: number; cancelled: boolean }[]; credited: number; balance: number;
  received: number; payLink: string | null; upi: string | null;
};

export async function getInvoice(m: M, id: string): Promise<InvoiceView | null> {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id }, include: { items: { orderBy: { position: "asc" } }, customer: true } });
  if (!inv) return null;
  let seller: InvoiceView["seller"], buyer: Party;
  if (inv.status === "issued") {
    const sj = JSON.parse(inv.seller);
    seller = { ...sj, name: sj.businessName };
    buyer = JSON.parse(inv.buyer);
  } else {
    const p = await getProfile(m);
    seller = { name: p.businessName, gstin: p.gstin, pan: p.pan, address: p.address, city: p.city, stateCode: p.stateCode, pincode: p.pincode, email: p.email, phone: p.phone,
      logoDoc: p.logoOk ? p.logoDoc : "", accent: p.accent, bankName: p.bankName, bankAccount: p.bankAccount, bankIfsc: p.bankIfsc, upiId: p.upiId };
    const c = inv.customer;
    buyer = { name: c?.name ?? "", gstin: c?.gstin ?? "", address: c?.address ?? "", city: c?.city ?? "", stateCode: c?.stateCode ?? "", pincode: c?.pincode ?? "", email: c?.email ?? "", phone: c?.phone ?? "" };
  }
  // Totals are recomputed from the stored lines with the stored supplier state, so the document always adds up.
  // (Credit-note lines are stored as one unit at the credited taxable value.)
  const { totals } = calcInvoice(inv.items.map((i) => ({ qtyMilli: i.qtyMilli, rate: i.rate, discountType: i.discountType as "pct" | "amt", discountVal: i.discountVal, gstRate: i.gstRate })), seller.stateCode, inv.placeOfSupply);
  const orig = inv.originalId ? await db.invoice.findFirst({ where: { id: inv.originalId, memberId: m.id }, select: { id: true, number: true, invoiceDate: true } }) : null;
  const cns = inv.kind === "invoice" && inv.status === "issued"
    ? await db.invoice.findMany({ where: { memberId: m.id, originalId: inv.id, kind: "credit" }, orderBy: { createdAt: "asc" }, select: { id: true, number: true, invoiceDate: true, total: true, cancelledAt: true } }) : [];
  const credited = cns.filter((c) => !c.cancelledAt).reduce((a, c) => a + c.total, 0);
  const received = inv.kind === "invoice" ? (await receivedByInvoice([inv.id])).get(inv.id) ?? 0 : 0;
  const due = Math.max(0, totals.total - credited - received);
  const open = inv.kind === "invoice" && inv.status === "issued" && !inv.cancelledAt && !inv.paidAt && due > 0;
  const link = async (lid: string | null) => lid ? db.invoice.findFirst({ where: { id: lid, memberId: m.id }, select: { id: true, number: true } }) : null;
  const [convertedTo, fromQuote] = await Promise.all([link(inv.convertedId), link(inv.fromQuoteId)]);
  return {
    id: inv.id, status: displayStatus(inv) as InvoiceView["status"], number: inv.number, invoiceDate: istDate(inv.invoiceDate), dueDate: istDate(inv.dueDate),
    placeOfSupply: inv.placeOfSupply, reverseCharge: inv.reverseCharge, seller, buyer, gst: sellerHasGst(seller.gstin),
    items: inv.items.map((i) => ({ description: i.description, hsn: i.hsn, kind: i.kind, qtyMilli: i.qtyMilli, unit: i.unit, rate: i.rate, discountType: i.discountType, discountVal: i.discountVal, gstRate: i.gstRate,
      gross: i.gross, discount: i.discount, taxable: i.taxable, cgst: i.cgst, sgst: i.sgst, igst: i.igst, amount: i.amount, creditQtyMilli: i.creditQtyMilli })),
    totals, notes: inv.notes, terms: inv.terms, paidAt: inv.paidAt ? istDate(inv.paidAt) : null, paidNote: inv.paidNote,
    emailedAt: inv.emailedAt?.toISOString() ?? null, emailCount: inv.emailCount,
    kind: inv.kind === "credit" ? "credit" : inv.kind === "quote" ? "quote" : "invoice", issued: inv.status === "issued", fy: inv.fy, reason: inv.reason,
    convertedTo, fromQuote,
    original: orig ? { id: orig.id, number: orig.number ?? "", date: istDate(orig.invoiceDate) } : null,
    cancelled: inv.cancelledAt ? { at: istDate(inv.cancelledAt), reason: inv.cancelReason } : null,
    credits: cns.map((c) => ({ id: c.id, number: c.number ?? "", date: istDate(c.invoiceDate), total: c.total, cancelled: !!c.cancelledAt })),
    credited, received, balance: inv.paidAt ? 0 : due,
    payLink: open && inv.payToken ? payUrl(inv.payToken) : null,
    upi: open && seller.upiId ? upiUri(seller.upiId, seller.name, due, `Invoice ${inv.number}`) : null,
  };
}

/** Editor state for a draft (strings as typed). */
export async function draftForEdit(m: M, id: string) {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id, status: "draft" }, include: { items: { orderBy: { position: "asc" } }, customer: true } });
  if (!inv) return null;
  const pct = (n: number) => (n / 100).toString();
  return {
    customer: inv.customer ? { id: inv.customer.id, name: inv.customer.name, gstin: inv.customer.gstin, address: inv.customer.address, city: inv.customer.city, stateCode: inv.customer.stateCode, pincode: inv.customer.pincode, email: inv.customer.email, phone: inv.customer.phone }
      : { name: "", gstin: "", address: "", city: "", stateCode: "", pincode: "", email: "", phone: "" },
    invoiceDate: istDate(inv.invoiceDate), dueDate: istDate(inv.dueDate), placeOfSupply: inv.placeOfSupply, reverseCharge: inv.reverseCharge, notes: inv.notes, terms: inv.terms,
    items: inv.items.map((i) => ({ description: i.description, hsn: i.hsn, kind: i.kind as "goods" | "service", qty: (i.qtyMilli / 1000).toString(), unit: i.unit, rate: (i.rate / 100).toString(),
      discountType: i.discountType as "pct" | "amt", discount: i.discountVal ? (i.discountType === "pct" ? pct(i.discountVal) : (i.discountVal / 100).toString()) : "", gstRate: i.gstRate })),
  } satisfies InvoiceInput;
}

/* ---------------- quotations ---------------- */
export const QUOTE_TABS = [["all", "All"], ["draft", "Drafts"], ["sent", "Sent"], ["accepted", "Accepted"], ["declined", "Declined"], ["expired", "Expired"], ["invoiced", "Invoiced"]] as const;

export async function listQuotes(m: { id: string }, f: ListFilter) {
  const today = fromIstDate(istDate(new Date()));
  const q = s(f.q, 80);
  const where: Record<string, unknown> = { memberId: m.id, kind: "quote" };
  const sent = { status: "issued", convertedId: null };
  const st = f.status;
  if (st === "draft") where.status = "draft";
  if (st === "sent") Object.assign(where, sent, { quoteStatus: "", dueDate: { gte: today } });
  if (st === "expired") Object.assign(where, sent, { quoteStatus: "", dueDate: { lt: today } });
  if (st === "accepted" || st === "declined") Object.assign(where, sent, { quoteStatus: st });
  if (st === "invoiced") Object.assign(where, { convertedId: { not: null } });
  if (q) where.OR = [{ number: { contains: q } }, { buyer: { contains: q } }, { customer: { name: { contains: q } } }, { items: { some: { description: { contains: q } } } }];
  const { rows, pageInfo } = await paged(where, f.page, (skip) => db.invoice.findMany({ where, orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }, { id: "desc" }], skip, take: PAGE_SIZE, include: { customer: { select: { name: true } } } }));
  const open = await db.invoice.findMany({ where: { memberId: m.id, kind: "quote", ...sent, quoteStatus: "", dueDate: { gte: today } }, select: { total: true } });
  const fy = financialYear(new Date());
  const won = await db.invoice.findMany({ where: { memberId: m.id, kind: "quote", status: "issued", OR: [{ quoteStatus: "accepted" }, { convertedId: { not: null } }] }, select: { total: true, invoiceDate: true } });
  return {
    rows: rows.map((r) => ({
      id: r.id, number: r.number, status: displayStatus(r), customer: r.status === "issued" ? (JSON.parse(r.buyer).name as string) : r.customer?.name ?? "",
      invoiceDate: istDate(r.invoiceDate), dueDate: istDate(r.dueDate), total: r.total,
    })),
    pageInfo,
    summary: {
      open: open.reduce((a, i) => a + i.total, 0), openCount: open.length,
      wonThisYear: won.filter((i) => financialYear(i.invoiceDate) === fy).reduce((a, i) => a + i.total, 0), fy,
    },
  };
}

/** Sent quotation → accepted / declined, or back to open. */
export async function setQuoteStatus(m: M, id: string, to: "accepted" | "declined" | ""): Promise<{ ok: true } | { ok: false; error: string }> {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id, kind: "quote" } });
  if (!inv) return { ok: false, error: "Quotation not found." };
  if (inv.status !== "issued") return { ok: false, error: "Send the quotation first." };
  if (inv.convertedId) return { ok: false, error: "An invoice has already been made from this quotation." };
  await db.invoice.update({ where: { id }, data: { quoteStatus: to } });
  await audit(m.id, to ? `quote.${to}` : "quote.reopen", `invoice:${id}`, inv.number ?? "");
  return { ok: true };
}

/** Make a draft invoice from a quotation: same customer, items, notes and terms. The member checks it and issues it. */
export async function convertQuote(m: M, id: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const qt = await db.invoice.findFirst({ where: { id, memberId: m.id, kind: "quote" }, include: { items: { orderBy: { position: "asc" } } } });
  if (!qt) return { ok: false, error: "Quotation not found." };
  if (qt.status !== "issued") return { ok: false, error: "Send the quotation first." };
  if (qt.convertedId) {
    const ex = await db.invoice.findFirst({ where: { id: qt.convertedId, memberId: m.id }, select: { id: true } });
    if (ex) return { ok: true, id: ex.id };
  }
  if (qt.quoteStatus === "declined") return { ok: false, error: "This quotation was declined. Mark it accepted first." };
  const p = await getProfile(m);
  const today = istDate(new Date());
  const newId = await db.$transaction(async (tx) => {
    const inv = await tx.invoice.create({ data: {
      memberId: m.id, kind: "invoice", customerId: qt.customerId, fromQuoteId: qt.id,
      invoiceDate: fromIstDate(today), dueDate: new Date(fromIstDate(today).getTime() + p.dueDays * 864e5),
      placeOfSupply: qt.placeOfSupply, reverseCharge: qt.reverseCharge, notes: qt.notes, terms: qt.terms || p.terms,
      subtotal: qt.subtotal, discount: qt.discount, taxable: qt.taxable, cgst: qt.cgst, sgst: qt.sgst, igst: qt.igst, roundOff: qt.roundOff, total: qt.total,
      items: { create: qt.items.map((i) => ({ position: i.position, description: i.description, hsn: i.hsn, kind: i.kind, qtyMilli: i.qtyMilli, unit: i.unit, rate: i.rate,
        discountType: i.discountType, discountVal: i.discountVal, gstRate: i.gstRate, gross: i.gross, discount: i.discount, taxable: i.taxable, cgst: i.cgst, sgst: i.sgst, igst: i.igst, amount: i.amount })) },
    } });
    await tx.invoice.update({ where: { id: qt.id }, data: { convertedId: inv.id, quoteStatus: "accepted" } });
    return inv.id;
  });
  await audit(m.id, "quote.convert", `invoice:${qt.id}`, `${qt.number} → draft invoice ${newId}`);
  return { ok: true, id: newId };
}

/** PDF file name: INV-26-27-0001.pdf */
export const pdfName = (v: { number: string | null; id: string }) => `${(v.number ?? `draft-${v.id.slice(-6)}`).replace(/[^A-Za-z0-9-]+/g, "-")}.pdf`;

/** Email limits: 10 sends per invoice, 40 per member per day. */
export async function emailAllowance(m: { id: string }, inv: { emailCount: number }) {
  if (inv.emailCount >= 10) return "This invoice has already been emailed 10 times.";
  const today = await db.emailLog.count({ where: { template: "invoiceToCustomer", entity: { startsWith: `inv:${m.id}:` }, createdAt: { gt: new Date(Date.now() - 864e5) } } });
  return today >= 40 ? "You have emailed 40 invoices in the last 24 hours. Try again tomorrow." : null;
}

/* ---------------- credit notes and cancellation ---------------- */
type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** What is still available to credit on each line of an issued invoice (cancelled credit notes free their amounts). */
async function remaining(tx: Tx | typeof db, memberId: string, invoiceId: string) {
  const inv = await tx.invoice.findFirst({ where: { id: invoiceId, memberId }, include: { items: { orderBy: { position: "asc" } } } });
  if (!inv) return null;
  const used = await tx.invoiceItem.findMany({ where: { invoice: { memberId, originalId: invoiceId, kind: "credit", status: "issued", cancelledAt: null } }, select: { originLine: true, taxable: true, creditQtyMilli: true } });
  const lines = inv.items.map((it) => {
    const u = used.filter((x) => x.originLine === it.position);
    return { position: it.position, description: it.description, hsn: it.hsn, kind: it.kind, unit: it.unit, gstRate: it.gstRate, qtyMilli: it.qtyMilli, taxable: it.taxable,
      remainingTaxable: Math.max(0, it.taxable - u.reduce((a, x) => a + x.taxable, 0)), remainingQty: Math.max(0, it.qtyMilli - u.reduce((a, x) => a + x.creditQtyMilli, 0)) };
  });
  return { inv, lines };
}

export function creditBlocker(inv: { kind: string; status: string; cancelledAt: Date | null; fy: string }, today = istDate(new Date())) {
  if (inv.kind !== "invoice" || inv.status !== "issued") return "Credit notes can only be issued against an issued invoice.";
  if (inv.cancelledAt) return "This invoice is cancelled.";
  if (today > creditDeadline(inv.fy)) return `The last date for credit notes on financial year ${inv.fy} invoices was ${creditDeadline(inv.fy)} (30 November after the year ends).`;
  return null;
}

export async function creditForm(m: M, invoiceId: string) {
  const r = await remaining(db, m.id, invoiceId);
  if (!r) return null;
  return { id: r.inv.id, number: r.inv.number ?? "", invoiceDate: istDate(r.inv.invoiceDate), fy: r.inv.fy, deadline: r.inv.fy ? creditDeadline(r.inv.fy) : "", blocker: creditBlocker(r.inv),
    interState: (JSON.parse(r.inv.seller || "{}").stateCode ?? "") !== r.inv.placeOfSupply, buyer: (JSON.parse(r.inv.buyer || "{}").name as string) ?? "", lines: r.lines };
}

export type CreditInput = { date: string; reason: string; note: string; lines: { position: number; mode: "qty" | "value"; qty: string; value: string }[] };

export async function issueCreditNote(m: M, invoiceId: string, raw: CreditInput): Promise<{ ok: true; id: string; number: string } | { ok: false; errors: Errors }> {
  const e: Errors = {};
  const today = istDate(new Date());
  const date = s(raw?.date, 10) || today;
  const reason = s(raw?.reason, 20), note = s(raw?.note, 300);
  const p = await getProfile(m);
  if (!CREDIT_REASONS.some(([k]) => k === reason)) e.reason = "Choose a reason.";
  if (reason === "other" && note.length < 5) e.note = "Describe the reason (at least 5 characters).";
  try {
    const out = await db.$transaction(async (tx) => {
      const r = await remaining(tx, m.id, invoiceId);
      if (!r) { e.form = "Invoice not found."; throw 0; }
      const { inv, lines } = r;
      const blk = creditBlocker(inv, today);
      if (blk) { e.form = blk; throw 0; }
      if (!validDate(date)) e.date = "Enter a valid date.";
      else if (date > today) e.date = "The date cannot be in the future.";
      else if (date < istDate(inv.invoiceDate)) e.date = "The credit note cannot be dated before the invoice.";
      else if (date > creditDeadline(inv.fy)) e.date = `Credit notes for this invoice must be dated on or before ${creditDeadline(inv.fy)}.`;
      const picked: { line: (typeof lines)[number]; taxable: number; qty: number }[] = [];
      (Array.isArray(raw?.lines) ? raw.lines : []).forEach((x) => {
        const line = lines.find((l) => l.position === Number(x?.position));
        if (!line) return;
        const k = (f: string) => `lines.${line.position}.${f}`;
        if (x.mode === "qty") {
          const q = parseMilli(x.qty ?? "");
          if (q === null) { e[k("qty")] = "Enter a quantity."; return; }
          if (q === 0) return;
          if (q > line.remainingQty) { e[k("qty")] = `At most ${line.remainingQty / 1000} can still be returned.`; return; }
          picked.push({ line, qty: q, taxable: Math.min(line.remainingTaxable, proRata(line.taxable, q, line.qtyMilli)) });
        } else {
          const v = parsePaise(x.value ?? "");
          if (v === null) { e[k("value")] = "Enter an amount, like 250 or 250.50."; return; }
          if (v === 0) return;
          if (v > line.remainingTaxable) { e[k("value")] = `At most ₹${(line.remainingTaxable / 100).toFixed(2)} can still be credited on this line.`; return; }
          picked.push({ line, qty: 0, taxable: v });
        }
      });
      if (!picked.length && !Object.keys(e).some((x) => x.startsWith("lines."))) e.lines = "Enter a quantity or amount to credit on at least one line.";
      if (Object.keys(e).length) throw 0;
      const sellerState = JSON.parse(inv.seller || "{}").stateCode ?? "";
      const { lines: calc, totals } = calcInvoice(picked.map((x) => ({ qtyMilli: 1000, rate: x.taxable, discountType: "pct" as const, discountVal: 0, gstRate: x.line.gstRate })), sellerState, inv.placeOfSupply);
      const fy = financialYear(fromIstDate(date));
      const ctr = await tx.invoiceCounter.upsert({ where: { memberId_fy: { memberId: m.id, fy: `CN:${fy}` } }, create: { memberId: m.id, fy: `CN:${fy}`, next: 2 }, update: { next: { increment: 1 } } });
      const number = invoiceNumber(p.creditPrefix || "CN", fy, ctr.next - 1);
      const cn = await tx.invoice.create({ data: {
        memberId: m.id, kind: "credit", status: "issued", number, fy, seq: ctr.next - 1, originalId: inv.id, reason, customerId: inv.customerId,
        seller: inv.seller, buyer: inv.buyer, invoiceDate: fromIstDate(date), dueDate: fromIstDate(date), placeOfSupply: inv.placeOfSupply, reverseCharge: inv.reverseCharge,
        notes: note, issuedAt: new Date(), subtotal: totals.subtotal, discount: 0, taxable: totals.taxable, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst, roundOff: totals.roundOff, total: totals.total,
        items: { create: picked.map((x, i) => ({ position: i, description: x.line.description, hsn: x.line.hsn, kind: x.line.kind, unit: x.line.unit, qtyMilli: 1000, rate: x.taxable, discountType: "pct", discountVal: 0, gstRate: x.line.gstRate,
          originLine: x.line.position, creditQtyMilli: x.qty, ...calc[i] })) },
      } });
      return { id: cn.id, number, original: inv.number ?? "" };
    });
    await audit(m.id, "invoice.credit_note", `invoice:${invoiceId}`, `${out.number} against ${out.original}`);
    return { ok: true, id: out.id, number: out.number };
  } catch (x) {
    if (x === 0 || Object.keys(e).length) return { ok: false, errors: Object.keys(e).length ? e : { form: "Could not issue the credit note." } };
    throw x;
  }
}

/** Cancel an issued invoice (unpaid, no active credit notes) or a credit note. The number is kept and never reused. */
export async function cancelDocument(m: M, id: string, why: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const reason = s(why, 300);
  if (reason.length < 5) return { ok: false, error: "Give the reason for cancelling (at least 5 characters)." };
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id } });
  if (!inv || inv.status !== "issued") return { ok: false, error: "Only issued documents can be cancelled. Delete a draft instead." };
  if (inv.kind === "quote") return { ok: false, error: "Mark the quotation as declined instead." };
  if (inv.cancelledAt) return { ok: true };
  if (inv.kind === "invoice") {
    if (inv.paidAt) return { ok: false, error: "This invoice is marked paid. Mark it unpaid first, or issue a credit note for the refund." };
    if (await db.invoicePayment.count({ where: { invoiceId: inv.id, status: "confirmed" } })) return { ok: false, error: "Payments are recorded on this invoice. Remove them first, or issue a credit note for the refund." };
    const n = await db.invoice.count({ where: { memberId: m.id, originalId: inv.id, kind: "credit", cancelledAt: null } });
    if (n) return { ok: false, error: "This invoice has credit notes. Cancel them first, or issue a further credit note instead." };
  }
  await db.invoice.update({ where: { id: inv.id }, data: { cancelledAt: new Date(), cancelReason: reason } });
  await audit(m.id, inv.kind === "credit" ? "invoice.credit_cancel" : "invoice.cancel", `invoice:${inv.id}`, `${inv.number}: ${reason}`);
  return { ok: true };
}

/* ---------------- getting paid (direct to the member: UPI / bank / cash) ---------------- */
export const newToken = () => randomBytes(16).toString("base64url");
const site = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const payUrl = (token: string) => `${site()}/pay/${token}`;

/** UPI deep link (NPCI format). Amount in rupees with 2 decimals; note carries the invoice number. */
export function upiUri(upiId: string, payee: string, paise: number, note: string) {
  const q = new URLSearchParams({ pa: upiId, pn: payee.slice(0, 50), am: (paise / 100).toFixed(2), cu: "INR", tn: note.slice(0, 50) });
  return `upi://pay?${q.toString().replace(/\+/g, "%20")}`;
}

/** Confirmed money received per invoice. */
export async function receivedByInvoice(ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const rows = await db.invoicePayment.groupBy({ by: ["invoiceId"], where: { invoiceId: { in: ids }, status: "confirmed" }, _sum: { amount: true } });
  return new Map(rows.map((r) => [r.invoiceId, r._sum.amount ?? 0]));
}

/** Total − active credit notes − confirmed payments. */
export async function amountDue(inv: { id: string; total: number }) {
  const [c, r] = await Promise.all([creditsByInvoice2(inv.id), receivedByInvoice([inv.id])]);
  return Math.max(0, inv.total - c - (r.get(inv.id) ?? 0));
}
async function creditsByInvoice2(id: string) {
  const a = await db.invoice.aggregate({ where: { originalId: id, kind: "credit", status: "issued", cancelledAt: null }, _sum: { total: true } });
  return a._sum.total ?? 0;
}

/** Re-derive paid/unpaid after payments change: fully covered → paid on the latest payment date. */
async function settle(invoiceId: string) {
  const inv = await db.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) return;
  const credits = await creditsByInvoice2(inv.id);
  const pays = await db.invoicePayment.findMany({ where: { invoiceId, status: "confirmed" }, orderBy: { paidOn: "desc" } });
  const got = pays.reduce((a, x) => a + x.amount, 0);
  if (got > 0 && got >= inv.total - credits) {
    if (!inv.paidAt) await db.invoice.update({ where: { id: inv.id }, data: { paidAt: pays[0].paidOn, paidNote: pays[0].reference || (PAY_METHODS.find(([k]) => k === pays[0].method)?.[1] ?? "") } });
  } else if (inv.paidAt && got < inv.total - credits) {
    // Paid status came from payments that no longer add up (one was removed) → unpaid again.
    await db.invoice.update({ where: { id: inv.id }, data: { paidAt: null, paidNote: "" } });
  }
}

export async function ensurePayToken(m: { id: string }, id: string) {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id, kind: "invoice", status: "issued" }, select: { payToken: true } });
  if (!inv) return null;
  if (inv.payToken) return inv.payToken;
  const t = newToken();
  await db.invoice.update({ where: { id }, data: { payToken: t } });
  return t;
}

export const PAY_METHODS: [string, string][] = [["upi", "UPI"], ["bank", "Bank transfer (NEFT/IMPS/RTGS)"], ["cash", "Cash"], ["cheque", "Cheque"], ["other", "Other"]];

export async function listPayments(m: { id: string }, invoiceId: string) {
  const rows = await db.invoicePayment.findMany({ where: { invoiceId, invoice: { memberId: m.id } }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => ({ id: r.id, amount: r.amount, paidOn: istDate(r.paidOn), method: r.method, reference: r.reference, payerName: r.payerName, source: r.source, status: r.status, note: r.note }));
}

export async function recordPayment(m: M, invoiceId: string, raw: { amount: string; date: string; method: string; reference: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const inv = await db.invoice.findFirst({ where: { id: invoiceId, memberId: m.id, kind: "invoice", status: "issued" } });
  if (!inv || inv.cancelledAt) return { ok: false, error: "Payments can be recorded only on issued, active invoices." };
  const amount = parsePaise(raw.amount);
  const due = await amountDue(inv);
  if (amount === null || amount <= 0) return { ok: false, error: "Enter the amount received." };
  if (amount > due) return { ok: false, error: `That is more than the balance due (₹${(due / 100).toFixed(2)}).` };
  const date = s(raw.date, 10) || istDate(new Date());
  if (!validDate(date) || date > istDate(new Date()) || date < istDate(inv.invoiceDate)) return { ok: false, error: "The date must be between the invoice date and today." };
  const method = PAY_METHODS.some(([k]) => k === raw.method) ? raw.method : "other";
  await db.invoicePayment.create({ data: { invoiceId, amount, paidOn: fromIstDate(date), method, reference: s(raw.reference, 40), source: "member", status: "confirmed", decidedAt: new Date() } });
  await settle(invoiceId);
  await audit(m.id, "invoice.payment_record", `invoice:${invoiceId}`, `${amount}`);
  return { ok: true };
}

export async function decidePayment(m: M, paymentId: string, decision: "confirm" | "reject" | "remove"): Promise<{ ok: true } | { ok: false; error: string }> {
  const p = await db.invoicePayment.findFirst({ where: { id: paymentId, invoice: { memberId: m.id } }, include: { invoice: true } });
  if (!p) return { ok: false, error: "Payment not found." };
  if (decision === "remove") {
    if (p.status !== "confirmed") return { ok: false, error: "Only received payments can be removed." };
    await db.invoicePayment.delete({ where: { id: p.id } });
  } else {
    if (p.status !== "pending") return { ok: true };
    if (decision === "confirm" && p.amount > (await amountDue(p.invoice))) return { ok: false, error: "This is more than the balance due. Reject it, or record the right amount yourself." };
    await db.invoicePayment.update({ where: { id: p.id }, data: { status: decision === "confirm" ? "confirmed" : "rejected", decidedAt: new Date() } });
  }
  await settle(p.invoiceId);
  await audit(m.id, `invoice.payment_${decision}`, `invoice:${p.invoiceId}`, `${p.amount}`);
  return { ok: true };
}

/* ---- the customer's side (public, by private link) ---- */
export async function payView(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const inv = await db.invoice.findFirst({ where: { payToken: token, kind: "invoice", status: "issued" } });
  if (!inv) return null;
  const seller = JSON.parse(inv.seller), buyer = JSON.parse(inv.buyer);
  const credits = await creditsByInvoice2(inv.id);
  const received = (await receivedByInvoice([inv.id])).get(inv.id) ?? 0;
  const due = Math.max(0, inv.total - credits - received);
  const pending = await db.invoicePayment.findMany({ where: { invoiceId: inv.id, status: "pending" }, select: { amount: true, reference: true, createdAt: true } });
  const state = inv.cancelledAt ? "cancelled" : inv.paidAt || due === 0 ? "paid" : "open";
  return {
    id: inv.id, memberId: inv.memberId, number: inv.number ?? "", invoiceDate: istDate(inv.invoiceDate), dueDate: istDate(inv.dueDate), total: inv.total, credits, received, due, state,
    overdue: state === "open" && istDate(inv.dueDate) < istDate(new Date()),
    business: seller.businessName as string, gstin: seller.gstin as string, accent: seller.accent as string, customer: buyer.name as string,
    upiId: (seller.upiId as string) || "", bank: { name: seller.bankName as string, account: seller.bankAccount as string, ifsc: seller.bankIfsc as string },
    upi: seller.upiId && due > 0 && state === "open" ? upiUri(seller.upiId, seller.businessName, due, `Invoice ${inv.number}`) : null,
    pending: pending.map((x) => ({ amount: x.amount, reference: x.reference, at: x.createdAt.toISOString() })),
  };
}

export async function reportPayment(token: string, raw: { amount: string; date: string; method: string; reference: string; name: string }, ip: string): Promise<{ ok: true } | { ok: false; errors: Errors }> {
  const v = await payView(token);
  if (!v || v.state !== "open") return { ok: false, errors: { form: "This invoice is not open for payment." } };
  const e: Errors = {};
  const amount = parsePaise(raw.amount);
  if (amount === null || amount <= 0) e.amount = "Enter the amount you paid.";
  else if (amount > v.due) e.amount = `The balance due is ₹${(v.due / 100).toFixed(2)}.`;
  const date = s(raw.date, 10);
  if (!validDate(date) || date > istDate(new Date()) || date < v.invoiceDate) e.date = "Enter the date you paid (not before the invoice date or in the future).";
  const method = raw.method === "bank" ? "bank" : "upi";
  const reference = s(raw.reference, 40).replace(/\s/g, "");
  if (!/^[A-Za-z0-9]{6,30}$/.test(reference)) e.reference = method === "upi" ? "Enter the UPI transaction ID (UTR), usually 12 digits, from your UPI app." : "Enter the bank reference (UTR) from your bank.";
  const name = s(raw.name, 80);
  if (Object.keys(e).length) return { ok: false, errors: e };
  const ipHash = createHash("sha256").update(`${ip}|${process.env.CRON_SECRET ?? "becci"}`).digest("hex").slice(0, 24);
  const [perInvoice, perIp, dup] = await Promise.all([
    db.invoicePayment.count({ where: { invoiceId: v.id, source: "customer", createdAt: { gt: new Date(Date.now() - 864e5) } } }),
    db.invoicePayment.count({ where: { ipHash, createdAt: { gt: new Date(Date.now() - 864e5) } } }),
    db.invoicePayment.findFirst({ where: { invoiceId: v.id, reference, status: { not: "rejected" } } }),
  ]);
  if (dup) return { ok: false, errors: { reference: "This reference has already been reported for this invoice." } };
  if (perInvoice >= 5 || perIp >= 20) return { ok: false, errors: { form: "Too many reports. Please contact the business directly." } };
  await db.invoicePayment.create({ data: { invoiceId: v.id, amount: amount!, paidOn: fromIstDate(date), method, reference, payerName: name, source: "customer", status: "pending", ipHash } });
  await notify(v.memberId, `Payment reported on ${v.number}`, `${v.customer} says they paid ₹${(amount! / 100).toLocaleString("en-IN")} (ref ${reference}). Check your account and confirm it.`, `/invoices/${v.id}`);
  await audit(`anon:${ipHash}`, "invoice.payment_reported", `invoice:${v.id}`, `${amount}`);
  return { ok: true };
}

/** The full invoice document for the customer holding the private payment link (for the PDF). */
export async function invoiceByToken(token: string) {
  const p = await payView(token);
  if (!p) return null;
  const m = await db.member.findUnique({ where: { id: p.memberId } });
  if (!m) return null;
  const v = await getInvoice(m as M, p.id);
  return v ? { v, memberId: m.id } : null;
}
