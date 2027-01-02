import "server-only";
// Enquiries (Figma Q1–Q3): visitors and members write to a member through the member's Passport.
// Privacy: the member's phone and email are never given to the sender. The sender's email reaches the member
// only with the sender's consent on the form. Replies go out by email from BECCI, not from the member's address.
import { createHmac } from "node:crypto";
import { db } from "./db";
import { audit } from "./auth";
import { nextNumber } from "./counter";
import { emailMember, sendEmail } from "./email";
import { notify } from "./people";
import { otpSecret } from "./secrets";

export const ENQ_TYPES = { product: "Product enquiry", service: "Service enquiry", partnership: "Partnership", general: "General" } as const;
export type EnqType = keyof typeof ENQ_TYPES;
export const ENQ_STATUSES = { new: "New", viewed: "Viewed", responded: "Responded", closed: "Closed", spam: "Spam" } as const;
export type EnqStatus = keyof typeof ENQ_STATUSES;

/** Limits (Figma Q1: "Limited to 5 enquiries per hour"). */
export const PER_SOURCE_HOUR = 5;
export const PER_EMAIL_DAY = 10;
export const PER_SENDER_TO_MEMBER_DAY = 3;
export const REPLIES_PER_ENQUIRY_DAY = 5;
export const REPLIES_PER_MEMBER_DAY = 30;

/** A keyed hash of the network address: enough to rate-limit, not enough to identify anyone. */
export const sourceHash = (ip: string) => createHmac("sha256", otpSecret()).update(`enquiry:${ip}`).digest("hex").slice(0, 32);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export type EnquiryInput = { name: string; business: string; email: string; type: string; about: string; subject: string; message: string; consent: boolean; website: string };
export type FieldErrors = Partial<Record<"name" | "email" | "type" | "subject" | "message" | "consent", string>>;

export function validateEnquiry(i: EnquiryInput, aboutOptions: string[]): FieldErrors {
  const e: FieldErrors = {};
  if (i.name.length < 2) e.name = "Enter your name.";
  if (!EMAIL.test(i.email)) e.email = "Enter an email address the member can reply to.";
  if (!(i.type in ENQ_TYPES)) e.type = "Choose the type of enquiry.";
  if (i.subject.length < 4) e.subject = "Add a short subject (at least 4 characters).";
  if (i.message.length < 10) e.message = "Write a message (at least 10 characters).";
  if (i.message.length > 1000) e.message = "Keep the message under 1,000 characters.";
  if (!i.consent) e.consent = "Tick the box so BECCI can pass your message and email to the member.";
  if (i.about && !aboutOptions.includes(i.about)) i.about = "";
  return e;
}

/** Rate limits. Returns minutes to wait when a limit is hit. */
export async function enquiryLimit(hash: string, email: string, toId: string): Promise<number | null> {
  const hour = new Date(Date.now() - 3600_000), dayAgo = new Date(Date.now() - 864e5);
  const [bySource, oldestHour] = await Promise.all([
    db.passportEnquiry.count({ where: { sourceHash: hash, createdAt: { gt: hour } } }),
    db.passportEnquiry.findFirst({ where: { sourceHash: hash, createdAt: { gt: hour } }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);
  if (bySource >= PER_SOURCE_HOUR) return Math.max(1, Math.ceil((oldestHour!.createdAt.getTime() + 3600_000 - Date.now()) / 60_000));
  const [byEmail, toMember] = await Promise.all([
    db.passportEnquiry.count({ where: { email, createdAt: { gt: dayAgo } } }),
    db.passportEnquiry.count({ where: { email, toId, createdAt: { gt: dayAgo } } }),
  ]);
  if (byEmail >= PER_EMAIL_DAY || toMember >= PER_SENDER_TO_MEMBER_DAY) return 60 * 24;
  return null;
}

export async function createEnquiry(toId: string, i: EnquiryInput, hash: string, fromMemberId: string | null) {
  const year = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).slice(0, 4);
  const ref = `ENQ-${year}-${String(await nextNumber(`enquiry-${year}`)).padStart(6, "0")}`;
  const e = await db.passportEnquiry.create({
    data: { ref, toId, fromMemberId, name: i.name, business: i.business, email: i.email.toLowerCase(), type: i.type, about: i.about, subject: i.subject, message: i.message, sourceHash: hash },
  });
  await emailMember(toId, "passportEnquiry", { from: i.business ? `${i.name} (${i.business})` : i.name, subject: i.subject, type: ENQ_TYPES[i.type as EnqType], ref }, { entity: `enquiry:${e.id}` });
  await notify(toId, `New enquiry: ${i.subject}`, `From ${i.name}. Read and reply in Enquiries.`, `/enquiries?id=${e.id}`);
  return e;
}

/** The member's own enquiry, or null. Reading a new one marks it viewed. */
export async function ownEnquiry(id: string, memberId: string) {
  const e = await db.passportEnquiry.findFirst({ where: { id, toId: memberId }, include: { replies: { orderBy: { createdAt: "asc" } } } });
  if (e && e.status === "new") { await db.passportEnquiry.update({ where: { id }, data: { status: "viewed", viewedAt: new Date() } }); e.status = "viewed"; }
  return e;
}

export async function replyToEnquiry(id: string, member: { id: string; name: string }, body: string, phone: string | null, passportUrl: string, memberLabel: string) {
  const e = await db.passportEnquiry.findFirst({ where: { id, toId: member.id } });
  if (!e) throw new Error("Enquiry not found.");
  if (e.status === "spam") throw new Error("This enquiry is marked as spam. Restore it before replying.");
  // Each reply emails the sender from BECCI's address, so replies are capped per enquiry and per member each day.
  const dayAgo = new Date(Date.now() - 86400_000);
  const [onThis, byMember] = await Promise.all([
    db.enquiryReply.count({ where: { enquiryId: id, createdAt: { gt: dayAgo } } }),
    db.enquiryReply.count({ where: { enquiry: { toId: member.id }, createdAt: { gt: dayAgo } } }),
  ]);
  if (onThis >= REPLIES_PER_ENQUIRY_DAY) throw new Error(`You can send up to ${REPLIES_PER_ENQUIRY_DAY} replies to one enquiry a day. Try again tomorrow.`);
  if (byMember >= REPLIES_PER_MEMBER_DAY) throw new Error(`You have sent ${REPLIES_PER_MEMBER_DAY} enquiry replies today. Try again tomorrow.`);
  await db.enquiryReply.create({ data: { enquiryId: id, body, sharedPhone: !!phone } });
  await db.passportEnquiry.update({ where: { id }, data: { status: "responded", respondedAt: new Date() } });
  await sendEmail("enquiryReply", { email: e.email, name: e.name }, { name: e.name, member: memberLabel, subject: e.subject, reply: body, ref: e.ref, passportUrl, ...(phone ? { phone } : {}) }, { entity: `enquiry-reply:${id}:${Date.now()}` });
  await audit(member.id, "enquiry:reply", e.ref, phone ? "shared business phone" : "");
}

export async function setEnquiryStatus(id: string, memberId: string, status: "closed" | "spam" | "viewed") {
  const e = await db.passportEnquiry.findFirst({ where: { id, toId: memberId } });
  if (!e) throw new Error("Enquiry not found.");
  await db.passportEnquiry.update({ where: { id }, data: { status, closedAt: status === "closed" ? new Date() : e.closedAt } });
  await audit(memberId, `enquiry:${status === "viewed" ? "reopen" : status}`, e.ref);
}
