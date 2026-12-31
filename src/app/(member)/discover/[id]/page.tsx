// One tender, opportunity or scheme from the BECCI Engine, with why it was recommended and the member's own actions.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { explain, interaction, touch } from "@/lib/engine/discover";
import { CLASS_LABEL } from "@/lib/engine/curate";
import { val, type Json } from "@/lib/engine/map";
import { istDate } from "@/lib/growth-policy";
import { day, when } from "@/lib/format";
import { PageHead } from "@/design/page-head";
import { Alert, Icon, StatusPill, TrustNote } from "@/design/ui";
import { RecordActions } from "./RecordActions";
import { CLASS_TONE, DISCLAIMER, KIND_LABEL, statusOf, titleOf } from "../shared";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const r = await db.engineRecord.findUnique({ where: { id: id.slice(0, 80) }, select: { title: true, department: true, authority: true } });
  return { title: r ? titleOf(r).slice(0, 70) : "Opportunity" };
}

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => (typeof x === "object" && x ? val((x as Json).name ?? (x as Json).title ?? (x as Json).question) : val(x))).filter(Boolean) : val(v) ? [val(v)] : []);
const safe = (u: unknown) => { const s = val(u); return /^https?:\/\//i.test(s) ? s : ""; };
const BACK: Record<string, string> = { "for-you": "/discover", tenders: "/discover?tab=tenders", procurement: "/discover?tab=procurement", telangana: "/discover?tab=telangana", andhra: "/discover?tab=andhra", central: "/discover?tab=central", business: "/discover?tab=business", schemes: "/discover?tab=schemes", saved: "/discover?tab=saved" };

export default async function RecordPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const me = await requireMember();
  const { id } = await params;
  const { from } = await searchParams;
  const r = await db.engineRecord.findUnique({ where: { id: id.slice(0, 80) } });
  if (!r || r.hidden) notFound();
  await touch(me.id, r.id, { viewedAt: new Date() });
  const [why, mine, assets] = await Promise.all([
    explain(me.id, r.id), interaction(me.id, r.id),
    r.kind === "scheme" ? db.engineAsset.findMany({ where: { recordId: r.id, file: { not: "" }, placeholder: false } }) : Promise.resolve([]),
  ]);
  const today = istDate();
  const j = JSON.parse(r.data) as Json;
  const td = obj(j.tender_detail);
  const st = statusOf(r, today);
  const title = titleOf(r);
  const back = BACK[from ?? ""] ?? (r.kind === "scheme" ? BACK.schemes : r.kind === "opportunity" ? BACK.business : BACK.tenders);
  const logo = assets.find((a) => a.assetType === "logo");
  const guides = assets.filter((a) => a.mime === "application/pdf");

  const facts: [string, string][] = r.kind === "scheme" ? [
    ["Scheme type", r.category.replace(/_/g, " ")],
    ["Ministry", r.authority], ["Department or agency", r.department],
    ["Coverage", r.state || "Central / all India"], ["District", r.district],
    ["Application status", val(j.application_status).replace(/_/g, " ")],
    ["Application opens", day(val(j.application_open_date))], ["Application deadline", r.deadline ? day(r.deadline) : ""],
    ["Financial benefit", val(j.financial_benefits)], ["Loan amount", val(j.loan_amount)], ["Subsidy", val(j.subsidy_amount_or_pct)],
    ["Grant", val(j.grant_amount)], ["Interest rate", val(j.interest_rate)], ["Applicant contribution", val(j.contribution_margin)],
    ["Application portal", val(j.application_portal)],
  ] : [
    ["Reference", r.refNo || val(td.tender_id)], ["Buyer or authority", r.authority], ["Department", r.department],
    ["Procurement type", r.procurement], ["Sector", r.industry], ["Location", [r.district, r.state].filter(Boolean).join(", ") || "National"],
    ["Quantity", val(j.positions).replace(/^Quantity:\s*/i, "")],
    ["Estimated value", val(td.estimated_value)], ["Earnest money deposit (EMD)", val(td.emd_amount)], ["Tender fee", val(td.tender_fee)],
    ["Published", r.publishedOn ? day(r.publishedOn) : ""], ["Pre-bid meeting", val(td.pre_bid_date)], ["Pre-bid details", val(td.pre_bid_details)],
    ["Bid submission deadline", r.deadline ? day(r.deadline) : ""], ["Bid opening", val(td.bid_opening_date)],
    ["How to apply", val(j.application_method)], ["Source", r.source],
  ];
  const elig: [string, string][] = r.kind === "scheme" ? [
    ["Summary", val(j.eligibility_summary)], ["Who can apply", list(j.beneficiary_types).join(", ")], ["Business type", val(j.business_type_eligibility)],
    ["Enterprise size", list(j.enterprise_size).join(", ")], ["Where", val(j.geographic_eligibility)], ["Age", val(j.age_eligibility)],
    ["Income", val(j.income_eligibility)], ["Education", val(j.education_eligibility)], ["Gender", val(j.gender_eligibility) === "All" ? "" : val(j.gender_eligibility)],
    ["Community", list(j.community_eligibility).join(", ")],
  ] : [
    ["Turnover", val(td.turnover_requirement) || val(obj(td.eligibility_intelligence).turnover_conditions)],
    ["Experience", val(td.experience_requirement) || val(obj(td.eligibility_intelligence).experience_conditions)],
    ["Registrations required", list(td.required_registrations).join(", ")],
    ["MSME preference", val(td.msme_preference) || val(obj(td.eligibility_intelligence).msme_eligibility)],
    ["Udyam registration", val(obj(td.eligibility_intelligence).udyam_registration)], ["GST", val(obj(td.eligibility_intelligence).gst_requirement)],
    ["Consortium or JV", val(obj(td.eligibility_intelligence).consortium_jv_permissions)],
    ["Other eligibility", r.kind === "opportunity" ? val(j.eligibility) : ""],
  ];
  const docs = r.kind === "scheme" ? list(j.required_documents) : [];
  const process = r.kind === "scheme" ? list(j.application_process) : [];
  const links: [string, string][] = ([
    [r.kind === "scheme" ? "Official website" : "Official notice", r.originalUrl],
    ["Apply on the official portal", r.applyUrl !== r.originalUrl ? r.applyUrl : ""],
    ["Official guidelines", safe(j.official_guidelines_url)], ["Notification", safe(j.notification_url)],
    ...(Array.isArray(j.supporting_documents) ? (j.supporting_documents as Json[]).map((d) => [val(d.title) || "Supporting document", safe(d.url)] as [string, string]) : []),
  ] as [string, string][]).filter(([, u], i, all) => u && all.findIndex(([, x]) => x === u) === i);
  const corr = Array.isArray(td.corrigendum_history) ? (td.corrigendum_history as unknown[]).map((c) => (typeof c === "object" && c ? Object.values(c as Json).map(val).filter(Boolean).join(" · ") : val(c))).filter(Boolean) : [];
  const ambiguous = obj(td.eligibility_intelligence).ambiguous_flag === true;
  const source = obj(j.source_info);

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-record-detail={r.kind}>
      <Link href={back} className="t-label-m inline-flex min-h-10 w-fit items-center gap-1 text-text-secondary hover:text-text-primary"><Icon name="arrow-left" size={16} />Opportunities & Schemes</Link>
      {/* eslint-disable-next-line @next/next/no-img-element -- source logo proxied from the BECCI Engine, any size and format; sized by CSS */}
      <PageHead title={<span className="flex items-start gap-4">{logo && <img src={`/api/engine-asset/${logo.id}`} alt="" width={56} height={56} className="mt-1 size-14 shrink-0 rounded-ds-md border border-border-default bg-white object-contain p-1" />}<span>{title}</span></span>}
        description={r.summary && r.summary !== title ? r.summary.split(" | ")[0] : undefined}
        meta={<>
          <StatusPill tone="neutral">{KIND_LABEL[r.kind]}{r.kind === "opportunity" && r.category ? ` · ${r.category === "job" ? "Recruitment notice" : r.category === "funding" ? "Funding call" : r.category}` : ""}</StatusPill>
          <StatusPill tone={st.tone}>{st.label}</StatusPill>
          {why && why.reasons.length > 0 && <StatusPill tone={CLASS_TONE[why.cls]}>{CLASS_LABEL[why.cls]}</StatusPill>}
        </>} />

      {r.missingSince && <Alert tone="warning" title="No longer listed by the source">This record was not in the source&apos;s latest list (since {when(r.missingSince)}). It may have been withdrawn or closed. Check the official notice.</Alert>}
      {r.status === "cancelled" && <Alert tone="error" title="Cancelled">The source marks this tender as cancelled.</Alert>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-8">
          {why && why.reasons.length > 0 && (
            <section aria-labelledby="why" className="flex flex-col gap-2 rounded-ds-lg border border-border-default bg-bg-surface p-5" data-why>
              <h2 id="why" className="text-[16px] font-semibold leading-6 text-text-primary">Why this may be relevant to you</h2>
              <ul className="t-body-m list-disc space-y-1 pl-5 text-text-primary">{why.reasons.map((x, i) => <li key={i}>{x}</li>)}</ul>
              <p className="t-body-s text-text-secondary">{CLASS_LABEL[why.cls]}. This is based on your profile and is not a decision on eligibility.</p>
            </section>
          )}

          <Facts id="facts" title={r.kind === "scheme" ? "Scheme details" : "Key details"} rows={facts} />
          <Facts id="elig" title="Eligibility as published" rows={elig} empty={ambiguous ? "The source does not state clear eligibility conditions. Read the official document." : "No eligibility conditions are published here. Read the official document."} />

          {docs.length > 0 && <Bullets id="docs" title="Documents usually required" items={docs} />}
          {process.length > 0 && <Bullets id="proc" title="How to apply" items={process} />}
          {corr.length > 0 && <Bullets id="corr" title="Corrigenda and changes" items={corr} />}

          {(links.length > 0 || guides.length > 0) && (
            <section aria-labelledby="links" className="flex flex-col gap-2">
              <h2 id="links" className="text-[16px] font-semibold leading-6 text-text-primary">Official sources and documents</h2>
              <ul className="divide-y divide-border-default border-y border-border-default">
                {links.map(([label, u]) => (
                  <li key={u}><a href={u} target="_blank" rel="noopener noreferrer" className="t-body-m flex min-h-12 items-center justify-between gap-4 px-1 py-2 text-text-accent hover:underline sm:px-3" data-official><span className="min-w-0 break-words">{label}</span><Icon name="link" size={16} /><span className="sr-only">(opens the official site in a new tab)</span></a></li>
                ))}
                {guides.map((g) => (
                  <li key={g.id}><a href={`/api/engine-asset/${g.id}`} target="_blank" rel="noopener" className="t-body-m flex min-h-12 items-center justify-between gap-4 px-1 py-2 text-text-accent hover:underline sm:px-3"><span className="min-w-0 break-words">{g.title || "Guidelines (PDF)"}</span><Icon name="file-text" size={16} /></a></li>
                ))}
              </ul>
            </section>
          )}

          <p className="t-caption text-text-tertiary">
            {[val(source.name) && `Source: ${val(source.name)}`, r.engineVerifiedAt && `Verified by BECCI Engine ${day(r.engineVerifiedAt.slice(0, 10))}`, `Last synced ${when(r.lastSyncedAt)}`, `First seen ${when(r.firstSeenAt)}`].filter(Boolean).join(" · ")}
          </p>
          <TrustNote>{val(j.disclaimer) || DISCLAIMER}</TrustNote>
        </div>

        <aside className="flex flex-col gap-4 max-lg:order-first lg:sticky lg:top-6 lg:self-start">
          <RecordActions id={r.id} title={title} applyUrl={r.applyUrl || r.originalUrl} deadline={r.deadline} today={today}
            initial={{ saved: !!mine?.saved, interest: mine?.interest ?? "", note: mine?.note ?? "", remindOn: mine?.remindOn ?? "" }} />
        </aside>
      </div>
    </main>
  );
}

function Facts({ id, title, rows, empty }: { id: string; title: string; rows: [string, string][]; empty?: string }) {
  const shown = rows.filter(([, v]) => v && !/^(not stated|not published|n\/a|none)$/i.test(v.trim()));
  if (!shown.length && !empty) return null;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-[16px] font-semibold leading-6 text-text-primary">{title}</h2>
      {shown.length ? (
        <dl className="divide-y divide-border-subtle border-y border-border-default">
          {shown.map(([k, v]) => (
            <div key={k} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-[200px_minmax(0,1fr)] sm:gap-4"><dt className="t-body-s text-text-secondary">{k}</dt><dd className="t-body-s break-words text-text-primary">{v}</dd></div>
          ))}
        </dl>
      ) : <p className="t-body-s text-text-secondary">{empty}</p>}
    </section>
  );
}

function Bullets({ id, title, items }: { id: string; title: string; items: string[] }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-[16px] font-semibold leading-6 text-text-primary">{title}</h2>
      <ul className="t-body-m list-disc space-y-1 pl-5 text-text-primary">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </section>
  );
}
