// Figma 12 · T4 Account settings — Desktop (44:992) / Mobile (22:986). Same rows as the Account & privacy tab.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { Alert, GroupList, MemberPage } from "@/design/ui";
import { SETTINGS_DONE, accountGroups } from "./groups";

export const metadata: Metadata = { title: "Settings" };

export default async function Settings({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const m = await requireMember();
  const done = SETTINGS_DONE[(await searchParams).done ?? ""];
  return (
    <MemberPage crumb="Settings" title="Settings" lead="Account, security, privacy, communication and data.">
      {done && <Alert tone="success" title="Saved" className="mb-4">{done}</Alert>}
      <GroupList groups={await accountGroups(m)} />
    </MemberPage>
  );
}
