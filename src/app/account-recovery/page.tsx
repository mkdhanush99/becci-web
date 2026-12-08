// Figma 05 · A5 Account recovery request — Desktop (30:809) / Mobile statement-band pattern (24:1328)
import type { Metadata } from "next";
import { FlowColumn, FlowTopBar } from "@/design/flow";
import RecoveryForm from "./RecoveryForm";

export const metadata: Metadata = { title: "Account recovery" };

export default function Recovery() {
  return (
    <div className="bdp bdp-flow min-h-screen">
      <FlowTopBar phase={2} mobileTitle="Account recovery" backHref="/sign-in" showSave={false} />
      <div className="bg-bg-inverse px-4 py-8 md:hidden">
        <p className="t-overline text-text-on-inverse-muted">Account recovery</p>
        <p className="t-display-m mt-3 text-text-on-inverse">Lost access to your mobile?</p>
        <span className="mt-4 block h-0.5 w-12 bg-signature-gold" aria-hidden />
        <p className="t-body-m mt-4 text-text-on-inverse-muted">A BECCI officer will verify it’s you and update your number.</p>
      </div>
      <div className="hidden md:block">
        <FlowColumn overline="Account recovery" title="Lost access to your mobile?" lead="A BECCI officer will verify it’s you and update your number."><RecoveryForm /></FlowColumn>
      </div>
      <div className="px-4 pb-28 pt-6 md:hidden"><RecoveryForm /></div>
    </div>
  );
}
