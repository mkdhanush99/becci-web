"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Avatar, Button, Card, EmptyState, Icon, PageHeader, SelectField, StatusPill, TextField, inputClass } from "@/design/ui";
import { Dialog, Tabs, Toast } from "@/design/interactive";
import { COMMUNITY_GROUPS, type DirectoryMember } from "@/lib/networking";
import {
  advanceReferral, createCollaboration, postDiscussion, replyCollaboration,
  respondConnection, sendConnectionRequest, sendReferral, toggleCommunity,
} from "./actions";

export type TabKey = "discover" | "connections" | "communities" | "collaborate";
type ConnReq = { id: number; peerId: string; peerName: string; message: string; createdAt: string };
type ConnActive = { id: number; peerId: string; peerName: string; headline: string; place: string; expiresAt: string; contact: { mobile?: string; email?: string } | null };
type Discussion = { id: number; groupId: string; title: string; body: string; authorName: string; createdAt: string };
type Collab = { id: number; kind: string; title: string; category: string; location: string; description: string; authorName: string; isMine: boolean; createdAt: string; replies: { id: number; authorName: string; body: string; createdAt: string }[] };
type RefRow = { id: number; direction: "sent" | "received"; peerId?: string; peerName: string; prospect: string; details: string; status: string; createdAt: string };
type ActivityRow = { id: number; title: string; body: string; createdAt: string };

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function NetworkingClient({
  photos = {}, initialTab, initialGroup, initialQ = "", directory, incoming, sent, connected, myCommunities, discussions, collaborations, referrals, activity,
}: {
  photos?: Record<string, string>; initialTab: TabKey; initialGroup?: string; initialQ?: string; directory: DirectoryMember[];
  incoming: ConnReq[]; sent: ConnReq[]; connected: ConnActive[];
  myCommunities: string[]; discussions: Discussion[]; collaborations: Collab[];
  referrals: RefRow[]; activity: ActivityRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [q, setQ] = useState(initialQ);
  const [roleFilter, setRoleFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [connectTarget, setConnectTarget] = useState<DirectoryMember | null>(null);
  const [connectMsg, setConnectMsg] = useState("");

  // Communities & discussions
  const [joined, setJoined] = useState<string[]>(myCommunities);
  const [activeGroup, setActiveGroup] = useState(
    COMMUNITY_GROUPS.some((g) => g.id === initialGroup) ? initialGroup! : COMMUNITY_GROUPS[0].id,
  );
  const [discOpen, setDiscOpen] = useState(false);
  const [discTitle, setDiscTitle] = useState("");
  const [discBody, setDiscBody] = useState("");

  // Collaborate & Referrals
  const [collabOpen, setCollabOpen] = useState(false);
  const [collabKind, setCollabKind] = useState<"PARTNERSHIP" | "RFQ">("PARTNERSHIP");
  const [collabTitle, setCollabTitle] = useState("");
  const [collabCat, setCollabCat] = useState("");
  const [collabLoc, setCollabLoc] = useState("");
  const [collabDesc, setCollabDesc] = useState("");
  const [replyFor, setReplyFor] = useState<Collab | null>(null);
  const [replyText, setReplyText] = useState("");

  const [refOpen, setRefOpen] = useState(false);
  const [refTo, setRefTo] = useState("");
  const [refProspect, setRefProspect] = useState("");
  const [refContact, setRefContact] = useState("");
  const [refDetails, setRefDetails] = useState("");

  const [err, setErr] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const roles = useMemo(() => [...new Set(directory.flatMap((m) => m.roles))].sort(), [directory]);
  const states = useMemo(() => [...new Set(directory.map((m) => m.state).filter(Boolean))].sort(), [directory]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return directory.filter((m) => {
      if (roleFilter && !m.roles.includes(roleFilter)) return false;
      if (stateFilter && m.state !== stateFilter) return false;
      if (!ql) return true;
      return [m.name, m.headline, m.place, m.businessName ?? "", ...m.categories, ...m.offers, ...m.seeking].join(" ").toLowerCase().includes(ql);
    });
  }, [directory, q, roleFilter, stateFilter]);

  const run = (fn: () => Promise<{ ok?: true; error?: string }>, okMsg: string, onOk?: () => void) => start(async () => {
    setErr("");
    const r = await fn();
    if (r?.error) { setErr(r.error); return; }
    onOk?.();
    setToast(okMsg);
    router.refresh();
  });

  const groupObj = COMMUNITY_GROUPS.find((g) => g.id === activeGroup) ?? COMMUNITY_GROUPS[0];
  const groupDiscussions = discussions.filter((d) => d.groupId === activeGroup);

  return (
    <main className="flex w-full min-w-0 max-w-[1280px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <PageHeader
        title="Connect with BECCI members"
        lead="Discover fellow entrepreneurs, join sector communities, and collaborate on partnerships and referrals."
      />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "discover", label: `Discover (${directory.length})` },
            { value: "connections", label: incoming.length ? `Connections (${incoming.length} new)` : `Connections (${connected.length})` },
            { value: "communities", label: "Communities" },
            { value: "collaborate", label: "Collaborate" },
          ]}
        />
      </div>

      {err && <Alert tone="error" title="Action could not be completed">{err}</Alert>}

      {/* ---- TAB 1: DISCOVER ---- */}
      {tab === "discover" && (
        <section className="flex flex-col gap-5">
          <div className="grid gap-3 md:grid-cols-[1fr_200px_200px]">
            <TextField id="dir-search" label="Search members" filter placeholder="Name, business, skill, sector or city"
              value={q} onChange={(e) => setQ(e.target.value)} />
            <SelectField id="dir-role" label="Role" filter placeholder="All roles" options={roles}
              value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} />
            <SelectField id="dir-state" label="State" filter placeholder="All states" options={states}
              value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} />
          </div>

          {filtered.length === 0 ? (
            <Card>
              <EmptyState icon="users" title="No matching members">
                Try clearing your search or filters to see all BECCI members.
              </EmptyState>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filtered.map((m) => (
                <Card key={m.id} as="article" className="flex flex-col gap-4 p-5">
                  <div className="flex items-start gap-3">
                    <Avatar name={m.name} src={photos[m.id]} size="s" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="t-h4 text-text-primary">{m.name}</h2>
                        {m.status === "ACTIVE" && <StatusPill tone="success">Active</StatusPill>}
                      </div>
                      <p className="t-body-s text-text-secondary">{m.headline}</p>
                      {m.place && <p className="t-caption text-text-tertiary">{m.place}</p>}
                    </div>
                  </div>

                  {m.categories.length > 0 && (
                    <p className="t-caption text-text-secondary">
                      <span className="font-medium text-text-primary">Sectors:</span> {m.categories.join(", ")}
                    </p>
                  )}

                  {(m.offers.length > 0 || m.seeking.length > 0) && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.offers.slice(0, 3).map((o) => (
                        <span key={o} className="t-caption rounded-full bg-bg-accent-soft px-2.5 py-0.5 text-text-accent">Offers: {o}</span>
                      ))}
                      {m.seeking.slice(0, 2).map((s) => (
                        <span key={s} className="t-caption rounded-full bg-bg-muted px-2.5 py-0.5 text-text-secondary">Seeks: {s}</span>
                      ))}
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                    {m.connState === "none" && (
                      <Button type="button" variant="primary" iconLeft="plus" onClick={() => { setConnectTarget(m); setConnectMsg(""); setErr(""); }}>
                        Connect
                      </Button>
                    )}
                    {m.connState === "sent" && <StatusPill tone="info">Request sent</StatusPill>}
                    {m.connState === "incoming" && (
                      <Button type="button" variant="secondary" onClick={() => setTab("connections")}>Review request</Button>
                    )}
                    {m.connState === "connected" && <StatusPill tone="success">Connected</StatusPill>}
                    {m.passportSlug && (
                      <a href={`/p/${m.passportSlug}`} className="t-label-m ml-auto text-text-accent hover:underline">View Passport</a>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ---- TAB 2: CONNECTIONS ---- */}
      {tab === "connections" && (
        <section className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="t-h3 mb-3 text-text-primary">Incoming requests ({incoming.length})</h2>
            {incoming.length === 0 ? (
              <p className="t-body-s text-text-secondary">No pending connection requests.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {incoming.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-4 py-3">
                    <Avatar name={r.peerName} src={photos[r.peerId]} size="s" />
                    <div className="min-w-0 flex-1">
                      <p className="t-body-m-strong text-text-primary">{r.peerName}</p>
                      <p className="t-body-s text-text-secondary">{r.message || "Would like to connect with you on BECCI."}</p>
                      <p className="t-caption text-text-tertiary">Sent {fmtDate(r.createdAt)}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" disabled={pending} onClick={() => run(() => respondConnection(r.id, "approved"), "Connection approved")}>Accept</Button>
                      <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => respondConnection(r.id, "rejected"), "Request declined")}>Decline</Button>
                      <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => respondConnection(r.id, "blocked"), "Member blocked. They cannot send you another request.")}>Block</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="t-h3 mb-3 text-text-primary">Your connections ({connected.length})</h2>
            {connected.length === 0 ? (
              <p className="t-body-s text-text-secondary">No active connections yet. Discover members to send a connection request.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {connected.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-4 py-3">
                    <Avatar name={c.peerName} src={photos[c.peerId]} size="s" />
                    <div className="min-w-0 flex-1">
                      <p className="t-body-m-strong text-text-primary">{c.peerName}</p>
                      <p className="t-body-s text-text-secondary">{[c.headline, c.place].filter(Boolean).join(" · ")}</p>
                      {c.contact && (c.contact.mobile || c.contact.email) && (
                        <p className="t-caption text-text-accent">{[c.contact.mobile, c.contact.email].filter(Boolean).join(" · ")}</p>
                      )}
                      <p className="t-caption text-text-tertiary">Active until {fmtDate(c.expiresAt)}</p>
                    </div>
                    <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => respondConnection(c.id, "revoked"), "Connection removed")}>
                      Disconnect
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {sent.length > 0 && (
            <Card className="p-5">
              <h2 className="t-h3 mb-3 text-text-primary">Sent requests ({sent.length})</h2>
              <ul className="divide-y divide-border-subtle">
                {sent.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="t-body-m-strong text-text-primary">{r.peerName}</p>
                      <p className="t-caption text-text-tertiary">Sent {fmtDate(r.createdAt)}</p>
                    </div>
                    <StatusPill tone="info">Awaiting response</StatusPill>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      )}

      {/* ---- TAB 3: COMMUNITIES & DISCUSSIONS ---- */}
      {tab === "communities" && (
        <section className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <div className="flex flex-col gap-3">
            <h2 className="t-h3 text-text-primary">Communities & groups</h2>
            {COMMUNITY_GROUPS.map((g) => {
              const isJoined = joined.includes(g.id);
              const selected = activeGroup === g.id;
              return (
                <Card key={g.id} className={`flex flex-col gap-2 p-4 ${selected ? "border-2 border-action-primary bg-bg-accent-soft" : ""}`}>
                  <div className="flex items-start justify-between gap-2">
                    <button type="button" onClick={() => setActiveGroup(g.id)} className="flex flex-1 items-center gap-2 text-left">
                      <Icon name={g.icon} size={18} className="text-text-accent" />
                      <span className="t-body-m-strong text-text-primary">{g.name}</span>
                    </button>
                    <button type="button" disabled={pending}
                      onClick={() => start(async () => {
                        const r = await toggleCommunity(g.id);
                        if (r?.communities) setJoined(r.communities);
                        setToast(r?.joined ? `Joined ${g.name}` : `Left ${g.name}`);
                      })}
                      className="t-label-s rounded-full border border-border-strong bg-bg-surface px-3 py-1 text-text-accent hover:bg-bg-subtle">
                      {isJoined ? "Joined" : "Join"}
                    </button>
                  </div>
                  <p className="t-caption text-text-secondary">{g.description}</p>
                </Card>
              );
            })}
          </div>

          <Card className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <p className="t-overline text-text-tertiary">Group discussion</p>
                <h2 className="t-h3 text-text-primary">{groupObj.name}</h2>
              </div>
              <Button type="button" iconLeft="plus" onClick={() => { setDiscOpen(true); setDiscTitle(""); setDiscBody(""); setErr(""); }}>
                Start discussion
              </Button>
            </div>

            {groupDiscussions.length === 0 ? (
              <EmptyState icon="message" title="No discussions yet"
                action={<Button type="button" variant="secondary" onClick={() => setDiscOpen(true)}>Start the first thread</Button>}>
                Ask a question, share a supplier lead, or discuss sector updates with members in {groupObj.name}.
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {groupDiscussions.map((d) => (
                  <li key={d.id} className="flex flex-col gap-1.5 py-4">
                    <h3 className="t-h4 text-text-primary">{d.title}</h3>
                    <p className="t-body-s text-text-secondary whitespace-pre-line">{d.body}</p>
                    <p className="t-caption text-text-tertiary">Posted by {d.authorName} · {fmtDate(d.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}

      {/* ---- TAB 4: COLLABORATE & ACTIVITY ---- */}
      {tab === "collaborate" && (
        <section className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-6">
            <Card className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="t-h3 text-text-primary">Member collaboration & RFQs</h2>
                  <p className="t-body-s text-text-secondary">Find joint-venture partners, suppliers, or sub-contractors.</p>
                </div>
                <Button type="button" iconLeft="plus" onClick={() => { setCollabOpen(true); setErr(""); }}>Post opportunity</Button>
              </div>
              {collaborations.length === 0 ? (
                <EmptyState icon="briefcase" title="No collaboration posts yet">Post a partnership or a price-quote request for fellow BECCI members.</EmptyState>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {collaborations.map((c) => (
                    <li key={c.id} className="flex flex-col gap-2 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={c.kind === "RFQ" ? "warning" : "info"}>{c.kind === "RFQ" ? "Quote request" : c.kind === "PARTNERSHIP" ? "Partnership" : c.kind}</StatusPill>
                        <h3 className="t-h4 text-text-primary">{c.title}</h3>
                      </div>
                      <p className="t-body-s text-text-secondary">{c.description}</p>
                      <p className="t-caption text-text-tertiary">By {c.authorName} · {c.category}{c.location ? ` · ${c.location}` : ""} · {fmtDate(c.createdAt)}</p>
                      {c.replies.length > 0 && (
                        <div className="mt-2 rounded-ds-md bg-bg-subtle p-3">
                          {c.replies.map((rp) => (
                            <p key={rp.id} className="t-caption text-text-secondary"><span className="font-medium text-text-primary">{rp.authorName}:</span> {rp.body}</p>
                          ))}
                        </div>
                      )}
                      <div>
                        <button type="button" onClick={() => { setReplyFor(c); setReplyText(""); setErr(""); }} className="t-label-s text-text-accent hover:underline">
                          Reply ({c.replies.length})
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="t-h3 text-text-primary">Business referrals</h2>
                  <p className="t-body-s text-text-secondary">Introduce external customers to fellow BECCI members.</p>
                </div>
                <Button type="button" variant="secondary" iconLeft="plus" onClick={() => { setRefOpen(true); setErr(""); }} disabled={directory.length === 0}>
                  Send referral
                </Button>
              </div>
              {referrals.length === 0 ? (
                <p className="t-body-s text-text-secondary">No referrals sent or received yet.</p>
              ) : (
                <ul className="divide-y divide-border-subtle">
                  {referrals.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="t-body-m-strong text-text-primary">{r.prospect} <span className="t-caption font-normal text-text-secondary">({r.direction === "sent" ? `to ${r.peerName}` : `from ${r.peerName}`})</span></p>
                        <p className="t-caption text-text-secondary">{r.details}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill tone={r.status === "WON" ? "success" : "neutral"}>{r.status}</StatusPill>
                        {r.direction === "received" && r.status === "SUBMITTED" && (
                          <Button type="button" variant="secondary" disabled={pending} onClick={() => run(() => advanceReferral(r.id, "ACKNOWLEDGED"), "Referral acknowledged")}>
                            Acknowledge
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="h-fit p-5">
            <h2 className="t-h3 mb-3 text-text-primary">Networking activity</h2>
            {activity.length === 0 ? (
              <p className="t-body-s text-text-secondary">Recent connection requests, replies and referrals will appear here.</p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {activity.map((a) => (
                  <li key={a.id} className="py-2.5">
                    <p className="t-body-s font-medium text-text-primary">{a.title}</p>
                    {a.body && <p className="t-caption text-text-secondary">{a.body}</p>}
                    <p className="t-caption text-text-tertiary">{fmtDate(a.createdAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      )}

      {/* Dialog: Connect */}
      <Dialog open={!!connectTarget} onClose={() => setConnectTarget(null)} title={connectTarget ? `Connect with ${connectTarget.name}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setConnectTarget(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => connectTarget && run(() => sendConnectionRequest(connectTarget.id, connectMsg), "Connection request sent", () => setConnectTarget(null))}>
            {pending ? "Sending…" : "Send request"}
          </Button>
        </>}>
        <div className="flex flex-col gap-3">
          <p className="t-body-s text-text-secondary">Add a short note introducing yourself or how you&apos;d like to collaborate.</p>
          <textarea rows={3} maxLength={300} value={connectMsg} onChange={(e) => setConnectMsg(e.target.value)}
            placeholder="e.g. Looking for packaging suppliers in Telangana" className={inputClass(false)} />
        </div>
      </Dialog>

      {/* Dialog: Start discussion */}
      <Dialog open={discOpen} onClose={() => setDiscOpen(false)} title={`New discussion in ${groupObj.name}`}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setDiscOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => run(() => postDiscussion(activeGroup, discTitle, discBody), "Discussion posted", () => setDiscOpen(false))}>
            {pending ? "Posting…" : "Post discussion"}
          </Button>
        </>}>
        <div className="flex flex-col gap-3">
          <TextField id="disc-title" label="Topic" value={discTitle} onChange={(e) => setDiscTitle(e.target.value)} maxLength={120} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="disc-body" className="t-label-m text-text-primary">Message</label>
            <textarea id="disc-body" rows={4} maxLength={1000} value={discBody} onChange={(e) => setDiscBody(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      {/* Dialog: Post collaboration */}
      <Dialog open={collabOpen} onClose={() => setCollabOpen(false)} title="Post a partnership or quote request"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setCollabOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => run(() => createCollaboration({ kind: collabKind, title: collabTitle, category: collabCat, location: collabLoc, description: collabDesc }), "Collaboration posted", () => setCollabOpen(false))}>
            {pending ? "Posting…" : "Publish"}
          </Button>
        </>}>
        <div className="flex flex-col gap-3">
          <SelectField id="collab-kind" label="Type" options={[{ value: "PARTNERSHIP", label: "Partnership / Joint venture" }, { value: "RFQ", label: "Request for a price quote" }]}
            value={collabKind} onChange={(e) => setCollabKind(e.target.value as "PARTNERSHIP" | "RFQ")} />
          <TextField id="collab-title" label="Title" value={collabTitle} onChange={(e) => setCollabTitle(e.target.value)} maxLength={120} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="collab-cat" label="Sector" required={false} value={collabCat} onChange={(e) => setCollabCat(e.target.value)} />
            <TextField id="collab-loc" label="Location" required={false} value={collabLoc} onChange={(e) => setCollabLoc(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="collab-desc" className="t-label-m text-text-primary">Details</label>
            <textarea id="collab-desc" rows={3} maxLength={1200} value={collabDesc} onChange={(e) => setCollabDesc(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      {/* Dialog: Reply collaboration */}
      <Dialog open={!!replyFor} onClose={() => setReplyFor(null)} title={replyFor ? `Reply to ${replyFor.title}` : ""}
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setReplyFor(null)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => replyFor && run(() => replyCollaboration(replyFor.id, replyText), "Reply sent", () => setReplyFor(null))}>
            {pending ? "Sending…" : "Send reply"}
          </Button>
        </>}>
        <textarea rows={3} maxLength={600} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder="Write your response…" className={inputClass(false)} />
      </Dialog>

      {/* Dialog: Send referral */}
      <Dialog open={refOpen} onClose={() => setRefOpen(false)} title="Send a business referral"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setRefOpen(false)}>Cancel</Button>
          <Button type="button" disabled={pending} onClick={() => run(() => sendReferral({ toId: refTo, prospect: refProspect, prospectContact: refContact, details: refDetails }), "Referral sent", () => setRefOpen(false))}>
            {pending ? "Sending…" : "Send referral"}
          </Button>
        </>}>
        <div className="flex flex-col gap-3">
          <SelectField id="ref-to" label="Refer to member" placeholder="Select member" options={directory.map((m) => ({ value: m.id, label: m.businessName ? `${m.name} — ${m.businessName}` : m.name }))}
            value={refTo} onChange={(e) => setRefTo(e.target.value)} />
          <TextField id="ref-prospect" label="Prospect or company" value={refProspect} onChange={(e) => setRefProspect(e.target.value)} />
          <TextField id="ref-contact" label="Prospect contact" required={false} value={refContact} onChange={(e) => setRefContact(e.target.value)} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ref-details" className="t-label-m text-text-primary">What do they need?</label>
            <textarea id="ref-details" rows={3} maxLength={800} value={refDetails} onChange={(e) => setRefDetails(e.target.value)} className={inputClass(false)} />
          </div>
        </div>
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </main>
  );
}
