import { redirect } from "next/navigation";
import { getPendingMobile } from "@/lib/auth";
import { OtpForm } from "../login/LoginForms";
export const metadata = { title: "Verify OTP" };
export default async function Verify() {
  const mobile = await getPendingMobile();
  if (!mobile) redirect("/login");
  return (
    <div className="bdp-legacy wrap max-w-md py-16">
      <div className="card"><h1 className="mb-4 text-2xl">Verify your mobile</h1><OtpForm masked={`••••••${mobile.slice(-4)}`} /></div>
    </div>
  );
}
