// Chapter calendar: RSVP & QR attendance types and parsers. One-to-one meetings live in ./one-to-one.ts (Meeting table).
export type RsvpChoice = "GOING" | "MAYBE" | "DECLINED";

export type EventAttendanceState = {
  rsvps: Record<string, RsvpChoice>;
  attendance: Record<string, { name: string; at: string; method: "qr" | "admin" }>;
  qrToken: string;
};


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
