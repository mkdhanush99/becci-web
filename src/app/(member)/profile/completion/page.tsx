// Figma 12 · T2 Profile completion breakdown — Desktop (22:507) / Mobile (44:1450)
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { memberView } from "@/lib/member-view";
import { primaryBusiness } from "@/lib/business-server";
import { db } from "@/lib/db";
import { bizCompletion } from "@/lib/business";
import { Card, Icon, MemberPage, Progress, StatusPill, cx } from "@/design/ui";
import { getOff } from "@/lib/visibility-server";

export const metadata: Metadata = { title: "Profile completion" };

export default async function Completion() {
  const m = await requireMember();
  const pb = await primaryBusiness(m.id);
  const v = memberView(m, pb ? { id: pb.id, name: pb.name, ...bizCompletion(pb.name, pb.d), catalogue: await db.catalogueItem.count({ where: { businessId: pb.id, visibility: { not: "private" } } }), website: !!pb.d.website && pb.d.websiteVis !== "private", photos: (pb.d.albums ?? []).reduce((n, a) => n + a.photos.length, 0), hours: !!pb.d.hours, locations: (pb.d.locations?.length ?? 0) > 0 } : null, await getOff());
  return (
    <MemberPage crumb="Home" back="/dashboard" title="Profile completion" lead="Counted only for sections that apply to your roles. Verification is shown separately and never lowers this number."
      aside={<>
        <Card className="flex flex-col gap-1 p-5">
          <p className="t-display-l">{v.completion}%</p>
          <p className="t-body-s text-text-secondary">of applicable sections</p>
          <Progress label="Profile" value={v.completion} className="mt-3" />
        </Card>
        <Card className="flex flex-col gap-2 p-5">
          <h2 className="t-h4">Verification (separate)</h2>
          <p className="t-body-s text-text-secondary">Not available yet. When offered, it will be optional and shown as specific badges — it does not affect completion.</p>
        </Card>
        <p className="t-caption text-text-secondary">Weights are a proposal for BECCI to confirm (PRD §11).</p>
      </>}>
      <Card as="section">
        <ul>
          {v.sections.map((s) => (
            <li key={s.key} className={cx("flex items-center gap-4 border-b border-border-subtle px-4 py-3 last:border-0 sm:px-5", s.notCounted && "opacity-70")}>
              <Icon name={s.done ? "check-circle" : "clock"} size={20} className={s.done ? "text-status-success" : "text-text-secondary"} />
              <span className="flex min-w-0 flex-1 flex-col"><span className={cx("t-body-m", s.notCounted ? "text-text-secondary" : "text-text-primary")}>{s.title}</span><span className="t-caption text-text-secondary">{s.appliesTo}</span></span>
              <span className="t-caption hidden w-20 text-right text-text-secondary sm:block">Weight {s.weight ? `${Math.round(s.weight)}%` : "—"}</span>
              <span className="w-12 text-right">
                {s.notCounted ? null : s.href ? <Link href={s.href} className="t-label-m text-text-accent hover:underline">{s.done ? "Edit" : "Add"}</Link> : s.key === "basic" ? null : <StatusPill tone="neutral">Soon</StatusPill>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </MemberPage>
  );
}
