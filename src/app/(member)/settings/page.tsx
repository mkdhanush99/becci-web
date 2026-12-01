// Figma 12 · T4 Account settings — Desktop (44:992) / Mobile (22:986)
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { maskMobile } from "@/lib/bdp";
import { Alert, GroupList, MemberPage, StatusPill } from "@/design/ui";

export const metadata: Metadata = { title: "Settings" };
const DONE: Record<string, string> = { mobile: "Your mobile number was changed.", email: "Your email was updated.", communication: "Your communication preferences were saved.", request: "Your request was sent. BECCI will review it within 30 days." };

export default async function Settings({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const m = await requireMember();
  const done = DONE[(await searchParams).done ?? ""];
  const [active, open] = await Promise.all([
    db.session.count({ where: { memberId: m.id, revokedAt: null } }),
    db.dataRequest.findFirst({ where: { memberId: m.id, status: "OPEN" } }),
  ]);
  const comms = JSON.parse(m.data || "{}").reg?.consentComms === "on";
  return (
    <MemberPage crumb="Settings" title="Settings" lead="Account, security, communication and data.">
      {done && <Alert tone="success" title="Saved" className="mb-4">{done}</Alert>}
      <GroupList groups={[
        { title: "Account", rows: [
          { title: "Mobile number", sub: `${maskMobile(m.mobile)} · change with OTP`, href: "/settings/mobile" },
          { title: "Email", sub: `${m.email} · not verified (optional)`, href: "/settings/email" },
          { title: "Language", sub: "English · Telugu coming (awaiting BECCI)", trailing: <StatusPill tone="neutral">Soon</StatusPill> },
        ] },
        { title: "Security", rows: [
          { title: "Devices and sessions", sub: `${active} active · sign out everywhere`, href: "/settings/devices" },
          { title: "Download my data", sub: "Copy of your profile (JSON)", href: "/settings/download", download: true },
        ] },
        { title: "Communication", rows: [
          { title: "Enquiry alerts", sub: "SMS and email · available with Enquiries", trailing: <StatusPill tone="neutral">Soon</StatusPill> },
          { title: "BECCI programme updates", sub: comms ? "On" : "Off", href: "/settings/communication" },
        ] },
        { title: "Data", rows: [
          open ? { title: `${open.kind === "DELETE" ? "Deletion" : "Deactivation"} requested`, sub: `Sent ${open.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} — reviewed by BECCI within 30 days`, trailing: <StatusPill tone="warning">In review</StatusPill> }
            : { title: "Deactivate or delete", sub: "Request — reviewed by BECCI within 30 days", href: "/settings/delete", danger: true },
        ] },
      ]} />
    </MemberPage>
  );
}
