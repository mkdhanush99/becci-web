// Meetings, Calendar, RSVP & QR Attendance domain types & parsers.
export type OneToOneStatus = "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
export type RsvpChoice = "GOING" | "MAYBE" | "DECLINED";

export type OneToOneData = {
  fromId: string;
  toId: string;
  fromName: string;
  toName: string;
  dateTime: string; // ISO or YYYY-MM-DDTHH:MM
  mode: "in_person" | "online";
  location: string;
  agenda: string;
  status: OneToOneStatus;
};

export type EventAttendanceState = {
  rsvps: Record<string, RsvpChoice>;
  attendance: Record<string, { name: string; at: string; method: "qr" | "admin" }>;
  qrToken: string;
};

export function parseOneToOne(p: { id: number; title: string; body: string; createdAt: Date }): (OneToOneData & { id: number; title: string; createdAt: string }) | null {
  try {
    const b = JSON.parse(p.body || "{}") as Partial<OneToOneData>;
    if (!b.fromId || !b.toId) return null;
    return {
      id: p.id,
      title: p.title,
      fromId: b.fromId,
      toId: b.toId,
      fromName: b.fromName || "BECCI member",
      toName: b.toName || "BECCI member",
      dateTime: b.dateTime || "",
      mode: b.mode === "online" ? "online" : "in_person",
      location: b.location || "",
      agenda: b.agenda || "",
      status: (["REQUESTED", "CONFIRMED", "COMPLETED", "CANCELLED"].includes(String(b.status)) ? b.status : "REQUESTED") as OneToOneStatus,
      createdAt: p.createdAt.toISOString(),
    };
  } catch {
    return null;
  }
}

export function parseEventState(body: string | undefined, fallbackToken = ""): EventAttendanceState {
  try {
    const j = JSON.parse(body || "{}") as Partial<EventAttendanceState>;
    return {
      rsvps: j.rsvps && typeof j.rsvps === "object" ? j.rsvps : {},
      attendance: j.attendance && typeof j.attendance === "object" ? j.attendance : {},
      qrToken: typeof j.qrToken === "string" && j.qrToken ? j.qrToken : fallbackToken,
    };
  } catch {
    return { rsvps: {}, attendance: {}, qrToken: fallbackToken };
  }
}
