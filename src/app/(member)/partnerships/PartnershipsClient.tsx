"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, EmptyState, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import { SECTORS } from "@/lib/org";
import { PARTNERSHIP_TYPES, type PartnerReqData } from "@/lib/exchange";
import { closePartnership, createPartnership, decidePartnerRequest, replyPartnership, reportPartnership, sendPartnerRequest } from "./actions";

export type PartnershipRow = {
  id: number;
  memberId: string;
  authorName: string;
  authorBusiness: string;
  title: string;
  description: string;
  category: string;
  location: string;
  status: string;
  partnershipType: string;
  capabilities: string;
  createdAt: string;
  replies: { id: number; fromId: string; fromName: string; fromBusiness: string; body: string; createdAt: string }[];
};

const REQ_TONE: Record<string, "warning" | "success" | "error"> = {
  PENDING: "warning",
  ACCEPTED: "success",
  DECLINED: "error",
};

export function PartnershipsClient({
  meId,
  initialTab,
  rows,
  requests,
}: {
  meId: string;
  initialTab: "discover" | "mine" | "received" | "sent";
  rows: PartnershipRow[];
  requests: (PartnerReqData & { id: number })[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"discover" | "mine" | "received" | "sent">(initialTab);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [locFilter, setLocFilter] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [partnershipType, setPartnershipType] = useState<string>(PARTNERSHIP_TYPES[0]);
  const [category, setCategory] = useState(SECTORS[0]);
  const [location, setLocation] = useState("");
  const [capabilities, setCapabilities] = useState("");
  const [description, setDescription] = useState("");

  const [activeId, setActiveId] = useState<number | null>(null);
  const [interestMsg, setInterestMsg] = useState("");
  const [discussMsg, setDiscussMsg] = useState("");
  const [reportReason, setReportReason] = useState("");
  const [showReport, setShowReport] = useState(false);

  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const activeRow = useMemo(() => rows.find((r) => r.id === activeId) ?? null, [rows, activeId]);
  const received = useMemo(() => requests.filter((r) => r.toId === meId), [requests, meId]);
  const sent = useMemo(() => requests.filter((r) => r.fromId === meId), [requests, meId]);

  const submitCreate = () => start(async () => {
    setErr("");
    const res = await createPartnership({ title, description, partnershipType, capabilities, category, location });
    if ("error" in res && res.error) { setErr(res.error); return; }
    setCreateOpen(false);
    setTitle("");
    setCapabilities("");
    setLocation("");
    setDescription("");
    setToast("Collaboration opportunity published");
    router.refresh();
  });

  const submitInterest = () => {
    if (!activeRow) return;
    start(async () => {
      setErr("");
      const res = await sendPartnerRequest(activeRow.id, interestMsg);
      if ("error" in res && res.error) { setErr(res.error); return; }
      setInterestMsg("");
      setToast("Collaboration request sent");
      router.refresh();
    });
  };

  const submitDiscuss = () => {
    if (!activeRow) return;
    start(async () => {
      setErr("");
      const res = await replyPartnership(activeRow.id, discussMsg);
      if ("error" in res && res.error) { setErr(res.error); return; }
      setDiscussMsg("");
      setToast("Discussion message posted");
      router.refresh();
    });
  };

  const decide = (reqId: number, decision: "ACCEPTED" | "DECLINED") => start(async () => {
    setErr("");
    const res = await decidePartnerRequest(reqId, decision, "");
    if ("error" in res && res.error) { setErr(res.error); return; }
    setToast(`Collaboration request ${decision.toLowerCase()}`);
    router.refresh();
  });

  const closeOpp = (id: number) => start(async () => {
    await closePartnership(id);
    setToast("Opportunity closed");
    router.refresh();
  });

  const submitReport = () => {
    if (!activeRow) return;
    start(async () => {
      await reportPartnership(activeRow.id, reportReason);
      setShowReport(false);
      setReportReason("");
      setToast("Reported to BECCI moderation");
      router.refresh();
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const loc = locFilter.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === "mine" && r.memberId !== meId) return false;
      if (tab === "discover" && r.status !== "approved") return false;
      if (typeFilter && r.partnershipType !== typeFilter) return false;
      if (catFilter && r.category !== catFilter) return false;
      if (loc && !r.location.toLowerCase().includes(loc)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.capabilities.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q)
      );
    });
  }, [rows, tab, meId, typeFilter, catFilter, locFilter, query]);

  return (
    <main className="flex w-full min-w-0 max-w-[1160px] flex-col gap-6 px-4 pb-16 pt-6 lg:px-12 lg:pt-8">
      <PageHeader
        overline="BECCI Biz Connect"
        title="Business Partnerships & Collaboration"
        lead="Discover joint ventures, dealer/distributor networks, supplier alliances, and manufacturing collaborations."
        actions={<Button type="button" iconLeft="plus" onClick={() => { setCreateOpen(true); setErr(""); }}>Publish opportunity</Button>}
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "discover", label: `Discover (${rows.filter((r) => r.status === "approved").length})` },
            { value: "mine", label: `My Opportunities (${rows.filter((r) => r.memberId === meId).length})` },
            { value: "received", label: `Requests Received (${received.length})` },
            { value: "sent", label: `Requests Sent (${sent.length})` },
          ]}
        />
      </div>

      {err && <Alert tone="error" title="Could not complete action">{err}</Alert>}

      {(tab === "discover" || tab === "mine") && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, capabilities..."
              className={inputClass()}
              aria-label="Search partnerships"
            />
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={inputClass()} aria-label="Filter by partnership type">
              <option value="">All partnership types</option>
              {PARTNERSHIP_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={inputClass()} aria-label="Filter by industry">
              <option value="">All industries</option>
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

          {filtered.length === 0 ? (
            <Card>
              <EmptyState icon="users" title="No collaboration opportunities found" action={<Button type="button" onClick={() => setCreateOpen(true)}>Publish opportunity</Button>}>
                Share your partnership goals to connect with distributors, suppliers, and joint venture partners.
              </EmptyState>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filtered.map((r) => {
                const mine = r.memberId === meId;
                return (
                  <Card key={r.id} className="flex min-w-0 flex-col gap-3 break-words p-5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusPill tone="info">{r.partnershipType}</StatusPill>
                      <StatusPill tone="neutral">{r.category}</StatusPill>
                      {r.status !== "approved" && <StatusPill tone="neutral">{r.status}</StatusPill>}
                    </div>
                    <div>
                      <h2 className="t-h4 text-text-primary">{r.title}</h2>
                      <p className="t-caption text-text-secondary">
                        {r.authorName}{r.authorBusiness ? ` · ${r.authorBusiness}` : ""}{r.location ? ` · ${r.location}` : ""}
                      </p>
                    </div>
                    <p className="t-body-s line-clamp-3 text-text-secondary">{r.description}</p>
                    {r.capabilities && (
                      <p className="t-caption text-text-secondary">
                        Required capabilities: <strong className="text-text-primary">{r.capabilities}</strong>
                      </p>
                    )}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                      <span className="t-caption text-text-secondary">{r.replies.length} {r.replies.length === 1 ? "message" : "messages"}</span>
                      <div className="flex flex-wrap gap-2">
                        {mine && r.status === "approved" && (
                          <Button type="button" variant="ghost" disabled={pending} onClick={() => closeOpp(r.id)}>Close</Button>
                        )}
                        <Button type="button" variant="secondary" onClick={() => { setActiveId(r.id); setShowReport(false); setErr(""); }}>
                          {mine ? "View discussions" : "Express interest"}
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {(tab === "received" || tab === "sent") && (
        <div className="space-y-3">
          {(tab === "received" ? received : sent).length === 0 ? (
            <Card>
              <EmptyState icon="users" title={tab === "received" ? "No collaboration requests received yet" : "No collaboration requests sent yet"}>
                {tab === "received" ? "Incoming partner requests will appear here." : "Browse Discover to express interest in a partnership opportunity."}
              </EmptyState>
            </Card>
          ) : (
            (tab === "received" ? received : sent).map((req) => (
              <Card key={req.id} className="flex min-w-0 flex-col gap-3 break-words p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="t-h4 text-text-primary">{req.listingTitle}</span>
                    <StatusPill tone={REQ_TONE[req.status] ?? "warning"}>{req.status}</StatusPill>
                    {req.partnershipType && <StatusPill tone="neutral">{req.partnershipType}</StatusPill>}
                  </div>
                  <p className="t-caption text-text-secondary">
                    {tab === "received" ? `From: ${req.fromName}` : `To: ${req.toName}`} · {new Date(req.createdAt).toLocaleDateString("en-IN")}
                  </p>
                  <p className="t-body-s text-text-primary">{req.message}</p>
                </div>
                {tab === "received" && req.status === "PENDING" && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Button type="button" disabled={pending} onClick={() => decide(req.id, "ACCEPTED")}>Accept</Button>
                    <Button type="button" variant="secondary" disabled={pending} onClick={() => decide(req.id, "DECLINED")}>Decline</Button>
                  </div>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* Publish Collaboration Opportunity Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Publish Collaboration Opportunity"
        actions={
          <div className="flex w-full justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="button" disabled={pending} onClick={submitCreate}>
              {pending ? "Publishing..." : "Publish opportunity"}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField id="pt-title" label="Opportunity title" placeholder="e.g. Regional distributor for packaged foods" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              id="pt-type"
              label="Partnership type"
              value={partnershipType}
              onChange={(e) => setPartnershipType(e.target.value)}
              options={PARTNERSHIP_TYPES.map((t) => ({ value: t, label: t }))}
            />
            <SelectField
              id="pt-cat"
              label="Industry"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={SECTORS.map((s) => ({ value: s, label: s }))}
            />
          </div>
          <TextField id="pt-loc" label="Location / Region" placeholder="e.g. Telangana & Andhra Pradesh" value={location} onChange={(e) => setLocation(e.target.value)} />
          <TextField id="pt-cap" label="Required partner capabilities" placeholder="e.g. Cold-chain warehouse, 20+ retail outlets" value={capabilities} onChange={(e) => setCapabilities(e.target.value)} />
          <div>
            <label htmlFor="pt-desc" className="t-label-m mb-1 block text-text-primary">Collaboration details</label>
            <textarea
              id="pt-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the collaboration scope, territory, or commercial terms..."
              className={`${inputClass()} h-auto py-2`}
            />
          </div>
        </div>
      </Dialog>

      {/* Opportunity Detail, Collaboration Request & Discussion Dialog */}
      <Dialog
        open={Boolean(activeRow)}
        onClose={() => setActiveId(null)}
        title={activeRow?.title ?? "Collaboration"}
        actions={
          activeRow && (
            <div className="flex w-full justify-between">
              {activeRow.memberId !== meId ? (
                <Button type="button" variant="ghost" onClick={() => setShowReport((s) => !s)}>Report listing</Button>
              ) : <span />}
              <Button type="button" variant="ghost" onClick={() => setActiveId(null)}>Close</Button>
            </div>
          )
        }
      >
        {activeRow && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="info">{activeRow.partnershipType}</StatusPill>
              <StatusPill tone="neutral">{activeRow.category}</StatusPill>
              {activeRow.location && <StatusPill tone="neutral">{activeRow.location}</StatusPill>}
            </div>
            <p className="t-body-s whitespace-pre-line text-text-primary">{activeRow.description}</p>
            {activeRow.capabilities && (
              <p className="t-caption text-text-secondary">
                Required capabilities: <strong className="text-text-primary">{activeRow.capabilities}</strong>
              </p>
            )}

            {showReport && (
              <div className="flex flex-col gap-2 rounded-ds-md border border-border-default p-3">
                <TextField id="pt-rep" label="Reason for reporting" placeholder="Spam or inappropriate content" value={reportReason} onChange={(e) => setReportReason(e.target.value)} />
                <Button type="button" variant="secondary" disabled={pending} onClick={submitReport}>Submit report</Button>
              </div>
            )}

            {activeRow.memberId !== meId && activeRow.status === "approved" && (
              <div className="space-y-2 rounded-ds-md border border-border-default p-3">
                <label htmlFor="pt-req-msg" className="t-label-m block text-text-primary">Send collaboration request</label>
                <textarea
                  id="pt-req-msg"
                  rows={2}
                  value={interestMsg}
                  onChange={(e) => setInterestMsg(e.target.value)}
                  placeholder="Introduce your business capabilities and why you'd like to collaborate..."
                  className={`${inputClass()} h-auto py-2`}
                />
                <Button type="button" disabled={pending} onClick={submitInterest}>Send collaboration request</Button>
              </div>
            )}

            <div className="space-y-2 border-t border-border-default pt-3">
              <h3 className="t-label-m text-text-primary">Collaboration Discussion ({activeRow.replies.length})</h3>
              {activeRow.replies.length === 0 ? (
                <p className="t-caption text-text-secondary">No discussion messages yet.</p>
              ) : (
                <div className="max-h-40 space-y-2 overflow-y-auto rounded-ds-md bg-bg-subtle p-3">
                  {activeRow.replies.map((rep) => (
                    <div key={rep.id} className="text-sm">
                      <span className="font-semibold text-text-primary">{rep.fromName}</span>
                      <span className="t-caption text-text-tertiary"> · {new Date(rep.createdAt).toLocaleDateString("en-IN")}</span>
                      <p className="text-text-secondary">{rep.body}</p>
                    </div>
                  ))}
                </div>
              )}
              {activeRow.status === "approved" && (
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <input
                    id="pt-discuss"
                    value={discussMsg}
                    onChange={(e) => setDiscussMsg(e.target.value)}
                    placeholder="Ask a question or post a discussion note..."
                    className={`${inputClass()} flex-1`}
                  />
                  <Button type="button" variant="secondary" disabled={pending} onClick={submitDiscuss}>Post</Button>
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
