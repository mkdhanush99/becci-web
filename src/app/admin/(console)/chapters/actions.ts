"use server";
// Chapters (admin). Membership operations permission (Super admin, Membership officer); every change audited.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import * as ch from "@/lib/chapters";

export type CState = { error?: string; field?: string; values?: ch.ChapterInput; ok?: string } | null;
const val = (fd: FormData): ch.ChapterInput => ({
  name: String(fd.get("name") ?? ""), level: String(fd.get("level") ?? ""), state: String(fd.get("state") ?? ""), district: String(fd.get("district") ?? ""),
  city: String(fd.get("city") ?? ""), parentId: String(fd.get("parentId") ?? ""), description: String(fd.get("description") ?? ""), rhythm: String(fd.get("rhythm") ?? ""),
  venue: String(fd.get("venue") ?? ""), joinMode: String(fd.get("joinMode") ?? ""), status: String(fd.get("status") ?? ""), bizSeats: String(fd.get("bizSeats") ?? "0"),
});
const refresh = (id?: number) => { revalidatePath("/admin/chapters"); if (id) revalidatePath(`/admin/chapters/${id}`); revalidatePath("/chapters", "layout"); };

export async function createChapterAction(_: CState, fd: FormData): Promise<CState> {
  const a = await requireAdmin("operations");
  const r = await ch.saveChapter(a.id, null, val(fd));
  if ("error" in r) return r;
  refresh(r.id);
  redirect(`/admin/chapters/${r.id}?done=created`);
}

export async function updateChapterAction(id: number, _: CState, fd: FormData): Promise<CState> {
  const a = await requireAdmin("operations");
  const r = await ch.saveChapter(a.id, Number(id), val(fd));
  if ("error" in r) return r;
  refresh(id);
  return { ok: "Chapter saved" };
}

export async function addMemberAction(id: number, _: CState, fd: FormData): Promise<CState> {
  const a = await requireAdmin("operations");
  const r = await ch.adminAdd(a.id, Number(id), String(fd.get("who") ?? ""), String(fd.get("role") ?? "member"));
  if ("error" in r) return r;
  refresh(id);
  return { ok: `${r.name} added` };
}

export async function setRoleAction(chapterId: number, cmId: number, role: string) {
  const a = await requireAdmin("operations");
  const r = await ch.adminSetRole(a.id, Number(cmId), String(role));
  refresh(chapterId);
  return r;
}

export async function removeMemberAction(chapterId: number, cmId: number, reason: string) {
  const a = await requireAdmin("operations");
  const r = await ch.adminRemove(a.id, Number(cmId), String(reason ?? ""));
  refresh(chapterId);
  return r;
}

export async function decideAction(chapterId: number, cmId: number, approve: boolean, note: string) {
  const a = await requireAdmin("operations");
  const r = await ch.decide(a, Number(cmId), !!approve, String(note ?? ""), true);
  refresh(chapterId);
  return r;
}

export async function deletePostAction(chapterId: number, postId: number) {
  const a = await requireAdmin("operations");
  const r = await ch.deleteAnnouncement(a, Number(postId), true);
  refresh(chapterId);
  return r;
}
