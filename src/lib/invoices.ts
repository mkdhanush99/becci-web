import "server-only";
// GST invoicing for members: business details, customers, draft → issued invoices with per-year numbering,
// paid/unpaid tracking and email to the customer. Every query is scoped to the signed-in member.
import { db } from "./db";
import { audit } from "./auth";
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
  logoDoc: string; accent: string; prefix: string; creditPrefix: string; dueDays: number; bankName: string; bankAccount: string; bankIfsc: string; upiId: string; terms: string;
};
export type Profile = ProfileInput & { saved: boolean; logoOk: boolean };

export async function getProfile(m: M): Promise<Profile> {
  const p = await db.invoiceProfile.findUnique({ where: { memberId: m.id } });
  if (p) return { ...p, saved: true, logoOk: !!p.logoDoc && !!(await db.document.findFirst({ where: { id: p.logoDoc, memberId: m.id, kind: "business_logo" }, select: { id: true } })) };
  // First visit: prefill from the membership application (never saved until the member presses Save).
  const d = JSON.parse(m.data || "{}");
  const g = normGstin(d.gstin || "");
  return {
    businessName: s(d.enterpriseName || ""), gstin: g, pan: g.length === 15 ? g.slice(2, 12) : "", address: "", city: s(d.city || ""),
    stateCode: g.length === 15 ? gstinState(g) : "", pincode: "", email: s(m.email), phone: s(m.mobile), logoDoc: "", accent: "navy", prefix: "INV", creditPrefix: "CN", dueDays: 15,
    bankName: "", bankAccount: "", bankIfsc: "", upiId: "", terms: "", saved: false, logoOk: false,
  };
}

export type Errors = Record<string, string>;
export async function saveProfile(m: M, raw: Record<string, unknown>): Promise<{ ok: true } | { ok: false; errors: Errors }> {
  const e: Errors = {};
  const v: ProfileInput = {
    businessName: s(raw.businessName, 120), gstin: normGstin(s(raw.gstin, 20)), pan: s(raw.pan, 10).toUpperCase(), address: s(raw.address, 300), city: s(raw.city, 60),
    stateCode: s(raw.stateCode, 2), pincode: s(raw.pincode, 6), email: s(raw.email, 120).toLowerCase(), phone: s(raw.phone, 15),
    logoDoc: s(raw.logoDoc, 40), accent: ACCENTS[s(raw.accent)] ? s(raw.accent) : "navy", prefix: s(raw.prefix, 5).toUpperCase(), creditPrefix: (s(raw.creditPrefix, 5) || "CN").toUpperCase(),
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
  if (!p.gstin || gstinProblem(p.gstin)) g.push("A valid GSTIN (only GST-registered businesses can issue tax invoices)");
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

function cleanItems(items: ItemInput[], e: Errors, strict: boolean): CleanItem[] {
  const out: CleanItem[] = [];
  (Array.isArray(items) ? items : []).slice(0, 100).forEach((it, i) => {
    const kind = it?.kind === "service" ? "service" : "goods";
    const qtyMilli = parseMilli(it?.qty ?? "");
    const rate = parsePaise(it?.rate ?? "");
    const discountType = it?.discountType === "amt" ? "amt" : "pct";
    const dRaw = String(it?.discount ?? "").trim() || "0";
    const discountVal = discountType === "pct" ? parsePaise(dRaw) : parsePaise(dRaw); // pct as hundredths of a percent shares the 2-decimal parser
    const gstRate = Number(it?.gstRate);
    const description = s(it?.description, 300), hsn = s(it?.hsn, 8), unit = UNITS.some(([u]) => u === it?.unit) ? String(it.unit) : "NOS";
    const k = (f: string) => `items.${i}.${f}`;
    if (qtyMilli === null) e[k("qty")] = "Enter a quantity (up to 3 decimals).";
    if (rate === null) e[k("rate")] = "Enter a price, like 1500 or 1500.50.";
    if (discountVal === null) e[k("discount")] = "Enter a number.";
    else if (discountType === "pct" && discountVal > 10000) e[k("discount")] = "A discount cannot be more than 100%.";
    if (!GST_RATES.includes(gstRate)) e[k("gstRate")] = "Choose a GST rate.";
    if (strict) {
      if (!description) e[k("description")] = "Describe the product or service.";
      const h = hsnProblem(hsn, kind); if (h) e[k("hsn")] = h;
      if (qtyMilli === 0) e[k("qty")] = "Quantity must be more than 0.";
    }
    out.push({ description, hsn, kind, unit, qtyMilli: qtyMilli ?? 0, rate: rate ?? 0, discountType, discountVal: discountVal ?? 0, gstRate: GST_RATES.includes(gstRate) ? gstRate : 1800 });
  });
  return out;
}

const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(fromIstDate(d).getTime()) && istDate(fromIstDate(d)) === d;

/** Save a draft (create or update). With `issue`, also checks everything a tax invoice needs and issues it. */
export async function saveInvoice(m: M, raw: InvoiceInput, opts: { id?: string; issue?: boolean }): Promise<{ ok: true; id: string; number?: string } | { ok: false; errors: Errors }> {
  const e: Errors = {};
  const strict = !!opts.issue;
  const existing = opts.id ? await db.invoice.findFirst({ where: { id: opts.id, memberId: m.id } }) : null;
  if (opts.id && !existing) return { ok: false, errors: { form: "Invoice not found." } };
  if (existing && existing.status !== "draft") return { ok: false, errors: { form: "Issued invoices cannot be changed." } };
  if (!existing && (await db.invoice.count({ where: { memberId: m.id, createdAt: { gt: new Date(Date.now() - 864e5) } } })) >= 300) return { ok: false, errors: { form: "Daily limit of 300 new invoices reached." } };

  const today = istDate(new Date());
  const invoiceDate = s(raw?.invoiceDate, 10) || today, dueDate = s(raw?.dueDate, 10) || invoiceDate;
  if (!validDate(invoiceDate)) e.invoiceDate = "Enter a valid date.";
  else if (invoiceDate > today) e.invoiceDate = "The invoice date cannot be in the future.";
  if (!validDate(dueDate)) e.dueDate = "Enter a valid date.";
  else if (!e.invoiceDate && dueDate < invoiceDate) e.dueDate = "The due date cannot be before the invoice date.";

  // Customer (saved to the member's customer list).
  const { v: cust, e: ce } = cleanCustomer((raw?.customer ?? {}) as Record<string, unknown>);
  const hasCustomer = !!cust.name || !!cust.id;
  if (hasCustomer || strict) for (const [k, msg] of Object.entries(ce)) e[`customer.${k}`] = msg;
  if (strict && !cust.stateCode) e["customer.stateCode"] = "Choose the customer's state.";

  let placeOfSupply = s(raw?.placeOfSupply, 2) || cust.stateCode;
  if (placeOfSupply && !stateName(placeOfSupply)) e.placeOfSupply = "Choose the place of supply.";
  if (strict && !placeOfSupply) e.placeOfSupply = "Choose the place of supply (the state where the goods or services are delivered).";
  if (!stateName(placeOfSupply)) placeOfSupply = "";

  const items = cleanItems(raw?.items ?? [], e, strict);
  if (strict && !items.length) e.items = "Add at least one product or service.";
  if (items.length > 100) e.items = "An invoice can have up to 100 lines.";

  const profile = await getProfile(m);
  if (strict) {
    const gaps = profileGaps(profile);
    if (gaps.length) e.profile = `Complete your business details first: ${gaps.join(", ")}.`;
  }
  const { lines, totals } = calcInvoice(items, profile.stateCode, placeOfSupply);
  if (strict && totals.total <= 0) e.items = "The invoice total must be more than ₹0.";
  if (totals.total > 1e13) e.items = "The total is too large.";
  if (Object.keys(e).length) return { ok: false, errors: e };

  let customerId: string | null = null;
  if (hasCustomer) {
    const r = await saveCustomer(m, cust as unknown as Record<string, unknown>);
    if (!r.ok) return { ok: false, errors: Object.fromEntries(Object.entries(r.errors).map(([k, v]) => [`customer.${k}`, v])) };
    customerId = r.id;
  }

  const data = {
    customerId, invoiceDate: fromIstDate(invoiceDate), dueDate: fromIstDate(dueDate), placeOfSupply, reverseCharge: !!raw?.reverseCharge,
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
    return (await tx.invoice.create({ data: { memberId: m.id, ...data, items: { create: itemRows } } })).id;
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
  const p = await getProfile(m);
  if (profileGaps(p).length) return { ok: false, error: "Complete your business details first." };
  if (!inv.customer) return { ok: false, error: "Choose a customer." };
  const fy = financialYear(inv.invoiceDate);
  const seller = { businessName: p.businessName, gstin: p.gstin, pan: p.pan || p.gstin.slice(2, 12), address: p.address, city: p.city, stateCode: p.stateCode, pincode: p.pincode, email: p.email, phone: p.phone,
    logoDoc: p.logoOk ? p.logoDoc : "", accent: p.accent, bankName: p.bankName, bankAccount: p.bankAccount, bankIfsc: p.bankIfsc, upiId: p.upiId };
  const c = inv.customer;
  const buyer = { name: c.name, gstin: c.gstin, address: c.address, city: c.city, stateCode: c.stateCode, pincode: c.pincode, email: c.email, phone: c.phone };
  const number = await db.$transaction(async (tx) => {
    const ctr = await tx.invoiceCounter.upsert({ where: { memberId_fy: { memberId: m.id, fy } }, create: { memberId: m.id, fy, next: 2 }, update: { next: { increment: 1 } } });
    const seq = ctr.next - 1;
    const n = invoiceNumber(p.prefix, fy, seq);
    const done = await tx.invoice.updateMany({ where: { id, status: "draft" }, data: { status: "issued", number: n, fy, seq, seller: JSON.stringify(seller), buyer: JSON.stringify(buyer), issuedAt: new Date(), terms: inv.terms || p.terms } });
    if (!done.count) throw new Error("already issued");
    return n;
  }).catch(() => null);
  if (!number) {
    const again = await db.invoice.findUnique({ where: { id } });
    return again?.number ? { ok: true, number: again.number } : { ok: false, error: "Could not issue the invoice. Try again." };
  }
  await audit(m.id, "invoice.issue", `invoice:${id}`, number);
  return { ok: true, number };
}

export async function deleteDraft(m: M, id: string) {
  const r = await db.invoice.deleteMany({ where: { id, memberId: m.id, status: "draft" } });
  if (r.count) await audit(m.id, "invoice.delete_draft", `invoice:${id}`);
  return r.count > 0;
}

export async function setPaid(m: M, id: string, paid: boolean, date: string, note: string) {
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id, status: "issued", kind: "invoice" } });
  if (!inv) return { ok: false as const, error: "Only issued invoices can be marked paid." };
  if (inv.cancelledAt) return { ok: false as const, error: "This invoice is cancelled." };
  if (paid) {
    const d = date && validDate(date) ? date : istDate(new Date());
    if (d > istDate(new Date())) return { ok: false as const, error: "The payment date cannot be in the future." };
    if (d < istDate(inv.invoiceDate)) return { ok: false as const, error: "The payment date cannot be before the invoice date." };
    await db.invoice.update({ where: { id }, data: { paidAt: fromIstDate(d), paidNote: s(note, 200) } });
  } else await db.invoice.update({ where: { id }, data: { paidAt: null, paidNote: "" } });
  await audit(m.id, paid ? "invoice.paid" : "invoice.unpaid", `invoice:${id}`, inv.number ?? "");
  return { ok: true as const };
}

/* ---------------- listing ---------------- */
export type ListFilter = { q?: string; status?: string };
export const STATUS_TABS = [["all", "All"], ["draft", "Drafts"], ["unpaid", "Unpaid"], ["overdue", "Overdue"], ["paid", "Paid"], ["credit", "Credit notes"], ["cancelled", "Cancelled"]] as const;

export function displayStatus(i: { status: string; paidAt: Date | null; dueDate: Date; kind?: string; cancelledAt?: Date | null }, now = new Date()) {
  if (i.cancelledAt) return "cancelled";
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
  const where: Record<string, unknown> = { memberId: m.id };
  const live = { kind: "invoice", status: "issued", cancelledAt: null };
  const st = f.status;
  if (st === "draft") where.status = "draft";
  if (st === "paid") Object.assign(where, live, { paidAt: { not: null } });
  if (st === "unpaid") Object.assign(where, live, { paidAt: null });
  if (st === "overdue") Object.assign(where, live, { paidAt: null, dueDate: { lt: today } });
  if (st === "credit") Object.assign(where, { kind: "credit" });
  if (st === "cancelled") Object.assign(where, { cancelledAt: { not: null } });
  if (q) where.OR = [{ number: { contains: q } }, { buyer: { contains: q } }, { customer: { name: { contains: q } } }, { items: { some: { description: { contains: q } } } }];
  const rows = await db.invoice.findMany({ where, orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }], take: 200, include: { customer: { select: { name: true } } } });
  const all = await db.invoice.findMany({ where: { memberId: m.id, ...live }, select: { id: true, total: true, paidAt: true, dueDate: true, invoiceDate: true } });
  const credits = await creditsByInvoice(m.id);
  const originals = new Map((await db.invoice.findMany({ where: { id: { in: rows.filter((r) => r.originalId).map((r) => r.originalId!) } }, select: { id: true, number: true } })).map((o) => [o.id, o.number]));
  const fy = financialYear(new Date());
  const bal = (i: { id: string; total: number }) => Math.max(0, i.total - (credits.get(i.id) ?? 0));
  const unpaid = all.filter((i) => !i.paidAt && bal(i) > 0);
  return {
    rows: rows.map((r) => ({
      id: r.id, number: r.number, status: displayStatus(r), kind: r.kind, against: r.originalId ? originals.get(r.originalId) ?? null : null,
      customer: r.status === "issued" ? (JSON.parse(r.buyer).name as string) : r.customer?.name ?? "",
      invoiceDate: istDate(r.invoiceDate), dueDate: istDate(r.dueDate), total: r.kind === "credit" ? -r.total : r.total,
      credited: r.kind === "invoice" ? credits.get(r.id) ?? 0 : 0,
    })),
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
  id: string; status: "draft" | "unpaid" | "overdue" | "paid" | "credit" | "cancelled"; number: string | null; invoiceDate: string; dueDate: string; placeOfSupply: string; reverseCharge: boolean;
  seller: Party & { pan: string; logoDoc: string; accent: string; bankName: string; bankAccount: string; bankIfsc: string; upiId: string };
  buyer: Party; items: { description: string; hsn: string; kind: string; qtyMilli: number; unit: string; rate: number; discountType: string; discountVal: number; gstRate: number; gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; amount: number; creditQtyMilli: number }[];
  totals: Totals; notes: string; terms: string; paidAt: string | null; paidNote: string; emailedAt: string | null; emailCount: number;
  kind: "invoice" | "credit"; issued: boolean; fy: string;
  reason: string; original: { id: string; number: string; date: string } | null;
  cancelled: { at: string; reason: string } | null;
  credits: { id: string; number: string; date: string; total: number; cancelled: boolean }[]; credited: number; balance: number;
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
  return {
    id: inv.id, status: displayStatus(inv) as InvoiceView["status"], number: inv.number, invoiceDate: istDate(inv.invoiceDate), dueDate: istDate(inv.dueDate),
    placeOfSupply: inv.placeOfSupply, reverseCharge: inv.reverseCharge, seller, buyer,
    items: inv.items.map((i) => ({ description: i.description, hsn: i.hsn, kind: i.kind, qtyMilli: i.qtyMilli, unit: i.unit, rate: i.rate, discountType: i.discountType, discountVal: i.discountVal, gstRate: i.gstRate,
      gross: i.gross, discount: i.discount, taxable: i.taxable, cgst: i.cgst, sgst: i.sgst, igst: i.igst, amount: i.amount, creditQtyMilli: i.creditQtyMilli })),
    totals, notes: inv.notes, terms: inv.terms, paidAt: inv.paidAt ? istDate(inv.paidAt) : null, paidNote: inv.paidNote,
    emailedAt: inv.emailedAt?.toISOString() ?? null, emailCount: inv.emailCount,
    kind: inv.kind === "credit" ? "credit" : "invoice", issued: inv.status === "issued", fy: inv.fy, reason: inv.reason,
    original: orig ? { id: orig.id, number: orig.number ?? "", date: istDate(orig.invoiceDate) } : null,
    cancelled: inv.cancelledAt ? { at: istDate(inv.cancelledAt), reason: inv.cancelReason } : null,
    credits: cns.map((c) => ({ id: c.id, number: c.number ?? "", date: istDate(c.invoiceDate), total: c.total, cancelled: !!c.cancelledAt })),
    credited, balance: Math.max(0, totals.total - credited),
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
  if (inv.cancelledAt) return { ok: true };
  if (inv.kind === "invoice") {
    if (inv.paidAt) return { ok: false, error: "This invoice is marked paid. Mark it unpaid first, or issue a credit note for the refund." };
    const n = await db.invoice.count({ where: { memberId: m.id, originalId: inv.id, kind: "credit", cancelledAt: null } });
    if (n) return { ok: false, error: "This invoice has credit notes. Cancel them first, or issue a further credit note instead." };
  }
  await db.invoice.update({ where: { id: inv.id }, data: { cancelledAt: new Date(), cancelReason: reason } });
  await audit(m.id, inv.kind === "credit" ? "invoice.credit_cancel" : "invoice.cancel", `invoice:${inv.id}`, `${inv.number}: ${reason}`);
  return { ok: true };
}
