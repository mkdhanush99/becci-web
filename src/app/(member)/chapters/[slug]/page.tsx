// One chapter (/chapters/<slug>): meetings, announcements, office-bearers and members.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { detail } from "@/lib/chapters";
import { ChapterClient } from "./ChapterClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chapter" };

export default async function ChapterPage({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireMember();
  const d = await detail(me.id, (await params).slug);
  if (!d) notFound();
  return <ChapterClient d={d} meId={me.id} />;
}
