// Figma G5 · Registrations and identifiers, conditional and private (11:799 desktop, 34:1789 mobile stacked cards).
import { loadBiz } from "../load";
import { registrationsFor, registrationsLead } from "@/lib/business";
import { RegistrationsForm } from "./RegistrationsForm";

export default async function Registrations({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ setup?: string }> }) {
  const { b, setup, crumb } = await loadBiz(params, searchParams);
  const { main, other } = registrationsFor(b.d.constitution, b.d.categories);
  const row = (r: (typeof main)[number]) => ({ key: r.key, label: r.label, example: r.example, fixed: !!r.fixedVis, masked: b.d.regs?.[r.key]?.masked ?? null, verified: !!b.d.regs?.[r.key]?.verified, vis: b.d.regs?.[r.key]?.vis ?? (r.fixedVis ?? "private") });
  // Only masked values reach the browser; ciphertext never leaves the server.
  return <RegistrationsForm id={b.id} setup={setup} crumb={crumb("Registrations")} lead={registrationsLead(b.d.constitution, b.d.categories)}
    main={main.map(row)} other={other.map(row)} />;
}
