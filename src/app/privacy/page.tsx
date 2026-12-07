import type { Metadata } from "next";
import { siteOrigin } from "@/lib/agent";
import Page from "@/components/Page";
export async function generateMetadata(): Promise<Metadata> {
  return { title: "Privacy Policy", description: "Privacy Policy for BECCI members.", alternates: { canonical: `${await siteOrigin()}/privacy` } };
}
export default function P() {
  return <Page title="Privacy Policy"><p className="max-w-3xl text-slate">This document is being prepared and legally reviewed (DPDP Act compliance). It will be published before membership opens.</p></Page>;
}
