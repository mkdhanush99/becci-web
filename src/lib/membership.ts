// Helpers for Membership Management (IDs, validity dates, secretariat payment & renewal records).

export const fmtMemberId = (n?: number | null) =>
  n ? `BECCI-MEM-${String(n).padStart(6, "0")}` : "Pending assignment";

export function parseValidUntil(memberDataJson?: string | null): string {
  try {
    const d = JSON.parse(memberDataJson || "{}") as { bdp?: { membershipValidUntil?: string } };
    return typeof d.bdp?.membershipValidUntil === "string" ? d.bdp.membershipValidUntil : "";
  } catch {
    return "";
  }
}

export type PaymentRecord = {
  memberId: string;
  amount: number;
  reference: string;
  mode: string;
  note: string;
  recordedAt: string;
};

export function parsePaymentRecord(json?: string | null): PaymentRecord | null {
  try {
    const p = JSON.parse(json || "{}") as Partial<PaymentRecord>;
    if (!p.memberId || typeof p.amount !== "number") return null;
    return {
      memberId: p.memberId,
      amount: p.amount,
      reference: p.reference ?? "",
      mode: p.mode ?? "Secretariat",
      note: p.note ?? "",
      recordedAt: p.recordedAt ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export type RenewalReqData = {
  memberId: string;
  memberName: string;
  note: string;
  status: "OPEN" | "APPROVED" | "REJECTED";
  createdAt: string;
  resolvedAt?: string;
};

export function parseRenewalReq(json?: string | null): RenewalReqData | null {
  try {
    const p = JSON.parse(json || "{}") as Partial<RenewalReqData>;
    if (!p.memberId) return null;
    return {
      memberId: p.memberId,
      memberName: p.memberName ?? "",
      note: p.note ?? "",
      status: p.status === "APPROVED" || p.status === "REJECTED" ? p.status : "OPEN",
      createdAt: p.createdAt ?? new Date().toISOString(),
      resolvedAt: p.resolvedAt,
    };
  } catch {
    return null;
  }
}
