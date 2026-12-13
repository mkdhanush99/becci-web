// One chapter (/chapters/<slug>): meetings, announcements, office-bearers and members.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { detail } from "@/lib/chapters";
import { ChapterClient } from "./ChapterClient";
import { headOf } from "@/lib/chapter-head";
import { ButtonLink } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chapter" };

export default async function ChapterPage({ params }: { params: Promise<{ slug: string }> }) {
  const me = await requireMember();
  const slug = (await params).slug;
  const d = await detail(me.id, slug);
  if (!d) notFound();
  const head = await headOf(me.id, slug);
  return (
    <>
      {head && <div className="px-4 pt-4 sm:px-6 lg:px-8"><ButtonLink href={`/chapters/${slug}/renewals`} variant="secondary" icon="arrow-right" data-head-tools>Renewals and event charges</ButtonLink></div>}
      <ChapterClient d={d} meId={me.id} />
    </>
  );
}
