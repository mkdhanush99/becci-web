import type { Metadata } from "next";
import { cookies } from "next/headers";
import RegistrationWizard from "./RegistrationWizard";
export const metadata: Metadata = { title: "Register" };

// After DigiLocker, the return route leaves the mapped fields in a short-lived httpOnly cookie for this page only.
export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string; dl?: string }> }) {
  const sp = await searchParams;
  let prefill: Record<string, string> | null = null;
  if (sp.from === "digilocker") {
    try { prefill = JSON.parse(Buffer.from((await cookies()).get("becci_dl_prefill")?.value || "", "base64url").toString() || "null"); } catch { prefill = null; }
  }
  const dlError = ["consent", "limit", "start", "config", "fetch", "missing"].includes(sp.dl ?? "") ? sp.dl! : null;
  return <RegistrationWizard prefill={prefill} dlError={dlError} />;
}
