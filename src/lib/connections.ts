// Private connection notes and follow-up reminders stored in Member.data.bdp.connectionNotes.

export type ConnectionNote = {
  note: string;
  followUpDate: string;
  tag: string;
  saved: boolean;
  updatedAt: string;
};

export type ConnectionNoteMap = Record<string, ConnectionNote>;

export function parseConnectionNotes(memberDataJson: string): ConnectionNoteMap {
  try {
    const parsed = JSON.parse(memberDataJson || "{}") as {
      bdp?: { connectionNotes?: Record<string, Partial<ConnectionNote>> };
    };
    const raw = parsed.bdp?.connectionNotes;
    if (!raw || typeof raw !== "object") return {};
    const out: ConnectionNoteMap = {};
    for (const [k, v] of Object.entries(raw)) {
      if (!v || typeof v !== "object") continue;
      out[k] = {
        note: typeof v.note === "string" ? v.note : "",
        followUpDate: typeof v.followUpDate === "string" ? v.followUpDate : "",
        tag: typeof v.tag === "string" ? v.tag : "",
        saved: Boolean(v.saved),
        updatedAt: typeof v.updatedAt === "string" ? v.updatedAt : "",
      };
    }
    return out;
  } catch {
    return {};
  }
}
