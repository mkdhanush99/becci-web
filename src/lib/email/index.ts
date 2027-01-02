import "server-only";
// Public entry point of the BECCI communication system. Triggers call these helpers; nothing else sends email.
import { fmtTemp, STATUS } from "../org";
import { enqueue } from "../outbox";
import { sendEmail } from "./send";
import { formatMemberNo } from "@/lib/member-no";

export { sendEmail, sendNow } from "./send";
export { adminAlert } from "./admin-alerts";

type M = { id?: string; name: string; email: string; mobile?: string | null; tempNo?: number | null; appRef?: string | null; memberNo?: number | null; category?: { name: string } | null };
const minute = () => new Date().toISOString().slice(0, 16);
const regIdOf = (m: M) => m.appRef || fmtTemp(m.tempNo) || "—";

/** Membership lifecycle email for a status change. `prev` lets reactivation be told apart from first activation. */
export async function statusEmail(m: M, status: string, note = "", prev = ""): Promise<void> {
  const to = { email: m.email, name: m.name, memberId: m.id };
  const e = { entity: `status:${status}:${minute()}` };
  switch (status) {
    case "TEMPORARY": return sendEmail("registration", to, { name: m.name, regId: regIdOf(m) }, { entity: "registration" });
    case "SUBMITTED":
      if (m.mobile) await enqueue({ kind: "application-sms", mobile: m.mobile, ref: regIdOf(m) });
      return sendEmail("applicationReceived", to, { name: m.name, regId: regIdOf(m) }, e);
    case "CLARIFICATION": return sendEmail("actionNeeded", to, { name: m.name, what: "Clarification needed on your application", note: note || undefined }, e);
    case "DOCS_REQUIRED": return sendEmail("actionNeeded", to, { name: m.name, what: "Additional documents are needed", note: note || undefined }, e);
    case "APPROVED": return sendEmail("approved", to, { name: m.name }, e);
    case "REJECTED": return sendEmail("rejected", to, { name: m.name, reason: note || "Not stated" }, e);
    case "HOLD": return sendEmail("suspended", to, { name: m.name, reason: note || STATUS.HOLD.msg, restored: false }, e);
    case "ACTIVE":
      if (prev === "HOLD") return sendEmail("suspended", to, { name: m.name, reason: note || "Your membership is active again.", restored: true }, e);
      // The welcome letter is sent once, and only when the membership status is actually ACTIVE.
      return sendEmail("welcome", to, { name: m.name, memberNo: formatMemberNo(m.memberNo) ?? undefined, category: m.category?.name }, { entity: "welcome" });
    default: {
      const s = STATUS[status];
      if (!s) return;
      return sendEmail("statusUpdate", to, { name: m.name, label: s.label, message: s.msg, note: note || undefined }, e);
    }
  }
}

type Data<K extends import("./templates").TemplateKey> = import("./templates").TemplateData<K>;
/** Email a member by id: name and address are looked up when it is sent (never passed around in actions). Await it. */
export function emailMember<K extends import("./templates").TemplateKey>(memberId: string, key: K, data: Omit<Data<K>, "name">, opts: Omit<import("./send").SendOpts, "attachments" | "retry"> = {}): Promise<void> {
  if (key === "otp") throw new Error("Sign-in codes are sent with sendNow, never stored");
  return enqueue({ kind: "member-email", key, memberId, data, opts });
}
