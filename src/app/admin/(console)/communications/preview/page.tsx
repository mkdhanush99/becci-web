// Template preview with synthetic sample data. Renders only; never sends.
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { TEMPLATES, render, type TemplateKey } from "@/lib/email/templates";
import { AdminHeader } from "@/design/admin-shell";
import { cx } from "@/design/ui";

export default async function Preview({ searchParams }: { searchParams: Promise<{ t?: string; v?: string }> }) {
  await requireAdmin("admins", "see");
  const { t = "", v = "desktop" } = await searchParams;
  if (!(t in TEMPLATES)) notFound();
  const key = t as TemplateKey;
  const msg = render(key, TEMPLATES[key].sample as never);
  const tab = (x: string, l: string) => <Link href={`?t=${t}&v=${x}`} className={cx("t-label-m rounded-full border px-4 py-2", v === x ? "border-action-primary bg-bg-accent-soft text-text-accent" : "border-border-default")}>{l}</Link>;
  return (
    <>
      <AdminHeader title={`[Sample] ${TEMPLATES[key].title}`} lead={<>Subject: <b>{msg.subject}</b><br />Preview text: {msg.preview}</>} />
      <div className="mb-4 flex gap-2">{tab("desktop", "Desktop 600")}{tab("mobile", "Phone 375")}{tab("text", "Plain text")}<Link href="/admin/communications?tab=templates" className="t-label-m ml-auto py-2 text-text-accent">All templates</Link></div>
      {v === "text" ? <pre className="t-body-s whitespace-pre-wrap rounded-ds-md border border-border-default bg-bg-surface p-5">{msg.text}</pre>
        : <iframe title="Email preview" srcDoc={msg.html} sandbox="" className="mx-auto block rounded-ds-md border border-border-default bg-white" style={{ width: v === "mobile" ? 375 : 680, height: 1100 }} />}
    </>
  );
}
