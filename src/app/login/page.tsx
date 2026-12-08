import Link from "next/link";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { MobileForm } from "./LoginForms";
export const metadata = { title: "Member Login" };
export default async function Login() {
  if (await getMember()) redirect("/app");
  return (
    <div className="bdp-legacy wrap max-w-md py-16">
      <div className="card">
        <h1 className="text-2xl">Member Login</h1>
        <p className="mt-1 mb-6 text-sm text-slate">Log in once with an SMS OTP and stay signed in on this device.</p>
        <MobileForm />
      </div>
      <p className="mt-4 text-center text-sm text-slate">Not a member yet? <Link href="/join" className="font-semibold text-bluetext">Apply to join</Link></p>
    </div>
  );
}
