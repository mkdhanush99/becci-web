// Figma 06 · Professional Profiles — C1–C3 Student, D1–D3 Homemaker, E1–E3 Self-employed/Artisan, F1–F2 Salaried
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FlowTopBar } from "@/design/flow";
import { PROFILE_SCHEMAS, profileQueue } from "@/lib/profiles";
import { isRole, roleTitle } from "@/lib/bdp";
import { currentRegistration } from "../../register/actions";
import { onboardingDone } from "@/lib/journey";
import ProfileWizard from "./ProfileWizard";
import { getOff } from "@/lib/visibility-server";
import { onboardingAfter, railOff, schemaFor } from "@/lib/visibility";


export const metadata: Metadata = { title: "Your profile" };

export default async function RoleOnboarding({ params, searchParams }: { params: Promise<{ role: string }>; searchParams: Promise<{ step?: string }> }) {
  const { role } = await params;
  if (!isRole(role)) notFound();
  if (role === "business") redirect("/businesses/new");
  if (!PROFILE_SCHEMAS[role]) notFound();
  const r = await currentRegistration();
  if (!r) redirect("/sign-in");
  const roles: string[] = r.bdp.roles ?? [];
  if (!roles.includes(role)) redirect("/onboarding/profession");
  // System configuration: switched-off steps and questions are left out; with none left the flow moves on.
  const off = await getOff();
  const schema = schemaFor(role, off)!;
  if (off.has("onb:profile") || !schema.steps.length) redirect(onboardingAfter("profile", off, r.bdp.primaryRole ?? role));
  const stepIdx = Math.min(Math.max(Number((await searchParams).step || 1) - 1, 0), schema.steps.length - 1);
  const queue = profileQueue(roles, r.bdp.primaryRole ?? "");
  const profiles = (r.bdp.profiles ?? {}) as Record<string, Record<string, unknown> & { done?: string[] }>;
  const nav = queue.filter((k) => k === role).map((k) => ({ role: k, label: `${roleTitle(k)}${k === r.bdp.primaryRole ? " (primary)" : ""}`, steps: schemaFor(k, off)!.steps.map((s, i) => ({ nav: s.nav, href: `/onboarding/${k}?step=${i + 1}`, done: !!profiles[k]?.done?.includes(s.key), current: k === role && i === stepIdx })) }));
  const done = await onboardingDone(r.member);
  const later = role === queue[0] ? queue.slice(1).map(roleTitle) : [];
  return (
    <div className="bdp bdp-flow min-h-dvh">
      <FlowTopBar off={railOff(off)} phase={4} mobileTitle={schema.steps[stepIdx].nav} backHref={stepIdx > 0 ? `/onboarding/${role}?step=${stepIdx}` : "/onboarding/profession"} progress={((stepIdx + 1) / schema.steps.length) * 100} done={done} />
      <ProfileWizard key={`${role}-${stepIdx}`} role={role} label={schema.label} stepIdx={stepIdx} total={schema.steps.length} step={schema.steps[stepIdx]}
        initial={profiles[role] ?? {}} nav={nav} nextRole={stepIdx === 0 && later.length ? later.join(", ").replace(/, ([^,]*)$/, " and $1") : undefined}
        backHref={stepIdx > 0 ? `/onboarding/${role}?step=${stepIdx}` : "/onboarding/profession"} />
    </div>
  );
}
