// Figma G4 · Constitution (34:1167 desktop, 11:1101 mobile).
import { loadBiz } from "../load";
import { ConstitutionForm } from "./ConstitutionForm";

export default async function Constitution({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, setup, crumb } = await loadBiz(params, searchParams);
  return <ConstitutionForm id={b.id} setup={setup} crumb={crumb("Constitution")} value={b.d.constitution ?? ""} />;
}
