// Figma Q2 + Q3 · Enquiry inbox with detail and reply (21:457 desktop; 39:1394 list, 21:832 empty, 21:896 detail on mobile).
import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { primaryBusiness } from "@/lib/business-server";
import { ENQ_STATUSES, ENQ_TYPES, ownEnquiry, type EnqStatus, type EnqType } from "@/lib/enquiries";
import { ago, when } from "@/lib/format";
import { EmptyState, Icon, StatusPill, cx, type Tone } from "@/design/ui";
import { ReplyForm } from "./ReplyForm";
import { replyAction, statusAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Enquiries · BECCI Digital Passport" };

const TONE: Record<string, Tone> = { new: "info", viewed: "neutral", responded: "success", closed: "neutral", spam: "error" };
const FILTERS: [string, string][] = [["", "All"], ["new", "New"], ["responded", "Responded"], ["closed", "Closed"], ["spam", "Spam"]];

export default async function EnquiriesPage({ searchParams }: { searchParams: Promise<{ status?: string; id?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  const status = FILTERS.some(([k]) => k === sp.status) ? sp.status! : "";
  // "All" hides spam; the Spam filter shows it.
  const where = { toId: me.id, ...(status ? { status } : { status: { not: "spam" } }) };
  const [list, counts] = await Promise.all([
    db.passportEnquiry.findMany({ where, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, name: true, business: true, subject: true, type: true, status: true, createdAt: true } }),
    db.passportEnquiry.groupBy({ by: ["status"], where: { toId: me.id }, _count: true }),
  ]);
  const n = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const all = counts.reduce((a, c) => a + (c.status === "spam" ? 0 : c._count), 0);
  const label = (k: string) => (k === "" ? `All (${all})` : k === "new" ? `New (${n("new")})` : k === "spam" ? `Spam (${n("spam")})` : ENQ_STATUSES[k as EnqStatus]);
  const sel = sp.id ? await ownEnquiry(sp.id, me.id) : null;
  const biz = sel ? await primaryBusiness(me.id) : null;
  const href = (patch: Record<string, string>) => `/enquiries?${new URLSearchParams(Object.entries({ status, ...(sel ? { id: sel.id } : {}), ...patch }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <main className="grid min-h-[calc(100vh-64px)] grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)]">
      {/* Q2 list */}
      <section aria-labelledby="enq-title" className={cx("flex flex-col border-border-default lg:border-r", sel && "max-lg:hidden")}>
        <div className="flex flex-col gap-4 px-4 pb-4 pt-6 lg:px-6">
          <h1 id="enq-title" className="t-h1 text-text-primary">Enquiries</h1>
          <nav aria-label="Filter enquiries" className="flex flex-wrap gap-2">
            {FILTERS.map(([k]) => (
              <Link key={k || "all"} href={`/enquiries${k ? `?status=${k}` : ""}`} aria-current={status === k ? "page" : undefined}
                className={cx("t-label-m flex min-h-10 items-center gap-1.5 rounded-full border px-4", status === k ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default bg-bg-surface text-text-primary hover:border-border-strong")}>
                {status === k && <Icon name="check" size={16} />}{label(k)}
              </Link>
            ))}
          </nav>
        </div>
        {list.length ? (
          <ul className="flex flex-col border-t border-border-default">
            {list.map((e) => (
              <li key={e.id}>
                <Link href={href({ id: e.id })} aria-current={sel?.id === e.id ? "true" : undefined}
                  className={cx("flex flex-col gap-1 border-b border-border-subtle px-4 py-4 hover:bg-bg-subtle lg:px-6", sel?.id === e.id && "border-l-[3px] border-l-action-primary bg-bg-accent-soft pl-[13px] lg:pl-[21px]")}>
                  <span className="flex items-baseline justify-between gap-3"><span className={cx("t-body-m truncate text-text-primary", e.status === "new" && "font-semibold")}>{e.name}{e.business ? ` · ${e.business}` : ""}</span><span className="t-caption shrink-0 text-text-secondary">{ago(e.createdAt)}</span></span>
                  <span className="t-body-s truncate text-text-secondary">{e.subject}</span>
                  <span className="flex items-center gap-2"><StatusPill tone={TONE[e.status]}>{ENQ_STATUSES[e.status as EnqStatus] ?? e.status}</StatusPill><span className="t-caption text-text-secondary">{ENQ_TYPES[e.type as EnqType] ?? e.type}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-4 lg:px-6"><EmptyState icon="message" title={status ? `No ${ENQ_STATUSES[status as EnqStatus].toLowerCase()} enquiries` : "No enquiries yet"}>
            {status ? "Nothing in this filter." : "When someone writes to you from your Passport, it appears here. Share your Passport link to get enquiries."}
          </EmptyState></div>
        )}
        <p className="t-caption mt-auto px-4 py-4 text-text-secondary lg:px-6">
          Marketplace enquiries and quotations are in <Link href="/marketplace?tab=enquiries" className="text-text-accent hover:underline">Marketplace</Link>.
        </p>
      </section>

      {/* Q3 detail */}
      <section aria-label="Enquiry" className={cx("flex flex-col gap-5 bg-bg-page px-4 py-6 lg:px-10", !sel && "max-lg:hidden")}>
        {!sel ? (
          <div className="flex flex-1 items-center justify-center"><p className="t-body-m text-text-secondary">{sp.id ? "This enquiry is not in your inbox." : "Choose an enquiry to read it."}</p></div>
        ) : (
          <>
            <Link href={`/enquiries${status ? `?status=${status}` : ""}`} className="t-label-m flex min-h-11 w-fit items-center gap-1 text-text-secondary lg:hidden"><Icon name="arrow-left" size={18} />Enquiries</Link>
            <header className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0">
                <h2 className="t-h2 break-words text-text-primary">{sel.subject}</h2>
                <p className="t-body-s mt-1 text-text-secondary">From {sel.name}{sel.business ? ` · ${sel.business}` : ""} · received {when(sel.createdAt)}{sel.about ? ` · about “${sel.about}”` : ""} · {sel.ref}</p>
                <div className="mt-2 flex items-center gap-2"><StatusPill tone={TONE[sel.status]}>{ENQ_STATUSES[sel.status as EnqStatus]}</StatusPill><span className="t-caption text-text-secondary">{ENQ_TYPES[sel.type as EnqType]}</span></div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {sel.status !== "closed" && sel.status !== "spam" && <form action={statusAction.bind(null, sel.id, "closed")}><button className="t-label-m min-h-11 rounded-ds-md border border-border-strong bg-bg-surface px-4 hover:bg-bg-muted">Mark closed</button></form>}
                {(sel.status === "closed" || sel.status === "spam") && <form action={statusAction.bind(null, sel.id, "viewed")}><button className="t-label-m min-h-11 rounded-ds-md border border-border-strong bg-bg-surface px-4 hover:bg-bg-muted">{sel.status === "spam" ? "Not spam" : "Reopen"}</button></form>}
              </div>
            </header>
            <article className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
              <p className="t-body-l whitespace-pre-wrap break-words text-text-primary">{sel.message}</p>
              <p className="t-caption mt-4 text-text-secondary">Sender email: {sel.email} · shared with you with their consent. Sender mobile: not collected.</p>
            </article>
            {sel.replies.length > 0 && (
              <ul className="flex flex-col gap-3" aria-label="Your replies">
                {sel.replies.map((r) => (
                  <li key={r.id} className="rounded-ds-lg border border-border-subtle bg-bg-accent-soft p-4">
                    <p className="t-caption text-text-secondary">You replied {when(r.createdAt)}{r.sharedPhone ? " · shared your business phone" : ""}</p>
                    <p className="t-body-m mt-1 whitespace-pre-wrap break-words text-text-primary">{r.body}</p>
                  </li>
                ))}
              </ul>
            )}
            {sel.status !== "spam" ? (
              <div className="rounded-ds-lg border border-border-default bg-bg-surface p-5">
                <ReplyForm action={replyAction.bind(null, sel.id)} phone={biz?.d.phone ?? null} firstName={sel.name.split(" ")[0]} />
                <form action={statusAction.bind(null, sel.id, "spam")} className="mt-2"><button className="t-label-m min-h-11 text-status-error hover:underline">Report as spam</button></form>
              </div>
            ) : <p className="t-body-s text-text-secondary">Marked as spam. It is hidden from All and you cannot reply to it.</p>}
          </>
        )}
      </section>
    </main>
  );
}
