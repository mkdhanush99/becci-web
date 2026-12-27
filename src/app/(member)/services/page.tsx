// Services directory (Discover tab): every member service in one place, by category, popular, recently viewed and A to Z.
// Links only to existing routes; services switched off by the Secretariat are left out.
import type { Metadata } from "next";
import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { getOff } from "@/lib/visibility-server";
import { linkOff } from "@/lib/visibility";
import { SERVICE_CATEGORIES } from "@/lib/services";
import { PageHead } from "@/design/page-head";
import { ServiceDirectory } from "@/design/services-client";
import { Icon } from "@/design/ui";

export const metadata: Metadata = { title: "Services" };
export const dynamic = "force-dynamic";

export default async function ServicesPage() {
  await requireMember();
  const off = await getOff();
  const categories = SERVICE_CATEGORIES.map((c) => ({ ...c, services: c.services.filter((s) => !linkOff(s.href, off)) })).filter((c) => c.services.length);
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8" data-services-page>
      <PageHead title="Services" description="Everything BECCI offers members, in one place. Search, or browse by what you want to do." />
      <ServiceDirectory categories={categories} />
      <Link href="/support" className="reg-row flex min-h-16 items-center gap-3 rounded-ds-md border border-border-default px-4 py-3" data-help>
        <Icon name="info" size={22} className="shrink-0 text-text-accent" />
        <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">Can&rsquo;t find what you need?</span><span className="t-body-s text-text-secondary">Ask the BECCI Secretariat through Support.</span></span>
        <Icon name="arrow-right" size={18} className="shrink-0 text-text-accent" />
      </Link>
    </main>
  );
}
