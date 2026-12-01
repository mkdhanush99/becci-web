"use client";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, Icon, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Chip, Dialog, Tabs, Toast } from "@/design/interactive";
import { MARKET_CATEGORIES, type MarketListing, type MarketSupplier, type QuoteReplyMeta, type RfqQuoteMeta } from "@/lib/marketplace";
import { replyMarketEnquiry, submitRfq, toggleSaveMarketItem, toggleSaveSupplier, updateEnquiryStatus } from "./actions";

export type MarketTab = "discover" | "suppliers" | "saved" | "enquiries";

type EnquiryView = {
  id: number; kind: string; title: string; category: string; location: string; quantity: string; budget: string;
  text: string; meta: RfqQuoteMeta; isMine: boolean; buyerName: string; createdAt: string;
  replies: { id: number; authorName: string; isMine: boolean; quote: QuoteReplyMeta; createdAt: string }[];
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function MarketplaceClient({
  initialTab, initialCategory, items, suppliers, initialSavedItems, initialSavedSuppliers, enquiries,
}: {
  initialTab: MarketTab; initialCategory: string; items: MarketListing[]; suppliers: MarketSupplier[];
  initialSavedItems: string[]; initialSavedSuppliers: string[]; enquiries: EnquiryView[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<MarketTab>(initialTab);
  const [q, setQ] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [catFilter, setCatFilter] = useState(initialCategory);
  const [stateFilter, setStateFilter] = useState("");
  const [savedItems, setSavedItems] = useState<string[]>(initialSavedItems);
  const [savedSuppliers, setSavedSuppliers] = useState<string[]>(initialSavedSuppliers);

  // RFQ Dialog
  const [rfqOpen, setRfqOpen] = useState(false);
  const [rfqTitle, setRfqTitle] = useState("");
  const [rfqCat, setRfqCat] = useState(MARKET_CATEGORIES[0]);
  const [rfqQty, setRfqQty] = useState("");
  const [rfqLoc, setRfqLoc] = useState("");
  const [rfqDate, setRfqDate] = useState("");
  const [rfqBudget, setRfqBudget] = useState("");
  const [rfqTarget, setRfqTarget] = useState("");
  const [rfqSpecs, setRfqSpecs] = useState("");

  // Quote / Reply Dialog
  const [quoteFor, setQuoteFor] = useState<EnquiryView | null>(null);
  const [quotePrice, setQuotePrice] = useState("");
  const [quoteLead, setQuoteLead] = useState("");
  const [quoteNotes, setQuoteNotes] = useState("");

  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const states = useMemo(() => [...new Set([...items.map((i) => i.state), ...suppliers.map((s) => s.state)].filter(Boolean))].sort(), [items, suppliers]);

  const filteredItems = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((it) => {
      if (kindFilter && it.kind !== kindFilter) return false;
      if (catFilter && it.categoryGroup !== catFilter) return false;
      if (stateFilter && it.state !== stateFilter) return false;
      if (!ql) return true;
      return [it.name, it.businessName, it.shortDesc, it.groupName, it.place, ...it.categories].join(" ").toLowerCase().includes(ql);
    });
  }, [items, q, kindFilter, catFilter, stateFilter]);

  const featuredItems = useMemo(() => filteredItems.filter((i) => i.featured).slice(0, 4), [filteredItems]);

  const filteredSuppliers = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (stateFilter && s.state !== stateFilter) return false;
      if (!ql) return true;
      return [s.name, s.shortDesc, s.place, ...s.categories].join(" ").toLowerCase().includes(ql);
    });
  }, [suppliers, q, stateFilter]);

  const saveItem = (id: string) => start(async () => {
    const r = await toggleSaveMarketItem(id);
    if ("savedIds" in r && r.savedIds) setSavedItems(r.savedIds);
    setToast(r && "saved" in r && r.saved ? "Saved listing" : "Removed from saved");
    router.refresh();
  });

  const saveSupplier = (id: string) => start(async () => {
    const r = await toggleSaveSupplier(id);
    if ("savedIds" in r && r.savedIds) setSavedSuppliers(r.savedIds);
    setToast(r && "saved" in r && r.saved ? "Saved supplier" : "Removed supplier");
    router.refresh();
  });

  const runRfq = () => start(async () => {
    setErr("");
    const r = await submitRfq({
      title: rfqTitle, category: rfqCat, quantity: rfqQty, specs: rfqSpecs,
      deliveryLocation: rfqLoc, expectedDate: rfqDate, budget: rfqBudget, targetBusinessId: rfqTarget || undefined,
    });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setRfqOpen(false);
    setRfqTitle(""); setRfqQty(""); setRfqSpecs(""); setRfqLoc(""); setRfqDate(""); setRfqBudget("");
    setToast("B2B RFQ submitted");
    setTab("enquiries");
    router.refresh();
  });

  const sendQuote = () => quoteFor && start(async () => {
    setErr("");
    const r = await replyMarketEnquiry(quoteFor.id, { price: quotePrice, leadTime: quoteLead, notes: quoteNotes });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setQuoteFor(null); setQuotePrice(""); setQuoteLead(""); setQuoteNotes("");
    setToast("Quotation / reply sent");
    router.refresh();
  });

  const ListingCard = ({ it }: { it: MarketListing }) => {
    const isSaved = savedItems.includes(it.id);
    return (
      <Card as="article" className="flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill tone={it.kind === "service" ? "info" : "neutral"}>{it.kind === "service" ? "Service" : "Product"}</StatusPill>
          {it.featured && <StatusPill tone="warning">Featured</StatusPill>}
          <StatusPill tone={it.sellerVerified ? "success" : "self"}>{it.sellerVerified ? "Active member" : "Self-declared"}</StatusPill>
        </div>
        <div>
          <h3 className="t-h4 text-text-primary">
            <Link href={`/marketplace/item/${it.id}`} className="hover:text-text-accent hover:underline">{it.name}</Link>
          </h3>
          <p className="t-caption text-text-secondary">{it.businessName}{it.place ? ` · ${it.place}` : ""}</p>
        </div>
        <p className="t-label-m text-text-accent">{it.priceDisplay}</p>
        {it.shortDesc && <p className="t-body-s line-clamp-2 text-text-secondary">{it.shortDesc}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
          <Link href={`/marketplace/item/${it.id}`} className="t-label-m text-text-accent hover:underline">View &amp; enquire</Link>
          <Button type="button" variant="secondary" className="ml-auto !min-h-10 !px-3" disabled={pending} onClick={() => saveItem(it.id)}>
            {isSaved ? "Saved" : "Save"}
          </Button>
        </div>
      </Card>
    );
  };

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Marketplace & B2B Commerce"
        title="Discover products, services & suppliers"
        lead="Source directly from BECCI member enterprises, send enquiries, and compare B2B quotations."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setRfqOpen(true); setErr(""); }}>Submit B2B RFQ</Button>}
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "discover", label: `Discover (${items.length})` },
            { value: "suppliers", label: `Suppliers (${suppliers.length})` },
            { value: "saved", label: `Saved (${savedItems.length + savedSuppliers.length})` },
            { value: "enquiries", label: `Enquiries & RFQs (${enquiries.length})` },
          ]}
        />
      </div>

      {err && <Alert tone="error" title="Action could not be completed">{err}</Alert>}

      {/* ---- TAB 1: DISCOVER ---- */}
      {tab === "discover" && (
        <section className="flex flex-col gap-6">
          <div className="grid gap-3 md:grid-cols-[1fr_180px_220px_180px]">
            <TextField id="mkt-search" label="Search marketplace" required={false} placeholder="Product, service, supplier or city"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <SelectField id="mkt-kind" label="Type" required={false} placeholder="All types"
              options={[{ value: "product", label: "Products" }, { value: "service", label: "Services" }]}
              value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} />
            <SelectField id="mkt-cat" label="Category" required={false} placeholder="All categories" options={MARKET_CATEGORIES}
              value={catFilter} onChange={(e) => setCatFilter(e.target.value)} />
            <SelectField id="mkt-state" label="Location" required={false} placeholder="All states" options={states}
              value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} />
          </div>

          <div className="flex flex-wrap gap-2">
            <Chip label="All categories" selected={!catFilter} onToggle={() => setCatFilter("")} />
            {MARKET_CATEGORIES.slice(0, 6).map((c) => (
              <Chip key={c} label={c} selected={catFilter === c} onToggle={() => setCatFilter(catFilter === c ? "" : c)} />
            ))}
          </div>

          {featuredItems.length > 0 && (
            <div className="flex flex-col gap-3">
              <h2 className="t-h3 text-text-primary">Featured listings</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {featuredItems.map((it) => <ListingCard key={`feat-${it.id}`} it={it} />)}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <h2 className="t-h3 text-text-primary">All listings ({filteredItems.length})</h2>
            {filteredItems.length === 0 ? (
              <Card>
                <EmptyState icon="package" title="No listings match your filters"
                  action={<Button type="button" variant="secondary" onClick={() => { setQ(""); setKindFilter(""); setCatFilter(""); setStateFilter(""); }}>Clear filters</Button>}>
                  Suppliers add products and services from their Business Catalogue.
                </EmptyState>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredItems.map((it) => <ListingCard key={it.id} it={it} />)}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ---- TAB 2: SUPPLIERS ---- */}
      {tab === "suppliers" && (
        <section className="flex flex-col gap-5">
          <div className="grid gap-3 md:grid-cols-[1fr_200px]">
            <TextField id="sup-search" label="Search suppliers" required={false} placeholder="Business name, sector or city"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <SelectField id="sup-state" label="State" required={false} placeholder="All states" options={states}
              value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} />
          </div>
          {filteredSuppliers.length === 0 ? (
            <Card><EmptyState icon="building" title="No matching suppliers">Try another search or state.</EmptyState></Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredSuppliers.map((s) => {
                const isSaved = savedSuppliers.includes(s.id);
                return (
                  <Card key={s.id} className="flex flex-col gap-3 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill tone={s.sellerVerified ? "success" : "self"}>{s.sellerStatusLabel}</StatusPill>
                      <span className="t-caption ml-auto text-text-secondary">{s.itemCount} listing{s.itemCount === 1 ? "" : "s"}</span>
                    </div>
                    <div>
                      <h2 className="t-h4 text-text-primary">{s.name}</h2>
                      <p className="t-caption text-text-secondary">{[s.constitution, s.place].filter(Boolean).join(" · ")}</p>
                    </div>
                    {s.categories.length > 0 && <p className="t-caption text-text-secondary">{s.categories.join(", ")}</p>}
                    {s.shortDesc && <p className="t-body-s text-text-secondary">{s.shortDesc}</p>}
                    <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-border-subtle pt-3">
                      <button type="button" onClick={() => { setRfqTarget(s.id); setRfqOpen(true); }} className="t-label-m text-text-accent hover:underline">
                        Request quote
                      </button>
                      {s.passportSlug && <a href={`/p/${s.passportSlug}`} className="t-label-m text-text-secondary hover:underline">Passport</a>}
                      <Button type="button" variant="secondary" className="ml-auto !min-h-10 !px-3" disabled={pending} onClick={() => saveSupplier(s.id)}>
                        {isSaved ? "Saved" : "Save supplier"}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ---- TAB 3: SAVED ---- */}
      {tab === "saved" && (
        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h2 className="t-h3 text-text-primary">Saved products &amp; services ({savedItems.length})</h2>
            {savedItems.length === 0 ? (
              <Card><EmptyState icon="package" title="No saved items">Save products or services while browsing to compare them here.</EmptyState></Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {items.filter((i) => savedItems.includes(i.id)).map((it) => <ListingCard key={it.id} it={it} />)}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3">
            <h2 className="t-h3 text-text-primary">Saved suppliers ({savedSuppliers.length})</h2>
            {savedSuppliers.length === 0 ? (
              <Card><EmptyState icon="building" title="No saved suppliers">Save suppliers from the Suppliers tab.</EmptyState></Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {suppliers.filter((s) => savedSuppliers.includes(s.id)).map((s) => (
                  <Card key={s.id} className="flex flex-col gap-2 p-5">
                    <h3 className="t-h4 text-text-primary">{s.name}</h3>
                    <p className="t-caption text-text-secondary">{s.place}</p>
                    <Button type="button" variant="secondary" className="mt-2 self-start" onClick={() => saveSupplier(s.id)}>Remove</Button>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ---- TAB 4: ENQUIRIES & RFQs ---- */}
      {tab === "enquiries" && (
        <section className="flex flex-col gap-4">
          {enquiries.length === 0 ? (
            <Card>
              <EmptyState icon="message" title="No enquiries or RFQs yet"
                action={<Button type="button" onClick={() => setRfqOpen(true)}>Submit B2B RFQ</Button>}>
                Enquire on any product/service or submit a Request for Quotation to receive supplier quotes.
              </EmptyState>
            </Card>
          ) : (
            enquiries.map((e) => (
              <Card key={e.id} className="flex flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone={e.kind === "RFQ" ? "warning" : "info"}>{e.kind}</StatusPill>
                  <StatusPill tone={e.meta.workflowStatus === "ACCEPTED" ? "success" : e.meta.workflowStatus === "QUOTED" ? "info" : "neutral"}>
                    {e.meta.workflowStatus}
                  </StatusPill>
                  <span className="t-caption ml-auto text-text-tertiary">{e.isMine ? "Sent by you" : `From ${e.buyerName}`} · {fmtDate(e.createdAt)}</span>
                </div>
                <h2 className="t-h4 text-text-primary">{e.title}</h2>
                <p className="t-body-s text-text-secondary">{e.text}</p>
                <p className="t-caption text-text-tertiary">
                  {[e.quantity && `Qty: ${e.quantity}`, e.location && `Delivery: ${e.location}`, e.meta.expectedDate && `Expected: ${e.meta.expectedDate}`, e.budget && `Budget: ${e.budget}`].filter(Boolean).join(" · ")}
                </p>

                {/* Quotation comparison table */}
                {e.replies.length > 0 && (
                  <div className="overflow-x-auto rounded-ds-md border border-border-subtle bg-bg-subtle p-3">
                    <p className="t-overline mb-2 text-text-tertiary">Supplier quotations &amp; responses ({e.replies.length})</p>
                    <table className="w-full min-w-[460px] text-left text-sm">
                      <thead><tr className="t-label-s text-text-secondary"><th className="py-1 pr-3">Supplier</th><th className="py-1 pr-3">Quoted price</th><th className="py-1 pr-3">Lead time</th><th className="py-1">Notes</th></tr></thead>
                      <tbody className="divide-y divide-border-subtle">
                        {e.replies.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2 pr-3 font-medium text-text-primary">{r.authorName}</td>
                            <td className="py-2 pr-3 text-text-accent">{r.quote.price || "—"}</td>
                            <td className="py-2 pr-3">{r.quote.leadTime || "—"}</td>
                            <td className="py-2 text-text-secondary">{r.quote.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                  {!e.isMine && e.meta.workflowStatus !== "CLOSED" && (
                    <Button type="button" variant="secondary" onClick={() => { setQuoteFor(e); setQuotePrice(""); setQuoteLead(""); setQuoteNotes(""); setErr(""); }}>
                      Submit quote / reply
                    </Button>
                  )}
                  {e.isMine && e.meta.workflowStatus === "QUOTED" && (
                    <Button type="button" disabled={pending} onClick={() => start(async () => { await updateEnquiryStatus(e.id, "ACCEPTED"); setToast("Quotation accepted"); router.refresh(); })}>
                      Accept quote
                    </Button>
                  )}
                  {e.isMine && e.meta.workflowStatus !== "CLOSED" && (
                    <Button type="button" variant="ghost" disabled={pending} onClick={() => start(async () => { await updateEnquiryStatus(e.id, "CLOSED"); setToast("Enquiry closed"); router.refresh(); })}>
                      Close
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}
        </section>
      )}

      {/* Dialog: Submit B2B RFQ */}
      <Dialog open={rfqOpen} onClose={() => setRfqOpen(false)} title="Submit B2B Request for Quotation (RFQ)"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setRfqOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={runRfq}>{pending ? "Submitting…" : "Submit RFQ"}</Button>
        </>}>
        <div className="flex max-h-[68vh] flex-col gap-3 overflow-y-auto pr-1">
          <TextField id="rfq-title" label="Requirement title" placeholder="e.g. 5,000 food-grade glass jars" value={rfqTitle} onChange={(e) => setRfqTitle(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField id="rfq-cat" label="Category" options={MARKET_CATEGORIES} value={rfqCat} onChange={(e) => setRfqCat(e.target.value)} />
            <TextField id="rfq-qty" label="Quantity / scope" placeholder="e.g. 5,000 units" value={rfqQty} onChange={(e) => setRfqQty(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="rfq-loc" label="Delivery location" placeholder="City / District, State" value={rfqLoc} onChange={(e) => setRfqLoc(e.target.value)} />
            <TextField id="rfq-date" type="date" label="Expected fulfilment date" required={false} value={rfqDate} onChange={(e) => setRfqDate(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="rfq-budget" label="Target budget (optional)" required={false} placeholder="e.g. ₹50,000" value={rfqBudget} onChange={(e) => setRfqBudget(e.target.value)} />
            <SelectField id="rfq-target" label="Supplier (optional)" required={false} placeholder="Open to all BECCI suppliers"
              options={suppliers.map((s) => ({ value: s.id, label: s.name }))} value={rfqTarget} onChange={(e) => setRfqTarget(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rfq-specs" className="t-label-m text-text-primary">Specifications &amp; requirements</label>
            <textarea id="rfq-specs" rows={3} maxLength={1200} value={rfqSpecs} onChange={(e) => setRfqSpecs(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      {/* Dialog: Seller Quote / Reply */}
      <Dialog open={!!quoteFor} onClose={() => setQuoteFor(null)} title={quoteFor ? `Respond to: ${quoteFor.title}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setQuoteFor(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={sendQuote}>{pending ? "Sending…" : "Send quotation"}</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="q-price" label="Quoted price" required={false} placeholder="e.g. ₹48,000 + GST" value={quotePrice} onChange={(e) => setQuotePrice(e.target.value)} />
            <TextField id="q-lead" label="Lead time" required={false} placeholder="e.g. 7 working days" value={quoteLead} onChange={(e) => setQuoteLead(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="q-notes" className="t-label-m text-text-primary">Response &amp; terms</label>
            <textarea id="q-notes" rows={3} maxLength={800} value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
