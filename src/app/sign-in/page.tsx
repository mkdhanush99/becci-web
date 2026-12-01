// Figma 05 · A0 Sign in — Desktop (30:655) / Mobile (9:833)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import SignInForm from "./SignInForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn() {
  const m = await getMember();
  if (m) redirect(m.role === "admin" ? "/admin" : "/dashboard");
  return (
    <div className="bdp min-h-screen">
      <FlowTopBar phase={2} mobileTitle="Sign in" backHref="/register" showSave={false} />
      <FlowColumn overline="Sign in" title="Welcome back" lead="We will send a code to your registered mobile.">
        <SignInForm />
      </FlowColumn>
    </div>
  );
}
