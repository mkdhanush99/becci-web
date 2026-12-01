// Figma G6 · Description (34:1334 desktop, 11:1156 mobile).
import { loadBiz } from "../load";
import { DescriptionForm } from "./DescriptionForm";

export default async function Description({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, setup, crumb } = await loadBiz(params, searchParams);
  return <DescriptionForm id={b.id} setup={setup} crumb={crumb("Description")} short={b.d.shortDesc ?? ""} full={b.d.fullDesc ?? ""} />;
}
