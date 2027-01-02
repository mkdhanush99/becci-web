import "server-only";
// Messages waiting to go out. The row is written before the reply to the member is sent, the message goes out right
// after it, and whatever is left (a restart, a provider that is down) is tried again every minute and at start-up.
// The content is encrypted while it waits and removed once the message is done. Sign-in codes never pass through here.
import { after } from "next/server";
import { decryptField, encryptField } from "./field-crypt";
import { db } from "./db";
import type { Recipient } from "./email/types";
import type { SendOpts } from "./email/send";
import type { TemplateData, TemplateKey } from "./email/templates";

export type Job =
  | { kind: "email"; key: TemplateKey; to: Recipient; data: unknown; opts: Omit<SendOpts, "attachments"> }
  | { kind: "member-email"; key: TemplateKey; memberId: string; data: unknown; opts: Omit<SendOpts, "attachments"> }
  | { kind: "application-sms"; mobile: string; ref: string }
  | { kind: "certificate"; certId: string; actorId: string; resend: boolean; attempt: number };

const LEASE = 5 * 60_000; // while one run is sending a message, no other run picks it up
const WAIT_MIN = [1, 5, 30, 120, 720]; // minutes before tries 2–6
const MAX_TRIES = WAIT_MIN.length + 1;

/** Returns "retry" when the message should be tried again. */
async function deliver(j: Job, again: boolean): Promise<"done" | "retry"> {
  if (j.kind === "application-sms") {
    return (await (await import("./sms")).sendApplicationReceivedSms(j.mobile, j.ref)) === "failed" ? "retry" : "done";
  }
  if (j.kind === "certificate") {
    const { deliverCertificate } = await import("./certificate-server");
    return (await deliverCertificate(j.certId, j.actorId, { resend: j.resend, attempt: j.attempt, retry: again })).status === "failed" ? "retry" : "done";
  }
  const { sendNow } = await import("./email/send");
  let to: Recipient, data = j.data as Record<string, unknown>;
  if (j.kind === "email") to = j.to;
  else {
    const m = await db.member.findUnique({ where: { id: j.memberId }, select: { id: true, name: true, email: true, role: true } });
    if (!m || m.role === "admin") return "done";
    to = { email: m.email, name: m.name, memberId: m.id };
    data = { ...data, name: m.name };
  }
  return (await sendNow(j.key, to, data as TemplateData<TemplateKey>, { ...j.opts, retry: again })).status === "failed" ? "retry" : "done";
}

async function runRow(id: number) {
  // Taking the row is one statement, so two runs never send the same message.
  const took = await db.outbox.updateMany({ where: { id, doneAt: null, nextAt: { lte: new Date() } }, data: { attempts: { increment: 1 }, nextAt: new Date(Date.now() + LEASE) } });
  if (!took.count) return;
  const row = await db.outbox.findUnique({ where: { id } });
  if (!row) return;
  let why = "";
  try {
    if (await deliver(JSON.parse(decryptField(row.payload)) as Job, row.attempts > 1) === "done") {
      await db.outbox.update({ where: { id }, data: { doneAt: new Date(), payload: "", error: "" } });
      return;
    }
    why = "not accepted by the provider";
  } catch (e) { why = (e as Error).name || "error"; console.error(`outbox: ${row.kind} not sent:`, (e as Error).message); }
  const last = row.attempts >= MAX_TRIES;
  await db.outbox.update({ where: { id }, data: last ? { doneAt: new Date(), payload: "", error: `gave up: ${why}`.slice(0, 120) } : { nextAt: new Date(Date.now() + WAIT_MIN[row.attempts - 1] * 60_000), error: why.slice(0, 120) } });
}

/** Stores the message, then sends it after the reply. Await it: when it returns, a restart no longer loses the message. */
export function enqueue(job: Job): Promise<void> {
  const row = db.outbox.create({ data: { kind: job.kind, payload: encryptField(JSON.stringify(job)) }, select: { id: true } });
  const send = async () => { try { await runRow((await row).id); } catch (e) { console.error("outbox:", (e as Error).message); } };
  try { after(send); } catch { void send(); } // outside a request: at once
  return row.then(() => undefined, (e) => console.error("outbox: message not stored:", (e as Error).message));
}

let draining = false;
/** Sends everything that is due. Also forgets finished rows after 30 days. */
export async function drainOutbox() {
  if (draining) return 0;
  draining = true;
  try {
    const due = await db.outbox.findMany({ where: { doneAt: null, nextAt: { lte: new Date() } }, orderBy: { id: "asc" }, take: 100, select: { id: true } });
    for (const r of due) await runRow(r.id);
    await db.outbox.deleteMany({ where: { doneAt: { lt: new Date(Date.now() - 30 * 86400_000) } } });
    return due.length;
  } finally { draining = false; }
}
