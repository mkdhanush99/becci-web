"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, TextField, inputClass } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import type { MarketListing } from "@/lib/marketplace";
import { reportMarketItem, sendMarketEnquiry, toggleSaveMarketItem } from "../../actions";

export function ItemDetailClient({ item, initialSaved, isOwner }: { item: MarketListing; initialSaved: boolean; isOwner: boolean }) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [enqOpen, setEnqOpen] = useState(false);
  const [qty, setQty] = useState("");
  const [loc, setLoc] = useState("");
  const [date, setDate] = useState("");
  const [msg, setMsg] = useState("");

  const [repOpen, setRepOpen] = useState(false);
  const [repReason, setRepReason] = useState("");
  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submitEnquiry = () => start(async () => {
    setErr("");
    const r = await sendMarketEnquiry({ itemId: item.id, quantity: qty, deliveryLocation: loc, expectedDate: date, message: msg });
    if ("error" in r && r.error) { setErr(r.error); return; }
    setEnqOpen(false);
    setMsg("");
    setToast("Enquiry sent to supplier");
    router.refresh();
  });

  const submitReport = () => start(async () => {
    setErr("");
    const r = await reportMarketItem(item.id, repReason);
    if ("error" in r && r.error) { setErr(r.error); return; }
    setRepOpen(false);
    setRepReason("");
    setToast("Listing reported for BECCI review");
  });

  return (
    <div className="flex flex-col gap-3 border-t border-border-subtle pt-4">
      {err && <Alert tone="error" title="Could not complete">{err}</Alert>}
      <div className="flex flex-wrap items-center gap-3">
        {!isOwner && (
          <Button type="button" onClick={() => { setEnqOpen(true); setErr(""); }}>Send enquiry / request quote</Button>
        )}
        <Button type="button" variant="secondary" disabled={pending} onClick={() => start(async () => {
          const r = await toggleSaveMarketItem(item.id);
          if ("saved" in r) setSaved(!!r.saved);
          setToast(r && "saved" in r && r.saved ? "Saved listing" : "Removed from saved");
          router.refresh();
        })}>
          {saved ? "Saved" : "Save"}
        </Button>
        {item.passportSlug && (
          <a href={`/p/${item.passportSlug}`} className="t-label-m text-text-accent hover:underline">Supplier Passport</a>
        )}
        {!isOwner && (
          <button type="button" onClick={() => { setRepOpen(true); setErr(""); }} className="t-caption ml-auto text-text-tertiary hover:text-status-error hover:underline">
            Report listing
          </button>
        )}
      </div>
      <p className="t-caption text-text-secondary">
        Supplier phone and email are kept private until you connect or they respond to your enquiry.
      </p>

      <Dialog open={enqOpen} onClose={() => setEnqOpen(false)} title={`Enquire: ${item.name}`}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setEnqOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={submitEnquiry}>{pending ? "Sending…" : "Send enquiry"}</Button>
        </>}>
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="enq-qty" label="Quantity (optional)" required={false} placeholder="e.g. 500 units" value={qty} onChange={(e) => setQty(e.target.value)} />
            <TextField id="enq-date" type="date" label="Expected date" required={false} value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <TextField id="enq-loc" label="Delivery location" required={false} placeholder="City / District" value={loc} onChange={(e) => setLoc(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="enq-msg" className="t-label-m text-text-primary">Your requirement</label>
            <textarea id="enq-msg" rows={3} maxLength={1000} value={msg} onChange={(e) => setMsg(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      <Dialog open={repOpen} onClose={() => setRepOpen(false)} title="Report this listing" tone="destructive"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setRepOpen(false)}>Cancel</Button>
          <Button type="button" variant="danger" disabled={pending} onClick={submitReport}>Submit report</Button>
        </>}>
        <textarea rows={3} maxLength={300} value={repReason} onChange={(e) => setRepReason(e.target.value)}
          placeholder="Describe why this listing is inappropriate or misleading…" className={inputClass(false)} />
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
