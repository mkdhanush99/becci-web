// Home screen state (mobile UX): which of the seven membership situations the member is in, the one next action,
// and the journey stepper. Pure — every input is read from saved records by the caller (src/lib/home-state-server.ts);
// nothing here invents a payment or a verification result. The backend workflow is the source of truth:
//   TEMPORARY → (profile, KYC optional) → apply → SUBMITTED/UNDER_VERIFICATION/RECOMMENDED → [CLARIFICATION/DOCS_REQUIRED]
//   → APPROVED → Cashfree order PAID (or a full waiver) → ACTIVE (membership number) → certificate issued.

export type HomeKey =
  | "A_registration" // registered, membership not applied: finish the profile, then apply
  | "B_review" // application submitted, BECCI reviewing
  | "C_kyc" // the next required step is identity verification
  | "D_info" // BECCI asked for more information
  | "E_payment" // approved, payment due
  | "E_processing" // approved, a payment attempt was started in the last 30 minutes and is not settled yet
  | "F_activating" // payment recorded as paid, membership not active yet
  | "G_active" // active member
  | "G_renew" // active and due within 30 days, or expired
  | "closed"; // rejected, suspended or cancelled

export type StepState = "done" | "current" | "todo" | "blocked";
export type Stepper = { key: string; label: string; state: StepState; note?: string }[];

export type HomeInput = {
  status: string;
  statusNote: string;
  registered: boolean;
  /** The member's next unfinished onboarding step before applying (from loadJourney), or null when all are done. */
  next: { key: string; title: string; href: string; cta: string } | null;
  profileDone: boolean;
  kyc: boolean;
  appRef: string | null;
  submittedAt: Date | null;
  /** Latest Cashfree checkout attempt for joining, if any. */
  order: { status: string; createdAt: Date; amount: number } | null;
  /** A non-voided Payment row for joining exists (Secretariat-recorded or Cashfree-settled). */
  paid: boolean;
  /** Price the member would pay for each plan they can buy now (offerFor), cheapest first. */
  offers: { plan: string; fee: number; waived: number; amount: number; why: string }[];
  memberNo: string | null;
  validUntil: Date | null;
  lifetime: boolean;
  daysLeft: number | null;
  certificate: "issued" | "pending" | "none";
  now: Date;
};

export type HomeState = {
  key: HomeKey;
  letter: "A" | "B" | "C" | "D" | "E" | "F" | "G" | "-";
  tone: "neutral" | "info" | "success" | "warning" | "error";
  status: string; // short status line ("Application under review")
  title: string; // the answer to "what is my status?"
  body: string; // what it means and what happens next
  cta: { label: string; href: string } | null; // the one next action
  secondary: { label: string; href: string } | null;
  reason?: string; // admin's reason (D)
  amounts?: { plan: string; fee: number; waived: number; amount: number; why: string }[]; // E
  progress?: { done: number; total: number }; // A
  stepper: Stepper;
};

const PENDING = ["SUBMITTED", "UNDER_VERIFICATION", "RECOMMENDED"];
const INFO = ["CLARIFICATION", "DOCS_REQUIRED"];
const PROCESSING_MS = 30 * 60_000;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The membership journey as BECCI runs it. Steps after the current one stay neutral; a step that cannot start yet says why. */
export function stepper(i: HomeInput): Stepper {
  const s = i.status;
  const applied = s !== "TEMPORARY" && s !== "OTP_PENDING" && s !== "DRAFT";
  const approved = s === "APPROVED" || s === "ACTIVE" || s === "EXPIRED";
  const active = s === "ACTIVE" || s === "EXPIRED";
  const closed = ["REJECTED", "HOLD", "CANCELLED"].includes(s);
  const rows: { key: string; label: string; done: boolean; blocked?: string }[] = [
    { key: "register", label: "Registration", done: i.registered || applied },
    { key: "profile", label: "Profile", done: i.profileDone || applied },
    { key: "kyc", label: "Identity verified", done: i.kyc },
    { key: "apply", label: "Application", done: applied },
    { key: "review", label: "BECCI review", done: approved, blocked: applied ? undefined : "Starts when you apply" },
    { key: "payment", label: "Payment", done: active || i.paid, blocked: approved ? undefined : "Opens after BECCI approves" },
    { key: "active", label: "Active member", done: active && s === "ACTIVE", blocked: approved && !(active || i.paid) ? "After payment is confirmed" : undefined },
  ];
  // KYC is optional for applying: it never blocks the steps after it, and an unfinished KYC is not "current"
  // once the member has applied — it stays a neutral to-do.
  let current = false;
  return rows.map((r) => {
    if (r.done) return { key: r.key, label: r.label, state: "done" as const };
    if (closed) return { key: r.key, label: r.label, state: "blocked" as const, note: "Membership closed" };
    if (r.key === "kyc" && applied) return { key: r.key, label: r.label, state: "todo" as const, note: "Optional" };
    if (!current && !r.blocked) { current = true; return { key: r.key, label: r.label, state: "current" as const, note: r.key === "review" ? "In progress" : undefined }; }
    return { key: r.key, label: r.label, state: r.blocked ? "blocked" as const : "todo" as const, note: r.blocked };
  });
}

export function homeState(i: HomeInput): HomeState {
  const st = stepper(i);
  const s = i.status;
  const base = { stepper: st, secondary: null as HomeState["secondary"] };
  const ref = [i.appRef ? `Ref ${i.appRef}` : "", i.submittedAt ? `submitted ${day(i.submittedAt)}` : ""].filter(Boolean).join(" · ");

  if (s === "ACTIVE" || s === "EXPIRED") {
    const renew = s === "EXPIRED" || (!i.lifetime && i.daysLeft !== null && i.daysLeft <= 30);
    const validity = i.lifetime ? "Lifetime membership" : i.validUntil ? `${s === "EXPIRED" ? "Ended" : "Valid until"} ${day(i.validUntil)}` : "";
    if (renew) return { ...base, key: "G_renew", letter: "G", tone: "warning", status: s === "EXPIRED" ? "Membership ended" : "Renewal due",
      title: s === "EXPIRED" ? "Your membership has ended" : `Your membership renews in ${Math.max(0, i.daysLeft ?? 0)} day${i.daysLeft === 1 ? "" : "s"}`,
      body: [i.memberNo, validity].filter(Boolean).join(" · ") + ". Renew online in a minute; nothing else changes.",
      cta: { label: "Renew membership", href: "/upgrade" }, secondary: i.memberNo ? { label: "Digital ID", href: "/profile/card" } : null };
    return { ...base, key: "G_active", letter: "G", tone: "success", status: "Active member",
      title: i.memberNo ? `Member ${i.memberNo}` : "You are an active BECCI member",
      body: [validity, i.certificate === "issued" ? "Certificate issued" : i.certificate === "pending" ? "Certificate is being prepared" : ""].filter(Boolean).join(" · ") || "Member services are open.",
      cta: { label: "Show my Digital ID", href: "/profile/card" },
      secondary: i.certificate === "issued" ? { label: "Certificate", href: "/certificate" } : { label: "Discover", href: "/discover" } };
  }

  if (s === "APPROVED") {
    if (i.paid || i.order?.status === "PAID") return { ...base, key: "F_activating", letter: "F", tone: "info", status: "Payment received",
      title: "Payment received — activating your membership",
      body: "Your payment is recorded. BECCI issues your membership number as soon as it is confirmed; you will get an SMS and email. There is nothing more to pay.",
      cta: { label: "View membership status", href: "/apply" } };
    const processing = !!i.order && i.order.status === "CREATED" && i.now.getTime() - i.order.createdAt.getTime() < PROCESSING_MS;
    if (processing) return { ...base, key: "E_processing", letter: "E", tone: "info", status: "Payment in progress",
      title: "Your payment is being confirmed",
      body: "If you completed the payment, it is confirmed with Cashfree in a few minutes and your membership activates on its own. Please don’t pay again. If you closed the payment page without paying, you can try again.",
      cta: { label: "Check payment status", href: "/upgrade" } };
    const free = i.offers.length > 0 && i.offers.every((o) => o.amount <= 0);
    const failed = !!i.order && ["FAILED", "USER_DROPPED", "EXPIRED"].includes(i.order.status);
    return { ...base, key: "E_payment", letter: "E", tone: "warning", status: "Approved · payment due",
      title: free ? "Approved — your fee is waived" : "Approved — complete your membership payment",
      body: free ? "BECCI has waived your joining fee. Choose your plan to activate your membership; nothing is charged."
        : `${failed ? "Your last payment attempt did not go through and nothing was charged. " : ""}Choose your plan and pay online. Your membership number is issued as soon as Cashfree confirms the payment.`,
      cta: { label: free ? "Activate membership" : "Complete membership payment", href: "/upgrade" },
      amounts: i.offers };
  }

  if (INFO.includes(s)) return { ...base, key: "D_info", letter: "D", tone: "error", status: "Action needed",
    title: "BECCI needs more information",
    body: "Update your application and resubmit. It goes back into review straight away.",
    reason: i.statusNote || undefined,
    cta: { label: "Update application", href: "/app" } };

  if (PENDING.includes(s)) return { ...base, key: "B_review", letter: "B", tone: "info", status: "Application under review",
    title: "BECCI is reviewing your application",
    body: `Nothing is needed from you now. You will hear by SMS, email and a notification when it moves.${ref ? ` ${ref}.` : ""}`,
    cta: { label: "View application status", href: "/apply" },
    secondary: !i.kyc ? { label: "Verify identity (optional)", href: "/onboarding/verify" } : null };

  if (["REJECTED", "HOLD", "CANCELLED"].includes(s)) return { ...base, key: "closed", letter: "-", tone: "error",
    status: s === "REJECTED" ? "Not approved" : s === "HOLD" ? "Suspended" : "Cancelled",
    title: s === "REJECTED" ? "Your application was not approved" : "Your membership is not active",
    body: i.statusNote || "Contact BECCI support for help with your membership.",
    cta: { label: "Contact support", href: "/support" } };

  // Not applied yet (TEMPORARY and earlier).
  const done = st.filter((x) => x.state === "done").length;
  if (i.next?.key === "verify" && !i.kyc) return { ...base, key: "C_kyc", letter: "C", tone: "warning", status: "Verification pending",
    title: "Verify your identity",
    body: "A quick DigiLocker check confirms your name and address. Your Aadhaar number and photo are never stored. You can also apply first and verify later.",
    cta: { label: "Verify with DigiLocker", href: i.next.href },
    secondary: { label: "Apply for membership", href: "/apply" },
    progress: { done, total: st.length } };
  const applyNow = !i.next || i.next.key === "membership";
  return { ...base, key: "A_registration", letter: "A", tone: "neutral", status: "Registration in progress",
    title: applyNow ? "Apply for BECCI membership" : "Finish your registration",
    body: applyNow ? "Your registration is complete. Apply in one step — BECCI reviews it, and you pay only after approval."
      : `Next: ${i.next!.title.toLowerCase()}. Then apply for membership — you pay only after BECCI approves.`,
    cta: applyNow ? { label: "Apply for membership", href: "/apply" } : { label: "Continue registration", href: i.next!.href },
    progress: { done, total: st.length } };
}

export const formatInr = inr;
