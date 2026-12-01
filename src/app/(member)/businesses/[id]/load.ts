import "server-only";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { ownBusiness } from "@/lib/business-server";

/** Owner-only load for a builder page. Another member's id returns 404 (no existence leak). */
export async function loadBiz(params: Promise<{ id: string }>, searchParams: Promise<{ setup?: string }>) {
  const me = await requireMember();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const b = await ownBusiness(me.id, id);
  if (!b || b.archivedAt) notFound();
  return { me, b, setup: sp.setup === "1", crumb: (s: string) => `Businesses / ${b.name} / ${s}` };
}
