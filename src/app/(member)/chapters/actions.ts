"use server";
// Chapters — every action re-checks the session, membership and office-bearer role on the server.
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import * as ch from "@/lib/chapters";

const done = <T extends object>(r: T) => { if (!("error" in r)) revalidatePath("/chapters", "layout"); return r; };

export async function joinChapter(chapterId: number, message: string) {
  const me = await requireMember();
  return done(await ch.join(me, Number(chapterId), String(message ?? "")));
}
export async function withdrawRequest(chapterId: number) {
  const me = await requireMember();
  return done(await ch.cancelRequest(me, Number(chapterId)));
}
export async function leaveChapter(chapterId: number) {
  const me = await requireMember();
  return done(await ch.leave(me, Number(chapterId)));
}
export async function makeHome(chapterId: number) {
  const me = await requireMember();
  return done(await ch.setHome(me, Number(chapterId)));
}
export async function answerRequest(cmId: number, approve: boolean, note: string) {
  const me = await requireMember();
  return done(await ch.decide(me, Number(cmId), !!approve, String(note ?? "")));
}
export async function postToChapter(chapterId: number, title: string, body: string, pinned: boolean) {
  const me = await requireMember();
  return done(await ch.postAnnouncement(me, Number(chapterId), { title: String(title ?? ""), body: String(body ?? ""), pinned: !!pinned }));
}
export async function removePost(postId: number) {
  const me = await requireMember();
  return done(await ch.deleteAnnouncement(me, Number(postId)));
}
