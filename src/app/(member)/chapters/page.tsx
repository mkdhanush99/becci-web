// Chapters directory (/chapters): State → District → City, with the member's own chapters first.
import type { Metadata } from "next";
import { requireMember } from "@/lib/auth";
import { directory, MAX_CHAPTERS } from "@/lib/chapters";
import { ChaptersClient } from "./ChaptersClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Chapters" };

export default async function ChaptersPage() {
  const me = await requireMember();
  const { chapters, area } = await directory(me);
  return <ChaptersClient chapters={chapters} area={area} max={MAX_CHAPTERS} />;
}
