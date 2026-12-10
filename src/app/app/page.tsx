import Link from "next/link";
import { can, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { EDITABLE_STATUSES, FEATURES, STATES, STATUS, fmtTemp } from "@/lib/org";
import { completion, docsFor, isBusinessFlow } from "@/lib/regform";
import { match, type Label, type Profile } from "@/lib/match";
import { chooseCategory } from "./actions";
import { quoteFor } from "@/lib/fee-waiver-server";
import {
  ArrowRight, BadgeCheck, Bell, Building2, CircleCheck, Clock, Download, ExternalLink, FileText, Handshake, Headset, Infinity as InfinityIcon,
  Landmark, MapPin, ShieldCheck, Stamp, UserRoundCheck,
} from "lucide-react";
import Symbol3D from "@/components/Symbol3D";

const DOC_STATUS: Record<string, string> = { UPLOADED: "Uploaded", UNDER_REVIEW: "Under review", VERIFIED: "Verified", REJECTED: "Rejected", REUPLOAD: "Re-upload required" };
const FLOW = ["TEMPORARY", "SUBMITTED", "UNDER_VERIFICATION", "APPROVED", "ACTIVE"];
const STAGES = [
  ["Application", "Personal, community & business details", ShieldCheck],
  ["Submission", "Documents & declarations sent to BECCI", Stamp],
  ["Secretariat review", "Documents & community verification", FileText],
  ["Approval", "Executive approval & category choice", UserRoundCheck],
  ["Active member", "Membership number & member services", BadgeCheck],
] as const;
const MATCH_CHIP: Record<Label, [string, string]> = { strong: ["Strong match", "pill-teal"], possible: ["Possible match", "pill"], not_eligible: ["Not eligible", "pill"] };
type Biz = { name?: string; constitution?: string; industry?: string; udyam?: string; gstin?: string; cin?: string; turnoverRange?: string; udyamStatus?: string; gstStatus?: string; cinStatus?: string };

export default async function Dashboard() {
  const m = await requireMember();
  const d = JSON.parse(m.data);
  const reg = d.reg ?? {};
  const st = STATUS[m.status] ?? STATUS.TEMPORARY;
  const pct = completion(reg);
  const editable = EDITABLE_STATUSES.includes(m.status);
  const step = FLOW.indexOf(["CLARIFICATION", "DOCS_REQUIRED", "RECOMMENDED"].includes(m.status) ? "UNDER_VERIFICATION" : m.status);
  const bad = ["REJECTED", "HOLD", "CANCELLED", "EXPIRED"].includes(m.status);
  const net = can(m, "networking");
  const [docs, cats, unread, schemes, given, received] = await Promise.all([
    db.document.findMany({ where: { memberId: m.id }, orderBy: { createdAt: "desc" } }),
    m.status === "APPROVED" ? db.category.findMany() : Promise.resolve([]),
    db.notification.count({ where: { memberId: m.id, readAt: null } }),
    db.scheme.findMany({ where: { status: "published" } }),
    net ? db.referral.count({ where: { fromId: m.id } }) : Promise.resolve(0),
    net ? db.referral.count({ where: { toId: m.id } }) : Promise.resolve(0),
  ]);
  const quotes = new Map(await Promise.all(cats.map(async (c) => [c.id, c.fee > 0 ? await quoteFor(m.id, c.id, c.fee) : null] as const)));
  const required = docsFor(reg);
  const byKind = Object.fromEntries(docs.map((x) => [x.kind, x]));
  const uploaded = required.filter((r) => byKind[r.kind]).length;
  const businesses = (reg.businesses ?? []) as Biz[];
  const verified = (x?: string) => !!x && x.startsWith("Verified");
  const udyamOk = businesses.filter((b) => verified(b.udyamStatus)).length;
  const stateCode = m.community?.state ?? "";
  const chapter = [reg.district, STATES[stateCode as keyof typeof STATES] ?? reg.addrState].filter(Boolean).join(", ");
  const num = (v: unknown) => (v === undefined || v === "" ? null : Number(v));
  const profile: Profile = {
    state: stateCode || d.state || "", centralObc: !!m.community?.centralObc, stateBc: !!m.community?.stateBc,
    type: m.type as Profile["type"], inBusiness: d.inBusiness === "yes" || businesses.length > 0, udyam: d.udyam || businesses.find((b) => b.udyam)?.udyam || "",
    yearEst: num(d.yearEst), employees: num(d.employees),
  };
  const order: Label[] = ["strong", "possible", "not_eligible"];
  const matched = schemes.map((s) => ({ s, r: match(profile, s) })).filter((x) => x.r.label !== "not_eligible").sort((a, b) => order.indexOf(a.r.label) - order.indexOf(b.r.label));
  const strong = matched.filter((x) => x.r.label === "strong").length;
  const schemesHref = can(m, "schemes") ? "/app/schemes" : "/schemes";
  const supportHref = can(m, "support") ? "/app/support" : "/contact";
  const idLabel = m.memberNo ? `Member #${m.memberNo}` : fmtTemp(m.tempNo);
  const stageNote = (i: number) => i < step ? "Completed" : i === step ? (bad ? st.label : "In progress") : "Pending";
  const docTone = (s?: string) => s === "VERIFIED" ? "pill-gold" : s && ["REJECTED", "REUPLOAD"].includes(s) ? "pill-red" : s ? "pill" : "pill text-slate";

  return (
    <div className="space-y-8">
      {/* Executive hero */}
      <section className="relative -mx-4 -mt-6 overflow-hidden bg-navy px-4 py-8 text-white sm:-mx-6 sm:px-8 lg:-mt-8 lg:py-10">
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 size-96 rounded-full bg-horizon/25 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -top-20 left-1/3 size-80 rounded-full bg-deep/50 blur-2xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider backdrop-blur ${bad ? "bg-red-500/20 text-red-100" : "bg-teal/25 text-[#9CF0E0]"}`}>
                <span aria-hidden className={`size-2 rounded-full ${bad ? "bg-red-300" : "animate-pulse bg-[#71ECD8] motion-reduce:animate-none"}`} />{st.label}{m.category && ` • ${m.category.name}`}</span>
              {chapter && <span className="inline-flex items-center gap-1 text-xs font-semibold text-lift"><MapPin size={14} aria-hidden />{chapter}</span>}
            </div>
            <h1 className="mt-3 break-words text-3xl text-white sm:text-4xl">{m.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-base font-semibold text-lift">
              {businesses[0]?.name && <><span>{businesses[0].name}</span><span aria-hidden className="text-horizon">•</span></>}
              <span className="break-all font-mono text-sm tracking-wider text-tint">{idLabel}</span>
            </p>
            <p className="mt-3 max-w-2xl text-sm text-tint/90">{st.msg}</p>
            {m.statusNote && <p className="mt-3 max-w-2xl rounded-lg bg-white/10 p-3 text-sm"><b>Note from BECCI:</b> {m.statusNote}</p>}
          </div>
          <div className="flex shrink-0 flex-col gap-4 rounded-xl bg-deep/60 p-4 backdrop-blur sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <Symbol3D dark className="h-20 w-32" />
              <div className="pr-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gold">{m.memberNo ? "Membership" : "Application"}</p>
                <p className="text-sm font-semibold">{m.category?.name ?? (m.appRef ? "Submitted" : "In progress")}</p>
                <p className="text-xs text-[#9CF0E0]">{pct}% profile complete</p>
              </div>
            </div>
            {m.appRef
              ? <Link href="/app/acknowledgement" className="btn bg-white text-navy hover:bg-tint"><Download size={18} aria-hidden />Acknowledgement</Link>
              : editable && <Link href="/app/register" className="btn bg-white text-navy hover:bg-tint">Continue <ArrowRight size={18} aria-hidden /></Link>}
          </div>
        </div>
      </section>

      {/* Lifecycle */}
      <section className="card shadow-pop">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div><p className="kicker">Membership audit stream</p><h2 className="mt-0.5 text-lg">Verification &amp; affiliation lifecycle</h2></div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-canvas px-3 py-1.5 text-xs font-semibold text-ink"><CircleCheck size={16} className="text-teal" aria-hidden />{bad ? st.label : `${Math.max(step, 0)} of 5 stages complete`}</span>
        </div>
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {STAGES.map(([title, desc, Icon], i) => {
            const cur = i === step, done = i < step;
            return (
              <li key={title} className={`relative flex flex-col gap-1 overflow-hidden rounded-lg p-4 ${cur ? "bg-navy text-white shadow-pop" : "bg-canvas"}`}>
                <span aria-hidden className={`absolute inset-x-0 top-0 h-1 ${done ? "bg-teal" : cur ? "bg-gold" : "bg-line"}`} />
                <span className={`flex items-center justify-between text-[11px] font-bold uppercase tracking-wider ${cur ? "text-lift" : "text-bluetext"}`}>Stage 0{i + 1}<Icon size={16} aria-hidden className={done ? "text-teal" : cur ? "text-gold" : "text-stone"} /></span>
                <span className={`font-display text-sm font-bold ${cur ? "text-white" : "text-navy"}`}>{title}</span>
                <span className={`text-xs ${cur ? "text-tint" : "text-slate"}`}>{desc}</span>
                <span className={`mt-auto pt-2 text-xs font-semibold ${done ? "text-teal" : cur ? "text-gold" : "text-stone"}`}>{stageNote(i)}</span>
              </li>);
          })}
        </ol>
      </section>

      {/* Metric tiles */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([
          [Building2, "Entities", String(businesses.length).padStart(2, "0"), udyamOk ? `${udyamOk} Udyam verified` : "Registered", "Business profiles", businesses.length ? businesses.map((b) => b.name).filter(Boolean).join(", ") : "None added yet", "/app/register"],
          [Landmark, "Schemes", String(matched.length).padStart(2, "0"), strong ? `${strong} strong` : "Matched", "Scheme matches", "Central & state schemes for your profile", schemesHref],
          [FileText, "Dossier", `${uploaded}/${required.length}`, "Uploaded", "Required documents", uploaded === required.length ? "All documents uploaded" : "Upload remaining documents", editable ? "/app/register" : "/app/acknowledgement"],
          [Bell, "Inbox", String(unread).padStart(2, "0"), "Unread", "Notifications", "Updates from the Secretariat", "/app/notifications"],
        ] as const).map(([Icon, tag, n, unit, title, sub, href]) => (
          <Link key={tag} href={href} className="card flex flex-col gap-1 p-4 transition-shadow hover:shadow-pop sm:p-5">
            <span className="flex items-start justify-between"><span className="flex size-10 items-center justify-center rounded-lg bg-canvas text-navy"><Icon size={20} aria-hidden /></span><span className="rounded-md bg-tint px-2 py-0.5 text-[11px] font-semibold text-bluetext">{tag}</span></span>
            <span className="mt-3 flex items-baseline gap-1.5"><span className="font-display text-3xl font-extrabold text-navy">{n}</span><span className="text-xs font-semibold text-teal">{unit}</span></span>
            <span className="truncate font-display text-sm font-bold text-ink">{title}</span>
            <span className="line-clamp-2 text-xs text-slate">{sub}</span>
          </Link>))}
      </section>

      {m.status === "APPROVED" && (
        <section className="card shadow-pop">
          <p className="kicker">Final step</p>
          <h2 className="mt-0.5 text-lg">Choose your membership category</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {cats.map((c) => (
              <form key={c.id} action={chooseCategory} className="flex flex-col rounded-xl border border-line bg-canvas p-4">
                <input type="hidden" name="categoryId" value={c.id} />
                <p className="font-display font-bold text-navy">{c.name}</p>
                <p className="text-sm text-slate" data-waiver-quote={quotes.get(c.id)?.eligible ? c.id : undefined}>{quotes.get(c.id)?.eligible ? <><s>₹{c.fee.toLocaleString("en-IN")}</s> ₹{quotes.get(c.id)!.payable.toLocaleString("en-IN")} · initial fee waiver applies</> : c.fee ? `₹${c.fee.toLocaleString("en-IN")}` : "Fee to be announced"}</p>
                <ul className="mt-2 flex-1 space-y-1 text-sm text-slate">{c.features.split(",").filter(Boolean).map((f) => <li key={f} className="flex items-center gap-2"><CircleCheck size={14} className="text-teal" aria-hidden />{FEATURES[f] ?? f}</li>)}</ul>
                <button className="btn mt-3 w-full">Select</button>
              </form>))}
          </div>
        </section>)}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          {/* Business entities */}
          <section className="card shadow-pop">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="kicker">Enterprise portfolio</p><h2 className="mt-0.5 text-lg">Affiliated business entities</h2></div>
              {editable && isBusinessFlow(reg) && <Link href="/app/register" className="btn text-sm"><Building2 size={16} aria-hidden />{businesses.length ? "Add or update enterprise" : "Add enterprise"}</Link>}
            </div>
            <div className="mt-4 space-y-3">
              {businesses.map((b, i) => (
                <article key={i} className="rounded-xl border border-line bg-canvas p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className={`flex size-10 shrink-0 items-center justify-center rounded-lg font-display font-bold text-white ${i ? "bg-horizon" : "bg-navy"}`}>{(b.name || "B").charAt(0).toUpperCase()}</span>
                      <div className="min-w-0">
                        <p className="break-words font-display font-bold text-navy">{b.name || `Business ${i + 1}`}</p>
                        <p className="text-xs text-slate">{[b.constitution, b.industry].filter(Boolean).join(" · ")}</p>
                      </div>
                      {i === 0 && businesses.length > 1 && <span className="rounded-md bg-navy px-2 py-0.5 text-[11px] font-bold text-white">Primary</span>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {b.udyamStatus && <span className={verified(b.udyamStatus) ? "pill-gold" : "pill"}>{verified(b.udyamStatus) && <BadgeCheck size={14} aria-hidden />}Udyam {verified(b.udyamStatus) ? "verified" : b.udyamStatus}</span>}
                      {b.gstStatus && <span className={verified(b.gstStatus) ? "pill-gold" : "pill"}>{verified(b.gstStatus) && <BadgeCheck size={14} aria-hidden />}GSTIN {verified(b.gstStatus) ? "verified" : b.gstStatus}</span>}
                      {b.cinStatus && <span className={verified(b.cinStatus) ? "pill-gold" : "pill"}>{verified(b.cinStatus) && <BadgeCheck size={14} aria-hidden />}CIN {verified(b.cinStatus) ? "verified" : b.cinStatus}</span>}
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-line bg-white p-3 text-sm sm:grid-cols-4">
                    {([["Turnover", b.turnoverRange], ["Udyam reg.", b.udyam], ["GSTIN", b.gstin], ["CIN", b.cin]] as const).map(([k, v]) => (
                      <div key={k} className="min-w-0"><dt className="text-[11px] font-bold uppercase tracking-wider text-bluetext">{k}</dt><dd className="break-all font-mono text-xs text-ink">{v || "—"}</dd></div>))}
                  </dl>
                </article>))}
              {!businesses.length && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-slate">No business profiles yet.</p>}
            </div>
          </section>

          {/* Schemes */}
          <section className="card shadow-pop">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div><p className="kicker">Facilitation desk</p><h2 className="mt-0.5 text-lg">Curated subsidies &amp; schemes</h2></div>
              <Link href={schemesHref} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-bluetext">View all schemes ({matched.length}) <ArrowRight size={16} aria-hidden /></Link>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {matched.slice(0, 3).map(({ s, r }) => (
                <article key={s.id} className="flex flex-col rounded-xl border border-line p-4">
                  <span className="flex items-center justify-between gap-2"><span className={MATCH_CHIP[r.label][1]}>{MATCH_CHIP[r.label][0]}</span><span className="text-[11px] font-semibold text-slate">{s.level}{s.state && ` · ${s.state}`}</span></span>
                  <h3 className="mt-2 font-display text-base font-bold text-navy">{s.name}</h3>
                  <p className="mt-1 line-clamp-3 text-xs text-slate">{s.description}</p>
                  <div className="mt-3 rounded-lg bg-canvas p-3"><p className="text-[11px] font-bold uppercase tracking-wider text-bluetext">Benefit</p><p className="mt-0.5 line-clamp-3 text-sm font-semibold text-teal">{s.benefit}</p></div>
                  <a href={s.link} target="_blank" rel="noreferrer" className="btn-ghost mt-3 text-sm">Official site <ExternalLink size={14} aria-hidden /></a>
                </article>))}
              {!matched.length && <p className="text-sm text-slate md:col-span-3">Complete your profile to see matched schemes.</p>}
            </div>
          </section>

          {net && (
            <section className="card shadow-pop">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><p className="kicker">Inter-member commerce</p><h2 className="mt-0.5 text-lg">Referral &amp; B2B exchange</h2></div>
                <Link href="/app/networking" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-bluetext"><Handshake size={16} aria-hidden />Open networking</Link>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {([["Referrals given", given], ["Referrals received", received]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-canvas p-4"><p className="text-[11px] font-bold uppercase tracking-wider text-bluetext">{k}</p><p className="mt-1 font-display text-3xl font-extrabold text-navy">{v}</p></div>))}
              </div>
            </section>)}
        </div>

        <aside className="space-y-6">
          {/* Member card */}
          <section className="relative overflow-hidden rounded-2xl bg-deep p-5 text-white shadow-pop">
            <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-horizon/30 blur-2xl" />
            <div className="relative flex items-center justify-between gap-2">
              <span className="flex items-center gap-2"><span className="flex size-8 items-center justify-center rounded-md bg-white/10"><InfinityIcon size={18} aria-hidden /></span><span className="font-display text-sm font-bold leading-tight">BECCI<br /><span className="text-[10px] font-semibold uppercase tracking-wider text-lift">Chamber membership</span></span></span>
              {m.status === "ACTIVE" && <span className="rounded-md bg-gold px-2 py-0.5 text-[11px] font-bold text-deep">Verified</span>}
            </div>
            <p className="relative mt-6 text-[11px] font-bold uppercase tracking-wider text-lift">{m.memberNo ? "Member" : "Applicant"}</p>
            <p className="relative break-words font-display text-xl font-bold">{m.name}</p>
            <p className="relative text-sm text-tint">{[m.profession, businesses[0]?.name].filter(Boolean).join(", ")}</p>
            <div className="relative mt-5 rounded-xl bg-white/10 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-gold">{m.memberNo ? "Membership no." : "Temporary ID"}</p>
              <p className="break-all font-mono text-sm">{idLabel}</p>
              {m.community && <p className="mt-1 text-xs text-tint">{m.community.name} · {STATES[m.community.state as keyof typeof STATES] ?? m.community.state}</p>}
            </div>
            <dl className="relative mt-5 flex justify-between gap-3 text-xs">
              <div><dt className="text-lift">{m.submittedAt ? "Submitted" : "Registered"}</dt><dd className="font-semibold">{(m.submittedAt ?? m.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</dd></div>
              <div className="text-right"><dt className="text-lift">Chapter</dt><dd className="font-semibold">{STATES[stateCode as keyof typeof STATES] ?? "—"}</dd></div>
            </dl>
          </section>

          {/* Compliance dossier */}
          <section className="card shadow-pop">
            <div className="flex items-center justify-between gap-2"><h2 className="text-lg">Compliance dossier</h2><span className="rounded-md bg-tint px-2 py-0.5 text-[11px] font-bold text-bluetext">{uploaded} / {required.length}</span></div>
            <ul className="mt-3 space-y-2 text-sm">
              {required.map((r) => { const x = byKind[r.kind]; return (
                <li key={r.kind} className="flex items-center gap-3 rounded-lg bg-canvas p-3">
                  {x?.status === "VERIFIED" ? <BadgeCheck size={18} className="shrink-0 text-gold-ink" aria-hidden /> : x ? <CircleCheck size={18} className="shrink-0 text-teal" aria-hidden /> : <Clock size={18} className="shrink-0 text-stone" aria-hidden />}
                  <span className="min-w-0 flex-1 text-ink">{r.label}{r.required && <span className="text-red-700"> *</span>}</span>
                  <span className={`${docTone(x?.status)} shrink-0`}>{x ? DOC_STATUS[x.status] : "Not uploaded"}</span>
                </li>); })}
            </ul>
            {m.appRef ? <Link href="/app/acknowledgement" className="btn-ghost mt-4 w-full text-sm"><Download size={16} aria-hidden />Download acknowledgement</Link>
              : editable && <Link href="/app/register" className="btn-ghost mt-4 w-full text-sm">Upload documents <ArrowRight size={16} aria-hidden /></Link>}
          </section>

          {/* Help desk */}
          <section className="card shadow-pop">
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-navy text-white"><Headset size={18} aria-hidden /></span><div><h2 className="text-base">Secretariat help desk</h2><p className="text-xs text-slate">Telangana &amp; Andhra Pradesh</p></div></div>
            <p className="mt-3 text-sm text-slate">Questions about your application, documents or schemes? Our team will get back to you.</p>
            <Link href={supportHref} className="btn mt-4 w-full text-sm">Contact the Secretariat</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
