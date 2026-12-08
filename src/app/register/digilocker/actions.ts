"use server";
// Registration step 1: "Fill with DigiLocker". Sends the person to DigiLocker (IDSPay generateToken); they return to
// /register/digilocker/return, which fetches the details and pre-fills the form. Manual entry always remains.
import { redirect } from "next/navigation";
import { startDigilocker } from "@/lib/digilocker";

export async function startRegistrationDigilocker(fd: FormData) {
  if (!fd.get("dlConsent")) redirect("/register/details?dl=consent");
  const r = await startDigilocker("/register/digilocker/return", { flow: "register" });
  redirect("url" in r ? r.url : `/register/details?dl=${r.error}`);
}
