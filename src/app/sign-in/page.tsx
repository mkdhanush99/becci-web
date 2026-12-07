// Figma 05 · A0 Sign in — Desktop (30:655) / Mobile (9:833)
import { siteOrigin } from "@/lib/agent";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMember } from "@/lib/auth";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import SignInForm from "./SignInForm";
import { OrgJsonLd, PortalFooter } from "@/components/AgentSignals";

export async function generateMetadata(): Promise<Metadata> {
  return {
  title: "Sign in",
  description: "Sign in to the BECCI Digital Passport member portal with a one-time code sent to your registered mobile.",
  alternates: { canonical: `${await siteOrigin()}/sign-in` },
};
}

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const raw = (await searchParams).next;
  const next = typeof raw === "string" && /^\/p\/[a-z0-9-]{3,60}$/.test(raw) ? raw : null; // Passport links only
  const m = await getMember();
  if (m) redirect(m.role === "admin" ? "/admin" : next ?? "/dashboard");
  return (
    <div className="bdp min-h-screen">
      <FlowTopBar phase={2} mobileTitle="Sign in" backHref="/register" showSave={false} />
      <FlowColumn overline="Sign in" title="Welcome back" lead="We will send a code to your registered mobile.">
        <SignInForm next={next} />
      </FlowColumn>
      <PortalFooter />
      <OrgJsonLd path="/sign-in" title="Sign in" desc="Sign in to the BECCI Digital Passport member portal." />
    </div>
  );
}
