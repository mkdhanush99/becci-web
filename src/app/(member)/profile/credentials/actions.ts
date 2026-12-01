"use server";
// M1 credentials — always "Self-declared" until BECCI verification exists (P1). Audited.
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { audit, requireMember } from "@/lib/auth";
import { updateBdp } from "@/lib/member-data";
import { CREDENTIAL_YEARS, MAX_CREDENTIALS, type Credential } from "@/lib/presence";
import type { Vis } from "@/design/ui";

const VIS: Vis[] = ["public", "members", "private"];
const clean = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function saveCredentials(list: Credential[]): Promise<{ ok: true } | { errors: Record<string, string> }> {
  const me = await requireMember();
  const items = (Array.isArray(list) ? list : []).slice(0, MAX_CREDENTIALS).map((c) => ({
    id: /^[a-f0-9]{12}$/.test(String(c?.id)) ? c.id : randomBytes(6).toString("hex"),
    title: clean(c?.title, 120), issuer: clean(c?.issuer, 80), year: CREDENTIAL_YEARS.includes(String(c?.year)) ? String(c.year) : "",
    vis: VIS.includes(c?.vis) ? c.vis : "public",
  }));
  const bad = items.findIndex((c) => c.title.length < 3);
  if (bad >= 0) return { errors: { [items[bad].id]: "Enter the name of the credential (at least 3 characters)." } };
  await updateBdp(me.id, (b) => ({ ...b, credentials: items }));
  await audit(me.id, "profile.credentials", `${items.length} items`);
  revalidatePath("/profile/credentials");
  return { ok: true };
}
