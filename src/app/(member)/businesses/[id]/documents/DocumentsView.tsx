"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Icon, TextField, type Vis } from "@/design/ui";
import { Dialog, VisibilityMenu } from "@/design/interactive";
import { MAX_DOCUMENTS, type BizDocument } from "@/lib/business";
import { BizFrame, panel } from "../../BizFrame";
import { addDocument, removeDocument, setDocumentVisibility } from "../gallery/actions";

const ALLOWED: Vis[] = ["public", "members", "private"];
const mb = (n?: number) => (!n ? "" : n < 102_400 ? `${Math.max(1, Math.round(n / 1024))} KB · ` : `${(n / 1024 / 1024).toFixed(1)} MB · `);
const date = (s: string) => new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function DocumentsView({ bizId, crumb, docs }: { bizId: string; crumb: string; docs: BizDocument[] }) {
  const router = useRouter();
  const [up, setUp] = useState<{ name: string } | null>(null);
  const [fail, setFail] = useState<{ name: string; error: string } | null>(null);
  const [link, setLink] = useState<{ title: string; url: string; error: string } | null>(null);
  const [menu, setMenu] = useState<BizDocument | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  async function pick(f: File | undefined) {
    if (!f) return;
    setFail(null);
    if (f.type !== "application/pdf") { setFail({ name: f.name, error: "Only PDF files are accepted. Save it as PDF and try again." }); return; }
    if (f.size > 20 * 1024 * 1024) { setFail({ name: f.name, error: "The file is over 20 MB. Compress it and try again." }); return; }
    setUp({ name: f.name });
    const fd = new FormData(); fd.append("file", f); fd.append("kind", "business_document");
    const r = await fetch("/api/upload", { method: "POST", body: fd }).then((x) => x.json()).catch(() => ({}));
    if (input.current) input.current.value = "";
    if (!r.id) { setUp(null); setFail({ name: f.name, error: r.error || "Upload failed. Try again." }); return; }
    const res = await addDocument(bizId, { doc: r.id, title: f.name.slice(0, 100), size: f.size });
    setUp(null);
    if ("error" in res && res.error) setFail({ name: f.name, error: res.error }); else router.refresh();
  }
  const saveLink = () => link && start(async () => {
    const r = await addDocument(bizId, { title: link.title, url: link.url });
    if ("error" in r && r.error) { setLink({ ...link, error: r.error }); return; }
    setLink(null); router.refresh();
  });

  return (
    <BizFrame crumb={crumb} title="Documents and rate cards" lead="PDF up to 20 MB, or a link. Files are checked before anyone else can open them." mobileTitle="Documents"
      formId="docs-form" pending={pending} cancelHref="/businesses" saveLabel="Done" mobileLabel="Done" sections={{ id: bizId, current: "documents" }}>
      <form id="docs-form" onSubmit={(e) => { e.preventDefault(); router.push("/businesses"); }} className={panel}>
        {docs.length === 0 && !up && <p className="t-body-s text-text-secondary">No documents yet. Add price lists, rate cards or brochures.</p>}
        {docs.map((d) => (
          <div key={d.id} className="flex items-center gap-3 rounded-ds-md border border-border-default px-4 py-3">
            <Icon name={d.url ? "link" : "file-text"} size={20} className="text-text-secondary" />
            <span className="flex min-w-0 flex-1 flex-col">
              {d.doc ? <a href={`/api/media/${d.doc}`} target="_blank" rel="noreferrer" className="t-body-m-strong truncate text-text-primary hover:text-text-accent">{d.title}</a>
                : <a href={d.url} target="_blank" rel="noreferrer noopener" className="t-body-m-strong truncate text-text-primary hover:text-text-accent">{d.title}</a>}
              <span className="t-caption text-text-secondary">{d.url ? d.url.replace(/^https?:\/\//, "") : `${mb(d.size)}Updated ${date(d.at)}`}</span>
            </span>
            <VisibilityMenu key={`${d.id}-${d.vis}`} value={d.vis} allowed={ALLOWED} onChange={(v) => start(async () => { await setDocumentVisibility(bizId, d.id, v as BizDocument["vis"]); router.refresh(); })} />
            <button type="button" onClick={() => setMenu(d)} aria-label={`More actions for ${d.title}`} aria-haspopup="dialog" className="flex size-10 items-center justify-center rounded-ds-md text-text-secondary hover:bg-bg-subtle"><Icon name="more" size={20} /></button>
          </div>
        ))}
        {up && (
          <div className="flex flex-col gap-2 rounded-ds-md border border-border-default px-4 py-3" role="status">
            <span className="t-body-m-strong flex items-center gap-3 text-text-primary"><Icon name="file-text" size={20} className="text-text-secondary" />{up.name}</span>
            <span className="h-1 w-56 overflow-hidden rounded-full bg-border-default"><span className="block h-full w-1/2 animate-pulse rounded-full bg-action-primary" /></span>
            <span className="t-caption text-text-secondary">Uploading…</span>
          </div>
        )}
        {fail && <Alert tone="error" title={`${fail.name} could not be added`}>{fail.error}</Alert>}
        {docs.length < MAX_DOCUMENTS && (
          <div className="flex flex-col items-start gap-3">
            <label className="inline-flex">
              <input ref={input} type="file" accept="application/pdf" className="sr-only" aria-label="Add document" onChange={(e) => pick(e.target.files?.[0])} disabled={!!up} />
              <span className="t-label-m ds-motion inline-flex min-h-12 cursor-pointer items-center rounded-ds-md border border-border-strong bg-bg-surface px-6 text-text-primary hover:bg-bg-subtle">Add document</span>
            </label>
            <button type="button" onClick={() => setLink({ title: "", url: "", error: "" })} className="t-label-m px-4 text-text-accent hover:underline">Add a link instead</button>
          </div>
        )}
      </form>
      <Dialog open={!!link} onClose={() => setLink(null)} title="Add a link"
        actions={<><Button type="button" variant="secondary" onClick={() => setLink(null)}>Cancel</Button><Button type="button" onClick={saveLink} disabled={pending}>{pending ? "Saving…" : "Add link"}</Button></>}>
        {link && (
          <div className="flex flex-col gap-5">
            {link.error && <Alert tone="error" title="Check the link">{link.error}</Alert>}
            <TextField id="doc-title" label="Name" placeholder="e.g. Rate card 2026" value={link.title} maxLength={100} onChange={(e) => setLink({ ...link, title: e.target.value, error: "" })} />
            <TextField id="doc-url" label="Link" placeholder="https://" inputMode="url" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value, error: "" })} />
          </div>
        )}
      </Dialog>
      <Dialog open={!!menu} onClose={() => setMenu(null)} title={menu?.title ?? ""}>
        {menu && <button type="button" disabled={pending} onClick={() => start(async () => { await removeDocument(bizId, menu.id); setMenu(null); router.refresh(); })} className="t-body-m -mx-3 flex min-h-12 items-center gap-3 rounded-ds-md px-3 text-left text-status-error hover:bg-bg-subtle"><Icon name="trash" size={20} />Remove</button>}
      </Dialog>
    </BizFrame>
  );
}
