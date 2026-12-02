"use client";
import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Icon, TrustNote } from "@/design/ui";
import { Tabs, Toast } from "@/design/interactive";

type Pdf = { lastGenerated: string | null; pages: number | null; version: number };
const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export function PdfClient({ active, pdf, name, included }: { active: boolean; pdf: Pdf; name: string; included: { public: string[]; member: string[] } }) {
  const router = useRouter();
  const [view, setView] = useState<"public" | "member">("public");
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const [pending, start] = useTransition();
  const src = `/api/passport/pdf?view=${view}&inline=1`;

  const generate = () => start(async () => {
    setErr(null);
    const r = await fetch("/api/passport/pdf", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ view }) });
    if (!r.ok) { setErr("The PDF could not be generated. Try again."); return; }
    const j = (await r.json()) as { pages: number; version: number };
    const a = document.createElement("a");
    a.href = `/api/passport/pdf?view=${view}`; a.download = ""; document.body.appendChild(a); a.click(); a.remove();
    setToast(`PDF v${j.version} generated · ${j.pages} page${j.pages === 1 ? "" : "s"}`);
    router.refresh();
  });

  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-12 lg:pt-8">
      <header className="flex flex-col gap-1.5">
        <Link href="/passport" className="t-label-s flex items-center gap-1 text-text-tertiary hover:text-text-accent"><Icon name="chevron-left" size={16} />Passport</Link>
        <h1 className="t-h1 text-text-primary">PDF Passport</h1>
        <p className="t-body-m text-text-secondary">An A4 document of {name}’s Passport, filtered for the view you choose.</p>
      </header>
      <div className="flex flex-col-reverse gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="hidden min-h-[720px] overflow-hidden rounded-ds-lg bg-bg-muted p-4 md:block">
          {active
            ? <iframe key={src} src={src} title={`Preview of the ${view === "member" ? "BECCI-members" : "Public"} PDF`} className="h-[min(1100px,calc(100vh-180px))] min-h-[700px] w-full rounded-ds-md bg-bg-surface" />
            : <p className="t-body-m p-6 text-text-secondary">The preview is available once your Passport is active.</p>}
        </div>
        <section className="flex flex-col gap-5 self-start rounded-ds-lg border border-border-default bg-bg-surface p-6">
          <h2 className="t-h3 text-text-primary">Download</h2>
          <Tabs tabs={[{ value: "public", label: "Public view" }, { value: "member", label: "BECCI-members view" }]} value={view} onChange={setView} />
          <div className="flex flex-col gap-2">
            <p className="t-body-s text-text-secondary">Included (from your configuration)</p>
            {included[view].length
              ? <ul className="flex flex-col gap-2" data-testid="pdf-included">{["Cover and summary", ...included[view]].map((l) => <li key={l} className="t-body-m flex items-center gap-3 text-text-primary"><Icon name="check-circle" size={18} className="text-status-success" />{l}</li>)}</ul>
              : <p className="t-body-m text-text-primary">Cover page only — no sections are shared with this audience.</p>}
            <Link href="/passport/configure" className="t-label-m mt-1 text-text-accent hover:underline">Change sections</Link>
          </div>
          <TrustNote>A PDF is a snapshot. Once you download or share it, BECCI cannot update or recall it. Your live link always shows your current settings.</TrustNote>
          {err && <p role="alert" className="t-body-s text-status-error">{err}</p>}
          <Button type="button" icon="arrow-right" disabled={!active || pending} onClick={generate}>{pending ? "Generating…" : "Generate PDF"}</Button>
          {!active && <p className="t-body-s text-text-secondary">PDFs can be generated once your Passport is active.</p>}
          {pdf.lastGenerated && <p className="t-caption text-text-secondary" data-testid="pdf-last">Last generated {fmt(pdf.lastGenerated)} (v{pdf.version}) · {pdf.pages} page{pdf.pages === 1 ? "" : "s"}</p>}
        </section>
      </div>
      <Toast message={toast} onDone={clearToast} />
    </main>
  );
}
