// Figma S6 PDF preview and download (19:1690 desktop; 41:3599 mobile, settings first).
import { getPassportHub, getPassportPreviewViews, getPassportView } from "@/lib/passport";
import { SECTION_LABELS } from "@/lib/passport-filter";
import { PdfClient } from "./PdfClient";

export const metadata = { title: "PDF Passport · BECCI Digital Passport" };

export default async function PassportPdfPage() {
  const [hub, views] = await Promise.all([getPassportHub(), getPassportPreviewViews()]);
  // Section lists come from the saved configuration, per audience (what the PDF will actually contain).
  const [pub, mem] = await Promise.all([getPassportView(hub.view.slug, { preview: "public" }), getPassportView(hub.view.slug, { preview: "member" })]);
  const labels = (r: typeof pub) => (r.kind === "view" ? r.view.sections.map((k) => SECTION_LABELS[k]) : []);
  return <PdfClient active={hub.view.status === "live"} pdf={hub.pdf} name={views.public.person.name} included={{ public: labels(pub), member: labels(mem) }} />;
}
