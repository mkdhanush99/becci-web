import "server-only";
// GST invoicing for members: business details, customers, draft → issued invoices with per-year numbering,
// paid/unpaid tracking and email to the customer. Every query is scoped to the signed-in member.
import { db } from "./db";
import { audit } from "./auth";
import {
  ACCENTS, PREFIX_RE, calcInvoice, financialYear, fromIstDate, gstinProblem, gstinState, hsnProblem, invoiceNumber, istDate, normGstin,
  parseMilli, parsePaise, stateName, GST_RATES, UNITS, type LineIn, type Totals,
} from "./gst";

type M = { id: string; name: string; email: string; mobile: string; status: string; role: string; data: string };
export const canInvoice = (m: { status: string; role: string }) => m.role === "member" && ["ACTIVE", "APPROVED"].includes(m.status);

const s = (v: unknown, max = 200) => String(v ?? "").replace(/[\u0000-\u0008\u000B-\u001F]/g, "").trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ---------------- business details ---------------- */
export type ProfileInput = {
  businessName: string; gstin: string; pan: string; address: string; city: string; stateCode: string; pincode: string; email: string; phone: string;
  logoDoc: string; accent: string; prefix: string; dueDays: number; bankName: string; bankAccount: string; bankIfsc: string; upiId: string; terms: string;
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
    stateCode: g.length === 15 ? gstinState(g) : "", pincode: "", email: s(m.email), phone: s(m.mobile), logoDoc: "", accent: "navy", prefix: "INV", dueDays: 15,
    bankName: "", bankAccount: "", bankIfsc: "", upiId: "", terms: "", saved: false, logoOk: false,
  };
}

export type Errors = Record<string, string>;
export async function saveProfile(m: M, raw: Record<string, unknown>): Promise<{ ok: true } | { ok: false; errors: Errors }> {
  const e: Errors = {};
  const v: ProfileInput = {
    businessName: s(raw.businessName, 120), gstin: normGstin(s(raw.gstin, 20)), pan: s(raw.pan, 10).toUpperCase(), address: s(raw.address, 300), city: s(raw.city, 60),
    stateCode: s(raw.stateCode, 2), pincode: s(raw.pincode, 6), email: s(raw.email, 120).toLowerCase(), phone: s(raw.phone, 15),
    logoDoc: s(raw.logoDoc, 40), accent: ACCENTS[s(raw.accent)] ? s(raw.accent) : "navy", prefix: s(raw.prefix, 5).toUpperCase(),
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
  const inv = await db.invoice.findFirst({ where: { id, memberId: m.id, status: "issued" } });
  if (!inv) return { ok: false as const, error: "Only issued invoices can be marked paid." };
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
export const STATUS_TABS = [["all", "All"], ["draft", "Drafts"], ["unpaid", "Unpaid"], ["overdue", "Overdue"], ["paid", "Paid"]] as const;

export function displayStatus(i: { status: string; paidAt: Date | null; dueDate: Date }, now = new Date()) {
  if (i.status === "draft") return "draft";
  if (i.paidAt) return "paid";
  return istDate(i.dueDate) < istDate(now) ? "overdue" : "unpaid";
}

export async function listInvoices(m: { id: string }, f: ListFilter) {
  const today = fromIstDate(istDate(new Date()));
  const q = s(f.q, 80);
  const where: Record<string, unknown> = { memberId: m.id };
  const st = f.status;
  if (st === "draft") where.status = "draft";
  if (st === "paid") Object.assign(where, { status: "issued", paidAt: { not: null } });
  if (st === "unpaid") Object.assign(where, { status: "issued", paidAt: null });
  if (st === "overdue") Object.assign(where, { status: "issued", paidAt: null, dueDate: { lt: today } });
  if (q) where.OR = [{ number: { contains: q } }, { buyer: { contains: q } }, { customer: { name: { contains: q } } }, { items: { some: { description: { contains: q } } } }];
  const rows = await db.invoice.findMany({ where, orderBy: [{ invoiceDate: "desc" }, { createdAt: "desc" }], take: 200, include: { customer: { select: { name: true } } } });
  const all = await db.invoice.findMany({ where: { memberId: m.id, status: "issued" }, select: { total: true, paidAt: true, dueDate: true, invoiceDate: true } });
  const fy = financialYear(new Date());
  const unpaid = all.filter((i) => !i.paidAt);
  return {
    rows: rows.map((r) => ({
      id: r.id, number: r.number, status: displayStatus(r), customer: r.status === "issued" ? (JSON.parse(r.buyer).name as string) : r.customer?.name ?? "",
      invoiceDate: istDate(r.invoiceDate), dueDate: istDate(r.dueDate), total: r.total,
    })),
    summary: {
      outstanding: unpaid.reduce((a, i) => a + i.total, 0), unpaidCount: unpaid.length,
      overdue: unpaid.filter((i) => istDate(i.dueDate) < istDate(new Date())).length,
      paidThisYear: all.filter((i) => i.paidAt && financialYear(i.invoiceDate) === fy).reduce((a, i) => a + i.total, 0), fy,
    },
  };
}

/* ---------------- one invoice, ready to render (HTML and PDF) ---------------- */
export type Party = { name: string; gstin: string; address: string; city: string; stateCode: string; pincode: string; email: string; phone: string };
export type InvoiceView = {
  id: string; status: "draft" | "unpaid" | "overdue" | "paid"; number: string | null; invoiceDate: string; dueDate: string; placeOfSupply: string; reverseCharge: boolean;
  seller: Party & { pan: string; logoDoc: string; accent: string; bankName: string; bankAccount: string; bankIfsc: string; upiId: string };
  buyer: Party; items: { description: string; hsn: string; kind: string; qtyMilli: number; unit: string; rate: number; discountType: string; discountVal: number; gstRate: number; gross: number; discount: number; taxable: number; cgst: number; sgst: number; igst: number; amount: number }[];
  totals: Totals; notes: string; terms: string; paidAt: string | null; paidNote: string; emailedAt: string | null; emailCount: number;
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
  const { totals } = calcInvoice(inv.items.map((i) => ({ qtyMilli: i.qtyMilli, rate: i.rate, discountType: i.discountType as "pct" | "amt", discountVal: i.discountVal, gstRate: i.gstRate })), seller.stateCode, inv.placeOfSupply);
  return {
    id: inv.id, status: displayStatus(inv) as InvoiceView["status"], number: inv.number, invoiceDate: istDate(inv.invoiceDate), dueDate: istDate(inv.dueDate),
    placeOfSupply: inv.placeOfSupply, reverseCharge: inv.reverseCharge, seller, buyer,
    items: inv.items.map((i) => ({ description: i.description, hsn: i.hsn, kind: i.kind, qtyMilli: i.qtyMilli, unit: i.unit, rate: i.rate, discountType: i.discountType, discountVal: i.discountVal, gstRate: i.gstRate,
      gross: i.gross, discount: i.discount, taxable: i.taxable, cgst: i.cgst, sgst: i.sgst, igst: i.igst, amount: i.amount })),
    totals, notes: inv.notes, terms: inv.terms, paidAt: inv.paidAt ? istDate(inv.paidAt) : null, paidNote: inv.paidNote,
    emailedAt: inv.emailedAt?.toISOString() ?? null, emailCount: inv.emailCount,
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
