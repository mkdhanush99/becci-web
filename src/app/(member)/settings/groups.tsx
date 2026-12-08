// Account & privacy rows, shared by /settings and the "Account & privacy" tab of My Profile & Membership.
// Every row links to an existing settings flow; nothing here changes data.
import { db } from "@/lib/db";
import { maskMobile } from "@/lib/bdp";
import { StatusPill } from "@/design/ui";

type M = { id: string; mobile: string; email: string; data: string | null };

export async function accountGroups(m: M) {
  const [active, open] = await Promise.all([
    db.session.count({ where: { memberId: m.id, revokedAt: null } }),
    db.dataRequest.findFirst({ where: { memberId: m.id, status: "OPEN" } }),
  ]);
  const comms = JSON.parse(m.data || "{}").reg?.consentComms === "on";
  return [
    { title: "Mobile and email", rows: [
      { title: "Mobile number", sub: `${maskMobile(m.mobile)} · change with OTP`, href: "/settings/mobile" },
      { title: "Email", sub: `${m.email} · not verified (optional)`, href: "/settings/email" },
      { title: "Language", sub: "English · Telugu coming (awaiting BECCI)", trailing: <StatusPill tone="neutral">Soon</StatusPill> },
    ] },
    { title: "Security and sessions", rows: [
      { title: "Devices and sessions", sub: `${active} active · sign out everywhere`, href: "/settings/devices" },
    ] },
    { title: "Privacy", rows: [
      { title: "Privacy controls", sub: "Who sees your contact details, profile fields and businesses", href: "/settings/privacy" },
    ] },
    { title: "Communication", rows: [
      { title: "Enquiry alerts", sub: "SMS and email · available with Enquiries", trailing: <StatusPill tone="neutral">Soon</StatusPill> },
      { title: "BECCI programme updates", sub: comms ? "On" : "Off", href: "/settings/communication" },
    ] },
    { title: "Your data", rows: [
      { title: "Download my data", sub: "Copy of your profile (JSON)", href: "/settings/download", download: true },
      open ? { title: `${open.kind === "DELETE" ? "Deletion" : "Deactivation"} requested`, sub: `Sent ${open.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" })} — reviewed by BECCI within 30 days`, trailing: <StatusPill tone="warning">In review</StatusPill> }
        : { title: "Deactivate or delete", sub: "Request — reviewed by BECCI within 30 days", href: "/settings/delete", danger: true },
    ] },
  ];
}

export const SETTINGS_DONE: Record<string, string> = { mobile: "Your mobile number was changed.", email: "Your email was updated.", communication: "Your communication preferences were saved.", request: "Your request was sent. BECCI will review it within 30 days." };
