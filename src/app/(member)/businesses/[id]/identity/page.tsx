// Figma G2 · Business identity with uploads + visibility (11:555 desktop, 34:1480 mobile).
import { loadBiz } from "../load";
import { IdentityForm } from "./IdentityForm";

export default async function Identity({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, setup, crumb } = await loadBiz(params, searchParams);
  const d = b.d;
  return <IdentityForm id={b.id} setup={setup} crumb={crumb("Identity")} primary={b.primary}
    v={{ name: b.name, brand: d.brand ?? "", website: d.website ?? "", websiteVis: d.websiteVis ?? "public", email: d.email ?? "", emailVis: d.emailVis ?? "request",
      phone: d.phone ?? "", phoneVis: d.phoneVis ?? "request", contact: d.contact ?? "", contactVis: d.contactVis ?? "members",
      established: d.established ?? "", teamSize: d.teamSize ?? "", hasLogo: !!d.logoDoc, hasCover: !!d.coverDoc }} />;
}
