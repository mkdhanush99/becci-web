// Shared types, constants, and safe parsers for Business Requirements Exchange & Partnerships.

export const PARTNERSHIP_TYPES = [
  "Joint venture",
  "Distribution partnership",
  "Dealer & distributor network",
  "Supplier partnership",
  "Manufacturing collaboration",
  "Business expansion",
  "Strategic alliance",
] as const;

export const REQ_MODES = ["Product", "Service"] as const;
export type ReqMode = (typeof REQ_MODES)[number];

export const REQ_STATUSES = ["OPEN", "IN_PROGRESS", "FULFILLED", "CLOSED"] as const;
export type ReqStatus = (typeof REQ_STATUSES)[number];

export type ReqMeta = {
  productOrService: ReqMode;
  expectedDate: string;
  reqStatus: ReqStatus;
};

export type PartnerMeta = {
  partnershipType: string;
  capabilities: string;
};

export type PartnerReqStatus = "PENDING" | "ACCEPTED" | "DECLINED";

export type PartnerReqData = {
  listingId: number;
  listingTitle: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  partnershipType: string;
  message: string;
  status: PartnerReqStatus;
  note?: string;
  createdAt: string;
  decidedAt?: string;
};

export function parseReqMeta(json?: string | null): ReqMeta {
  try {
    const p = JSON.parse(json || "{}") as Partial<ReqMeta>;
    return {
      productOrService: p.productOrService === "Service" ? "Service" : "Product",
      expectedDate: typeof p.expectedDate === "string" ? p.expectedDate : "",
      reqStatus: REQ_STATUSES.includes(p.reqStatus as ReqStatus) ? (p.reqStatus as ReqStatus) : "OPEN",
    };
  } catch {
    return { productOrService: "Product", expectedDate: "", reqStatus: "OPEN" };
  }
}

export function parsePartnerMeta(json?: string | null): PartnerMeta {
  try {
    const p = JSON.parse(json || "{}") as Partial<PartnerMeta>;
    return {
      partnershipType: typeof p.partnershipType === "string" && p.partnershipType ? p.partnershipType : PARTNERSHIP_TYPES[0],
      capabilities: typeof p.capabilities === "string" ? p.capabilities : "",
    };
  } catch {
    return { partnershipType: PARTNERSHIP_TYPES[0], capabilities: "" };
  }
}

export function parsePartnerReq(json?: string | null): PartnerReqData | null {
  try {
    const p = JSON.parse(json || "{}") as Partial<PartnerReqData>;
    if (!p.listingId || !p.fromId || !p.toId) return null;
    return {
      listingId: Number(p.listingId),
      listingTitle: p.listingTitle ?? "",
      fromId: p.fromId,
      fromName: p.fromName ?? "",
      toId: p.toId,
      toName: p.toName ?? "",
      partnershipType: p.partnershipType ?? "",
      message: p.message ?? "",
      status: p.status === "ACCEPTED" || p.status === "DECLINED" ? p.status : "PENDING",
      note: p.note,
      createdAt: p.createdAt ?? new Date().toISOString(),
      decidedAt: p.decidedAt,
    };
  } catch {
    return null;
  }
}
