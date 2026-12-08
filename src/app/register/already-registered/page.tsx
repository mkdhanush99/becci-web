// Figma 05 · A3-D Mobile already registered — Desktop (30:730) / Mobile (9:663)
import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Button, ButtonLink } from "@/design/ui";
import { FlowActions, FlowColumn, FlowTopBar } from "@/design/flow";
import { signInPending } from "../actions";

export const metadata: Metadata = { title: "Mobile already registered" };

export default function AlreadyRegistered() {
  return (
    <div className="bdp bdp-flow min-h-screen">
      <FlowTopBar phase={2} mobileTitle="Confirm mobile" backHref="/register/details" />
      <FlowColumn overline="Confirm mobile" title="This mobile number is already registered" lead="If it is yours, sign in with a code. We do not show whose account it is.">
        <form action={signInPending} className="flex flex-col gap-6 md:gap-8">
          <section className="flex flex-col gap-4 rounded-ds-lg border-border-default md:border md:bg-bg-surface md:p-5">
            <Alert tone="info" title="Your new details are kept">They stay saved on this device. If you sign in, you can review what you just entered before anything changes.</Alert>
            <div className="t-body-s flex flex-col gap-1 rounded-ds-md bg-bg-subtle p-4">
              <p className="font-medium text-text-primary">Lost access to this number?</p>
              <p className="text-text-secondary">Request account recovery. A BECCI officer will contact you.</p>
              <Link href="/account-recovery" className="t-label-m mt-1 text-text-accent hover:underline">Start recovery</Link>
            </div>
          </section>
          <FlowActions back={<ButtonLink href="/register/details" variant="secondary">Back</ButtonLink>} primary={<Button type="submit" icon="arrow-right">Sign in with a code</Button>} />
        </form>
      </FlowColumn>
    </div>
  );
}
