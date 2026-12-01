// Helpers for Events Management (capacity, cancellation, member/visitor registrations, attendance).

export type EventMeta = {
  capacity: number; // 0 = unlimited
  cancelled: boolean;
};

export type EventReg = {
  eventId: number;
  memberId: string;
  attendeeName: string;
  attendeeType: "MEMBER" | "VISITOR";
  visitorMobile?: string;
  status: "REGISTERED" | "CANCELLED" | "ATTENDED";
  registeredAt: string;
  attendedAt?: string;
};

export function parseEventMeta(json?: string | null): EventMeta {
  try {
    const p = JSON.parse(json || "{}") as Partial<EventMeta>;
    return {
      capacity: typeof p.capacity === "number" && p.capacity > 0 ? p.capacity : 0,
      cancelled: Boolean(p.cancelled),
    };
  } catch {
    return { capacity: 0, cancelled: false };
  }
}

export function parseEventReg(json?: string | null): EventReg | null {
  try {
    const p = JSON.parse(json || "{}") as Partial<EventReg>;
    if (!p.eventId || !p.memberId || !p.attendeeName) return null;
    return {
      eventId: Number(p.eventId),
      memberId: p.memberId,
      attendeeName: p.attendeeName,
      attendeeType: p.attendeeType === "VISITOR" ? "VISITOR" : "MEMBER",
      visitorMobile: p.visitorMobile,
      status: p.status === "CANCELLED" || p.status === "ATTENDED" ? p.status : "REGISTERED",
      registeredAt: p.registeredAt ?? new Date().toISOString(),
      attendedAt: p.attendedAt,
    };
  } catch {
    return null;
  }
}
