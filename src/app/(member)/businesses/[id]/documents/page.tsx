// Figma I1 · Documents and rate cards (37:1713 desktop, 12:1258 mobile).
import { loadBiz } from "../load";
import { DocumentsView } from "./DocumentsView";

export const metadata = { title: "Documents · BECCI Digital Passport" };

export default async function Documents({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, crumb } = await loadBiz(params, searchParams);
  return <DocumentsView bizId={b.id} crumb={crumb("Documents")} docs={b.d.documents ?? []} />;
}
