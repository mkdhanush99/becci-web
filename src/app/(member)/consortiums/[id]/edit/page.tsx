import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/auth";
import { NO_COMMITMENT, RECRUITING, parseCaps, type ConStatus } from "@/lib/consortium";
import { Alert, MemberPage } from "@/design/ui";
import { ConsortiumForm } from "../../ConsortiumForm";

export const metadata: Metadata = { title: "Edit consortium" };

export default async function EditConsortium({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const c = await db.consortium.findUnique({ where: { id: (await params).id } });
  if (!c || c.leadId !== me.id) notFound();
  if (!RECRUITING.includes(c.status as ConStatus)) return <MemberPage crumb="Consortium" back={`/consortiums/${c.id}`} title="Edit consortium"><Alert tone="info" title="Not editable">A formed, completed or cancelled consortium can no longer be edited.</Alert></MemberPage>;
  const init = { id: c.id, name: c.name, purpose: c.purpose, capabilities: parseCaps(c.capabilities).join("\n"), coverage: c.coverage, timeline: c.timeline, visibility: c.visibility, opportunityId: c.opportunityId ?? "" };
  return <MemberPage crumb="Consortium" back={`/consortiums/${c.id}`} title="Edit consortium" lead={c.ref}><div className="max-w-[760px]"><ConsortiumForm init={init} opportunity={null} isNew={false} notice={NO_COMMITMENT} /></div></MemberPage>;
}
