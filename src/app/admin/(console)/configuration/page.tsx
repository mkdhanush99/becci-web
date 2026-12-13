// System configuration — switch member portal features, onboarding steps and profile questions on or off (eye toggle).
import { requireAdmin } from "@/lib/auth";
import { canAct } from "@/lib/admin-roles";
import { AdminHeader } from "@/design/admin-shell";
import { CORE_FEATURES, FEATURE_GROUPS, ONBOARDING_STEPS, fieldKey, stepKey } from "@/lib/visibility";
import { getOff, offMeta } from "@/lib/visibility-server";
import { PROFILE_SCHEMAS } from "@/lib/profiles";
import { roleTitle } from "@/lib/bdp";
import { db } from "@/lib/db";
import ConfigClient, { type Section } from "./ConfigClient";
import LevelsClient from "./LevelsClient";
import { getLevels } from "@/lib/levels-server";

export const metadata = { title: "System configuration" };
export const dynamic = "force-dynamic";

export default async function Configuration() {
  const a = await requireAdmin("config", "see");
  const [off, meta, levels] = await Promise.all([getOff(), offMeta(), getLevels()]);
  const by = meta?.updatedBy ? await db.member.findUnique({ where: { id: meta.updatedBy }, select: { name: true } }) : null;

  const sections: Section[] = [
    { id: "features", title: "Member portal features", lead: "A switched-off feature disappears from the menu, the Create menu and search. Its pages show “not available right now”. Saved data is kept.",
      groups: FEATURE_GROUPS.map((g) => ({ id: g.id, title: g.title, rows: g.items.map((i) => ({ key: i.key, label: i.label, sub: i.key })) })) },
    { id: "onboarding", title: "Onboarding steps", lead: "Steps after the member chooses their roles. A switched-off step is skipped and removed from the progress bar.",
      groups: [{ id: "steps", title: "Steps", rows: ONBOARDING_STEPS.map((i) => ({ key: i.key, label: i.label, sub: i.hint })) }] },
    { id: "questions", title: "Profile questions", lead: "Each role's questions, page by page. Switch off a whole page or single questions. A page with no questions left is skipped. Answers already given are kept.",
      groups: Object.values(PROFILE_SCHEMAS).map((sc) => ({
        id: sc!.role, title: roleTitle(sc!.role),
        rows: sc!.steps.flatMap((st) => [
          { key: stepKey(sc!.role, st.key), label: `Page: ${st.title}`, sub: `${st.fields.length} question${st.fields.length === 1 ? "" : "s"}`, page: true },
          ...st.fields.map((f) => ({ key: fieldKey(sc!.role, st.key, f.k), label: f.label, parent: stepKey(sc!.role, st.key) })),
        ]),
      })) },
  ];

  return (
    <>
      <AdminHeader title="System configuration" lead="Choose what members can see. Use the eye to switch an item on or off; changes apply straight away and are recorded in the audit log." />
      <ConfigClient sections={sections} initialOff={[...off]} core={CORE_FEATURES} canEdit={canAct(a.adminRole, "config")}
        updated={meta ? { at: meta.updatedAt.toISOString(), by: by?.name ?? "" } : null} />
      <LevelsClient groups={FEATURE_GROUPS.map((g) => ({ id: g.id, title: g.title, rows: g.items.map((i) => ({ key: i.key, label: i.label })) }))} initial={levels} canEdit={canAct(a.adminRole, "config")} />
    </>
  );
}
