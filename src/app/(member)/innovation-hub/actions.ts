"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { audit, requireMember } from "@/lib/auth";
import { SAMPLE_MENTORS, SAMPLE_PROGRAMMES } from "@/lib/innovation-hub";

export async function applyProgramme(progId: string, note: string) {
  const me = await requireMember();
  const prog = SAMPLE_PROGRAMMES.find((p) => p.id === progId);
  if (!prog) return { error: "Programme not found." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const apps = Array.isArray(bdp.programmeApplications) ? (bdp.programmeApplications as { id: string; title: string; note: string; at: string }[]) : [];
  if (apps.some((a) => a.id === progId)) return { error: "You have already applied to this programme." };

  const next = [{ id: progId, title: prog.title, note: String(note ?? "").trim().slice(0, 400), at: new Date().toISOString() }, ...apps];
  await db.member.update({
    where: { id: me.id },
    data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, programmeApplications: next } }) },
  });
  await db.notification.create({
    data: { memberId: me.id, title: "Programme application recorded", body: prog.title, link: "/innovation-hub?tab=programmes" },
  });
  await audit(me.id, "innovation.programme_apply", progId);
  revalidatePath("/innovation-hub");
  return { ok: true as const };
}

export async function requestMentorship(mentorId: string, topic: string) {
  const me = await requireMember();
  const mentor = SAMPLE_MENTORS.find((m) => m.id === mentorId);
  if (!mentor) return { error: "Mentor not found." };
  const t = String(topic ?? "").trim().slice(0, 300);
  if (t.length < 5) return { error: "Describe what guidance you are looking for (at least 5 characters)." };

  let parsed: { reg?: Record<string, unknown>; bdp?: Record<string, unknown> } = {};
  try { parsed = JSON.parse(me.data || "{}"); } catch { parsed = {}; }
  const bdp = parsed.bdp ?? {};
  const reqs = Array.isArray(bdp.mentorshipRequests) ? (bdp.mentorshipRequests as { id: string; mentor: string; topic: string; at: string }[]) : [];

  const next = [{ id: mentorId, mentor: mentor.name, topic: t, at: new Date().toISOString() }, ...reqs].slice(0, 20);
  await db.member.update({
    where: { id: me.id },
    data: { data: JSON.stringify({ ...parsed, bdp: { ...bdp, mentorshipRequests: next } }) },
  });
  await audit(me.id, "innovation.mentorship_request", mentorId);
  revalidatePath("/innovation-hub");
  return { ok: true as const };
}
