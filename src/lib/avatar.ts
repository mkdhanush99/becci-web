// Member profile photo: a cropped square JPEG/PNG stored as a private Document (kind "profile_photo").
// The member's data.bdp.photo = { id, v } points at it; it is served only to signed-in members and admins.
export type PhotoRef = { id: string; v: number };
export function photoOf(data: string | null | undefined): PhotoRef | null {
  try {
    const p = JSON.parse(data || "{}")?.bdp?.photo;
    return p && typeof p.id === "string" && typeof p.v === "number" ? { id: p.id, v: p.v } : null;
  } catch { return null; }
}
/** URL for <img>; the version busts caches after a change. */
export const avatarUrl = (memberId: string, data: string | null | undefined) => { const p = photoOf(data); return p ? `/api/avatar/${memberId}?v=${p.v}` : null; };
