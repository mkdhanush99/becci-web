"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import { SECTORS } from "@/lib/org";
import { REQ_STATUSES, type ReqMode, type ReqStatus } from "@/lib/exchange";
import { createRequirement, editRequirement, reportRequirement, respondRequirement, updateRequirementStatus } from "./actions";

export type RequirementReplyRow = {
  id: number;
  fromId: string;
  fromName: string;
  fromBusiness: string;
  body: string;
  createdAt: string;
};

export type RequirementRow = {
  id: number;
  memberId: string;
  authorName: string;
  authorBusiness: string;
  title: string;
  description: string;
  category: string;
  location: string;
  quantity: string;
  budget: string;
  status: string;
  modNote: string;
  productOrService: ReqMode;
  expectedDate: string;
  reqStatus: ReqStatus;
  createdAt: string;
  replies: RequirementReplyRow[];
};

const REQ_TONE: Record<ReqStatus, "info" | "warning" | "success" | "neutral"> = {
  OPEN: "info",
  IN_PROGRESS: "warning",
  FULFILLED: "success",
  CLOSED: "neutral",
};

export function RequirementsClient({
  meId,
  initialTab,
  initialQ = "",
  rows,
}: {
  meId: string;
  initialTab: "browse" | "mine" | "responding";
  initialQ?: string;
  rows: RequirementRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"browse" | "mine" | "responding">(initialTab);
  const [query, setQuery] = useState(initialQ);
  const [catFilter, setCatFilter] = useState("");
  const [locFilter, setLocFilter] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(SECTORS[0]);
  const [productOrService, setProductOrService] = useState<ReqMode>("Product");
  const [quantity, setQuantity] = useState("");
  const [location, setLocation] = useState("");
  const [budget, setBudget] = useState("");
  const [expectedDate, setExpectedDate] = useState("");

  const [activeId, setActiveId] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [showReport, setShowReport] = useState(false);

  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const activeRow = useMemo(() => rows.find((r) => r.id === activeId) ?? null, [rows, activeId]);

  const openCreate = () => {
    setEditId(null);
    setTitle("");
    setDescription("");
    setCategory(SECTORS[0]);
    setProductOrService("Product");
    setQuantity("");
    setLocation("");
    setBudget("");
    setExpectedDate("");
    setErr("");
    setFormOpen(true);
  };

  // "?new=1" (dashboard quick actions, the Create menu) opens the form straight away, once.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.get("new") !== "1") return;
    u.searchParams.delete("new");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    openCreate();
     
  }, []);

  const openEdit = (r: RequirementRow) => {
    setEditId(r.id);
    setTitle(r.title);
    setDescription(r.description);
    setCategory(SECTORS.includes(r.category) ? r.category : "Other");
    setProductOrService(r.productOrService);
    setQuantity(r.quantity);
    setLocation(r.location);
    setBudget(r.budget);
    setExpectedDate(r.expectedDate);
    setErr("");
    setFormOpen(true);
  };

  const submitForm = () => start(async () => {
    setErr("");
    const payload = { title, description, category, productOrService, quantity, location, budget, expectedDate };
    const res = editId ? await editRequirement(editId, payload) : await createRequirement(payload);
    if ("error" in res && res.error) { setErr(res.error); return; }
    setFormOpen(false);
    setToast(editId ? "Requirement updated" : "Requirement published");
    router.refresh();
  });

  const changeStatus = (id: number, status: ReqStatus) => start(async () => {
    setErr("");
    const res = await updateRequirementStatus(id, status);
    if ("error" in res && res.error) { setErr(res.error); return; }
    setToast(`Status updated to ${status}`);
    router.refresh();
  });

  const sendReply = () => {
    if (!activeRow) return;
    start(async () => {
      setErr("");
      const res = await respondRequirement(activeRow.id, replyBody);
      if ("error" in res && res.error) { setErr(res.error); return; }
      setReplyBody("");
      setToast("Response sent");
      router.refresh();
    });
  };

  const submitReport = () => {
    if (!activeRow) return;
    start(async () => {
      await reportRequirement(activeRow.id, reportReason);
      setShowReport(false);
      setReportReason("");
      setToast("Reported. BECCI will review it.");
      router.refresh();
    });
  };

  const myCount = rows.filter((r) => r.memberId === meId).length;
  const respondingCount = rows.filter((r) => r.memberId !== meId && r.replies.some((rep) => rep.fromId === meId)).length;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const loc = locFilter.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === "mine" && r.memberId !== meId) return false;
      if (tab === "responding" && !(r.memberId !== meId && r.replies.some((rep) => rep.fromId === meId))) return false;
      if (tab === "browse" && r.status !== "approved") return false;
      if (catFilter && r.category !== catFilter) return false;
      if (loc && !r.location.toLowerCase().includes(loc)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.quantity.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q)
      );
    });
  }, [rows, tab, meId, catFilter, locFilter, query]);

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Business Requirements Exchange"
        lead="Publish sourcing or service requirements, discover active member needs, and respond directly."
        actions={<Button type="button" iconLeft="plus" onClick={openCreate}>Post requirement</Button>}
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "browse", label: `Browse (${rows.filter((r) => r.status === "approved").length})` },
            { value: "mine", label: `My Requirements (${myCount})` },
            { value: "responding", label: `Responding To (${respondingCount})` },
          ]}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, specs, or member..."
          className={inputClass()}
          aria-label="Search requirements"
        />
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className={inputClass()}
          aria-label="Filter by category"
        >
          <option value="">All industries / categories</option>
          {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <input
          type="text"
          value={locFilter}
          onChange={(e) => setLocFilter(e.target.value)}
          placeholder="Filter by location..."
          className={inputClass()}
          aria-label="Filter by location"
        />
      </div>

      {err && <Alert tone="error" title="Could not update requirement">{err}</Alert>}

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon="briefcase"
            title="No requirements found"
            action={tab !== "responding" ? <Button type="button" onClick={openCreate}>Post a requirement</Button> : undefined}
          >
            Publish a product or service requirement so fellow BECCI members can submit offers.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((r) => {
            const mine = r.memberId === meId;
            return (
              <Card key={r.id} className="flex min-w-0 flex-col gap-3 break-words p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill tone={REQ_TONE[r.reqStatus]}>{r.reqStatus.replace("_", " ")}</StatusPill>
                  <StatusPill tone="neutral">{r.productOrService}</StatusPill>
                  <StatusPill tone="neutral">{r.category}</StatusPill>
                  {r.status === "rejected" && <StatusPill tone="error">Removed by admin</StatusPill>}
                </div>
                <div>
                  <h2 className="t-h4 text-text-primary">{r.title}</h2>
                  <p className="t-caption text-text-secondary">
                    {r.authorName}{r.authorBusiness ? ` · ${r.authorBusiness}` : ""}{r.location ? ` · ${r.location}` : ""}
                  </p>
                </div>
                <p className="t-body-s line-clamp-3 text-text-secondary">{r.description}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
                  {r.quantity && <span>Specs/Qty: <strong className="text-text-primary">{r.quantity}</strong></span>}
                  {r.budget && <span>Budget: <strong className="text-text-primary">{r.budget}</strong></span>}
                  {r.expectedDate && <span>Target date: <strong className="text-text-primary">{r.expectedDate}</strong></span>}
                </div>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                  <span className="t-caption text-text-secondary">{r.replies.length} {r.replies.length === 1 ? "response" : "responses"}</span>
                  <div className="flex flex-wrap gap-2">
                    {mine && (
                      <Button type="button" variant="ghost" onClick={() => openEdit(r)}>Edit</Button>
                    )}
                    <Button type="button" variant="secondary" onClick={() => { setActiveId(r.id); setShowReport(false); setErr(""); }}>
                      {mine ? "View responses" : "View & respond"}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Requirement Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editId ? "Edit Business Requirement" : "Post Business Requirement"}
        actions={
          <div className="flex w-full justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="button" disabled={pending} onClick={submitForm}>
              {pending ? "Saving..." : editId ? "Save changes" : "Publish requirement"}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField id="rq-title" label="Requirement title" placeholder="e.g. Corrugated packaging boxes (5,000 units)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              id="rq-mode"
              label="Type"
              value={productOrService}
              onChange={(e) => setProductOrService(e.target.value as ReqMode)}
              options={[{ value: "Product", label: "Product required" }, { value: "Service", label: "Service required" }]}
            />
            <SelectField
              id="rq-cat"
              label="Category / Industry"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={SECTORS.map((s) => ({ value: s, label: s }))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="rq-qty" label="Quantity / Specifications" placeholder="e.g. 5-ply, 5000 pcs/month" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            <TextField id="rq-loc" label="Location" placeholder="e.g. Hyderabad, Telangana" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="rq-budget" label="Estimated budget (optional)" placeholder="e.g. ₹1.5L – ₹2L" value={budget} onChange={(e) => setBudget(e.target.value)} />
            <TextField id="rq-date" label="Expected delivery date" type="date" value={expectedDate} onChange={(e) => setExpectedDate(e.target.value)} />
          </div>
          <div>
            <label htmlFor="rq-desc" className="t-label-m mb-1 block text-text-primary">Detailed description</label>
            <textarea
              id="rq-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe quality standards, delivery terms, or technical requirements..."
              className={`${inputClass()} h-auto py-2`}
            />
          </div>
        </div>
      </Dialog>

      {/* Requirement Detail & Responses Dialog */}
      <Dialog
        open={Boolean(activeRow)}
        onClose={() => setActiveId(null)}
        title={activeRow?.title ?? "Requirement"}
        actions={
          activeRow && (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              {activeRow.memberId !== meId ? (
                <Button type="button" variant="ghost" onClick={() => setShowReport((s) => !s)}>Report listing</Button>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {REQ_STATUSES.map((st) => (
                    <Button
                      key={st}
                      type="button"
                      variant={activeRow.reqStatus === st ? "primary" : "secondary"}
                      disabled={pending || activeRow.reqStatus === st}
                      onClick={() => changeStatus(activeRow.id, st)}
                    >
                      {st.replace("_", " ")}
                    </Button>
                  ))}
                </div>
              )}
              <Button type="button" variant="ghost" onClick={() => setActiveId(null)}>Close</Button>
            </div>
          )
        }
      >
        {activeRow && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone={REQ_TONE[activeRow.reqStatus]}>{activeRow.reqStatus.replace("_", " ")}</StatusPill>
              <StatusPill tone="neutral">{activeRow.productOrService}</StatusPill>
              <StatusPill tone="neutral">{activeRow.category}</StatusPill>
            </div>
            <p className="t-body-s whitespace-pre-line text-text-primary">{activeRow.description}</p>
            <div className="grid gap-1 text-xs text-text-secondary sm:grid-cols-2">
              {activeRow.location && <span>Location: <strong className="text-text-primary">{activeRow.location}</strong></span>}
              {activeRow.quantity && <span>Specs/Qty: <strong className="text-text-primary">{activeRow.quantity}</strong></span>}
              {activeRow.budget && <span>Budget: <strong className="text-text-primary">{activeRow.budget}</strong></span>}
              {activeRow.expectedDate && <span>Expected by: <strong className="text-text-primary">{activeRow.expectedDate}</strong></span>}
            </div>

            {showReport && (
              <div className="flex flex-col gap-2 rounded-ds-md border border-border-default p-3">
                <TextField id="rq-rep" label="Reason for reporting" placeholder="Spam, inaccurate details, or inappropriate content" value={reportReason} onChange={(e) => setReportReason(e.target.value)} />
                <Button type="button" variant="secondary" disabled={pending} onClick={submitReport}>Submit report</Button>
              </div>
            )}

            <div className="space-y-2 border-t border-border-default pt-3">
              <h3 className="t-label-m text-text-primary">Responses &amp; Activity ({activeRow.replies.length})</h3>
              {activeRow.replies.length === 0 ? (
                <p className="t-caption text-text-secondary">No responses yet.</p>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto rounded-ds-md bg-bg-subtle p-3">
                  {activeRow.replies.map((rep) => (
                    <div key={rep.id} className="text-sm">
                      <span className="font-semibold text-text-primary">{rep.fromName}</span>
                      {rep.fromBusiness && <span className="t-caption text-text-secondary"> ({rep.fromBusiness})</span>}
                      <span className="t-caption text-text-tertiary"> · {new Date(rep.createdAt).toLocaleDateString("en-IN")}</span>
                      <p className="text-text-secondary">{rep.body}</p>
                    </div>
                  ))}
                </div>
              )}

              {activeRow.status === "approved" && (
                <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                  <input
                    id="rq-reply"
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Share your offer, pricing, or lead time..."
                    className={`${inputClass()} flex-1`}
                  />
                  <Button type="button" disabled={pending} onClick={sendReply}>Send response</Button>
                </div>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
