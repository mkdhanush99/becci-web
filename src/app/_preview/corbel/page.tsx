// Component preview for the Corbel sales dashboard (src/components/ui). Sample data only, so it is
// not linked from the portal. It sits in a private folder (_preview), so it is not a route and is not in any build;
// to look at it locally, move the folder back under src/app/ds/.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Demo from "@/components/ui/corbel-sales-dashboard.demo";

export const metadata: Metadata = { title: "Corbel dashboard preview", robots: { index: false, follow: false } };

export default function CorbelPreview() {
  if (process.env.APP_ENV === "production") notFound();
  return <Demo />;
}
