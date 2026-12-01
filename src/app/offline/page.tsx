import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/design/ui";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="bdp flex min-h-screen flex-col bg-bg-page">
      <section className="flex flex-col gap-4 bg-bg-inverse px-6 py-10 text-text-on-inverse">
        <Logo tone="white" className="h-6 w-[98px]" />
        <h1 className="t-display-m max-w-[520px]">You&apos;re currently offline</h1>
        <span className="h-0.5 w-12 bg-signature-gold" aria-hidden />
        <p className="t-body-m max-w-[520px] text-text-on-inverse-muted">
          Check your mobile data or Wi-Fi connection and try again.
        </p>
      </section>
      <div className="flex flex-1 flex-col items-start gap-4 px-6 py-8">
        <p className="t-body-s max-w-[520px] text-text-secondary">
          For your privacy and security, private member data, Digital Passports, identity documents and form submissions are never cached offline on this device.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard" className="t-label-m inline-flex min-h-12 items-center justify-center rounded-ds-md bg-action-primary px-6 py-3 text-text-on-inverse">
            Try again
          </Link>
          <Link href="/" className="t-label-m inline-flex min-h-12 items-center justify-center rounded-ds-md border border-border-strong bg-bg-surface px-6 py-3 text-text-primary">
            BECCI home
          </Link>
        </div>
      </div>
    </div>
  );
}
