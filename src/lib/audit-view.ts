import "server-only";
// Figma U6 — audit log view: filters, readable actions and targets. Entries are append-only (no edit/delete anywhere).
import { db } from "./db";
import { level } from "./admin-roles";
import { registrationId } from "./bdp";

export const ACTION_GROUPS: Record<string, { label: string; prefixes: string[] }> = {
  reveal: { label: "sensitive reveal", prefixes: ["reveal:"] },
  moderation: { label: "moderation", prefixes: ["moderation:", "market.", "listing:"] },
  members: { label: "member status", prefixes: ["member:", "status:", "document:", "community:"] },
  masterdata: { label: "master data", prefixes: ["category:", "community:", "masterdata:"] },
  membership: { label: "membership and payments", prefixes: ["membership:"] },
  verification: { label: "verification", prefixes: ["verification:", "idspay:"] },
  events: { label: "events", prefixes: ["event.", "meeting.create", "meeting.qr_enable"] },
  meetings: { label: "1:1 meetings", prefixes: ["one2one."] },
  messages: { label: "Direct messages", prefixes: ["dm.", "push."] },
  chapters: { label: "Chapters", prefixes: ["chapter."] },
  admins: { label: "admin access", prefixes: ["admin:", "adminuser:"] },
  config: { label: "system configuration", prefixes: ["config:"] },
  export: { label: "export", prefixes: ["members:export", "audit:export", "export"] },
};
const RANGES: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };

const HUMAN: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^reveal:(\w+)$/, (m) => `Revealed field: ${m[1]}`],
  [/^moderation:hide$/, () => "Moderation: hide + request correction"],
  [/^moderation:(\w+)$/, (m) => `Moderation: ${m[1]}`],
  [/^member:suspend$/, () => "Account suspended"], [/^member:restore$/, () => "Account restored"],
  [/^member:flag_duplicate$/, () => "Flagged possible duplicate"], [/^member:note$/, () => "Internal note added"],
  [/^status:(\w+)→(\w+)$/, (m) => `Status ${m[1].toLowerCase()} → ${m[2].toLowerCase()}`],
  [/^admin:signin$/, () => "Admin signed in"], [/^admin:mfa_enrolled$/, () => "Authenticator enrolled"], [/^admin:mfa_failed$/, () => "Authenticator code failed"],
  [/^adminuser:(\w+)$/, (m) => `Admin user: ${m[1].replace(/_/g, " ")}`],
  [/^members:export$/, () => "Member list exported"], [/^audit:export$/, () => "Audit log exported"],
  [/^membership:activate$/, () => "Membership activated"], [/^membership:renew$/, () => "Membership renewed"],
  [/^membership:correct_term$/, () => "Membership term corrected"], [/^membership:payment$/, () => "Payment recorded"],
  [/^membership:payment_void$/, () => "Payment record voided"], [/^membership:expire$/, () => "Membership expired"],
  [/^visitor\.invite$/, () => "Invited a visitor"], [/^visitor\.send_sms$/, () => "Visitor invitation SMS"], [/^visitor\.send_email$/, () => "Visitor invitation email"],
  [/^visitor\.opt_out$/, () => "Visitor stopped invitations"], [/^visitor\.followup$/, () => "Visitor follow-up saved"],
  [/^verification:request$/, () => "Verification requested"], [/^verification:withdraw$/, () => "Verification request cancelled"],
  [/^verification:approve$/, () => "Verification approved (badge added)"], [/^verification:reupload$/, () => "Verification: new document asked"],
  [/^verification:reject$/, () => "Verification rejected"], [/^verification:revoke$/, () => "Verification badge withdrawn"],
  [/^verification:view_doc$/, () => "Opened a verification document"], [/^verification:register_check(:cached)?$/, () => "Government register lookup"],
  [/^one2one\.request$/, () => "Requested a 1:1 meeting"], [/^one2one\.accept$/, () => "Accepted a 1:1 meeting"], [/^one2one\.decline$/, () => "Declined a 1:1 meeting"],
  [/^one2one\.propose$/, () => "Proposed a new 1:1 time"], [/^one2one\.cancel$/, () => "Cancelled a 1:1 meeting"], [/^one2one\.complete$/, () => "Marked a 1:1 as met"],
  [/^analytics\.export$/, () => "Downloaded analytics CSV"],
  [/^invoice\.profile$/, () => "Saved invoice business details"], [/^invoice\.issue$/, () => "Issued a GST invoice"], [/^invoice\.delete_draft$/, () => "Deleted a draft invoice"],
  [/^invoice\.email$/, () => "Emailed an invoice to a customer"], [/^invoice\.paid$/, () => "Marked an invoice paid"], [/^invoice\.unpaid$/, () => "Marked an invoice unpaid"],
  [/^invoice\.cancel$/, () => "Cancelled an invoice"], [/^invoice\.credit_note$/, () => "Issued a credit note"], [/^invoice\.credit_cancel$/, () => "Cancelled a credit note"],
  [/^invoice\.payment_record$/, () => "Recorded a payment on an invoice"], [/^invoice\.payment_confirm$/, () => "Confirmed a customer's payment"], [/^invoice\.payment_reject$/, () => "Marked a reported payment not received"],
  [/^invoice\.payment_remove$/, () => "Removed a recorded payment"], [/^invoice\.payment_reported$/, () => "Customer reported paying an invoice"],
  [/^monitoring\.run$/, () => "Ran monitoring checks"], [/^monitoring\.resolve_error$/, () => "Marked an error resolved"], [/^monitoring\.resolve_incident$/, () => "Closed an incident"],
  [/^chapter\.create$/, () => "Created a chapter"], [/^chapter\.update$/, () => "Updated a chapter"], [/^chapter\.join$/, () => "Joined a chapter"],
  [/^chapter\.join_request$/, () => "Asked to join a chapter"], [/^chapter\.request_withdraw$/, () => "Withdrew a chapter request"], [/^chapter\.approve$/, () => "Approved a chapter join request"],
  [/^chapter\.decline$/, () => "Declined a chapter join request"], [/^chapter\.leave$/, () => "Left a chapter"], [/^chapter\.home$/, () => "Changed home chapter"],
  [/^chapter\.post$/, () => "Posted a chapter announcement"], [/^chapter\.post_delete$/, () => "Removed a chapter announcement"], [/^chapter\.add_member$/, () => "Added a member to a chapter"],
  [/^chapter\.role$/, () => "Changed a chapter role"], [/^chapter\.remove_member$/, () => "Removed a member from a chapter"],
  [/^dm\.block$/, () => "Blocked a member in Messages"], [/^dm\.unblock$/, () => "Unblocked a member in Messages"], [/^dm\.report$/, () => "Reported a direct message"],
  [/^dm\.settings$/, () => "Changed chat privacy settings"], [/^push\.subscribe$/, () => "Turned on push notifications"], [/^push\.unsubscribe$/, () => "Turned off push notifications"],
  [/^event\.create$/, () => "Event created"], [/^event\.cancel$/, () => "Event cancelled"], [/^event\.qr_enable$/, () => "Shared check-in QR enabled"],
  [/^event\.checkin_pass$/, () => "Checked a member in (entry pass)"], [/^event\.checkin_admin$/, () => "Checked a member in (register)"],
  [/^event\.qr_checkin$/, () => "Checked in with the shared QR"], [/^event\.rsvp_going$/, () => "Registered for an event"], [/^event\.rsvp_declined$/, () => "Cancelled event registration"], [/^event\.rsvp_maybe$/, () => "Replied maybe to an event"],
  [/^member:edit$/, () => "Edited member details"], [/^member:edit_mobile$/, () => "Changed a member's mobile"], [/^member:delete$/, () => "Deleted a member account"], [/^config:visibility$/, () => "Changed system configuration"],
  [/^enquiry:reply$/, () => "Replied to an enquiry"], [/^enquiry:closed$/, () => "Enquiry closed"], [/^enquiry:spam$/, () => "Enquiry reported as spam"], [/^enquiry:reopen$/, () => "Enquiry reopened"],
];
export const humanAction = (a: string) => { for (const [re, f] of HUMAN) { const m = a.match(re); if (m) return f(m); } return a; };

export type AuditFilter = { range?: string; actor?: string; action?: string; member?: string };

export async function auditRows(viewer: { id: string; adminRole: string }, f: AuditFilter, take = 300, skip = 0) {
  const own = level(viewer.adminRole, "audit") === "own";
  const days = RANGES[f.range ?? "7d"];
  const group = f.action ? ACTION_GROUPS[f.action] : undefined;
  let memberIds: string[] | null = null;
  if (f.member?.trim()) {
    const q = f.member.trim();
    const all = await db.member.findMany({ where: { role: "member" }, select: { id: true, name: true, tempNo: true, data: true, submittedAt: true, createdAt: true } });
    memberIds = all.filter((m) => { const reg = JSON.parse(m.data || "{}").reg ?? {}; return [m.id, m.name, registrationId(m.tempNo, reg.state || reg.addrState || "", m.submittedAt ?? m.createdAt)].join(" ").toLowerCase().includes(q.toLowerCase()); }).map((m) => m.id);
  }
  const logs = await db.auditLog.findMany({
    where: {
      ...(days ? { at: { gte: new Date(Date.now() - days * 864e5) } } : {}),
      ...(own ? { actorId: viewer.id } : f.actor ? { actorId: f.actor } : {}),
      AND: [
        ...(group ? [{ OR: group.prefixes.map((p) => ({ action: { startsWith: p } })) }] : []),
        ...(memberIds ? [{ OR: memberIds.length ? memberIds.map((id) => ({ target: { contains: id } })) : [{ id: -1 }] }] : []),
      ],
    },
    orderBy: { at: "desc" }, take, skip,
  });
  const ids = [...new Set(logs.flatMap((l) => [l.actorId, ...(l.target.match(/c[a-z0-9]{20,}/g) ?? [])]))];
  const ms = await db.member.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, role: true, adminRole: true, tempNo: true, data: true, submittedAt: true, createdAt: true } });
  const by = new Map(ms.map((m) => [m.id, m]));
  const regOf = (id: string) => { const m = by.get(id); if (!m) return null; const reg = JSON.parse(m.data || "{}").reg ?? {}; return m.role === "admin" ? m.name : registrationId(m.tempNo, reg.state || reg.addrState || "", m.submittedAt ?? m.createdAt) || m.name; };
  return logs.map((l) => {
    const actor = by.get(l.actorId);
    return {
      id: l.id, at: l.at,
      actor: !actor ? "System" : actor.role === "admin" ? `${actor.name}${actor.adminRole ? ` (${actor.adminRole.replace(/_/g, " ")})` : ""}` : `Member · ${regOf(actor.id)}`,
      action: humanAction(l.action),
      target: l.target.replace(/c[a-z0-9]{20,}/g, (id) => regOf(id) ?? id),
      reason: l.reason,
    };
  });
}
export const auditActors = () => db.member.findMany({ where: { role: "admin" }, select: { id: true, name: true }, orderBy: { name: "asc" } });
