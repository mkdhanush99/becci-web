"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Icon, SelectField, StatusPill, TextField, type Vis } from "@/design/ui";
import { Dialog, VisibilityMenu } from "@/design/interactive";
import { CREDENTIAL_YEARS, MAX_CREDENTIALS, type Credential } from "@/lib/presence";
import { BizFrame, panel } from "../../businesses/BizFrame";
import { saveCredentials } from "./actions";

const ALLOWED: Vis[] = ["public", "members", "private"];
const blank = (): Credential => ({ id: "", title: "", issuer: "", year: "", vis: "public" });

export function CredentialsForm({ initial }: { initial: Credential[] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [edit, setEdit] = useState<{ c: Credential; index: number | null; error: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const commit = () => {
    if (!edit) return;
    if (edit.c.title.trim().length < 3) { setEdit({ ...edit, error: "Enter the name of the credential (at least 3 characters)." }); return; }
    setList(edit.index === null ? [...list, edit.c] : list.map((x, i) => (i === edit.index ? edit.c : x)));
    setEdit(null); setSaved(false);
  };
  const save = (e: React.FormEvent) => { e.preventDefault(); start(async () => {
    const r = await saveCredentials(list);
    if ("errors" in r) { setError(Object.values(r.errors)[0]); return; }
    setError(""); setSaved(true); router.refresh();
  }); };
  return (
    <BizFrame crumb="My profile / Credentials" title="Credentials and achievements" lead="Awards, certifications, memberships, recognitions." mobileTitle="My profile"
      formId="cred-form" pending={pending} cancelHref="/profile/completion">
      <form id="cred-form" onSubmit={save} className={panel}>
        {error && <Alert tone="error" title="1 thing needs your attention">{error}</Alert>}
        {saved && <Alert tone="success" title="Saved">Your credentials are up to date.</Alert>}
        {list.length === 0 && <p className="t-body-s text-text-secondary">No credentials yet. Add certificates, awards, memberships or recognitions.</p>}
        {list.map((c, i) => (
          <div key={c.id || i} className="flex flex-col gap-3">
            <button type="button" onClick={() => setEdit({ c, index: i, error: "" })} className="ds-motion flex items-center gap-3 rounded-ds-md border border-border-default px-4 py-3 text-left hover:bg-bg-subtle">
              <Icon name="award" size={20} className="text-text-secondary" />
              <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m-strong text-text-primary">{c.title}</span>{(c.issuer || c.year) && <span className="t-caption text-text-secondary">{[c.issuer, c.year].filter(Boolean).join(" · ")}</span>}</span>
              <Icon name="pencil" size={16} className="text-text-tertiary" />
            </button>
            <div className="flex items-center gap-2 pl-9">
              <StatusPill tone="self">Self-declared</StatusPill>
              <VisibilityMenu key={`${c.id}-${c.vis}-${i}`} value={c.vis} allowed={ALLOWED} onChange={(v) => { setList(list.map((x, j) => (j === i ? { ...x, vis: v } : x))); setSaved(false); }} />
            </div>
          </div>
        ))}
        <p className="t-caption text-text-secondary">“Self-declared” means you added it and BECCI has not checked it. Credential verification will come later (P1).</p>
        {list.length < MAX_CREDENTIALS && <Button type="button" variant="secondary" onClick={() => setEdit({ c: blank(), index: null, error: "" })} className="self-start">Add credential</Button>}
      </form>
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.index === null ? "Add credential" : "Edit credential"}
        actions={edit && <>
          {edit.index !== null && <Button type="button" variant="ghost" className="text-status-error" onClick={() => { setList(list.filter((_, i) => i !== edit.index)); setEdit(null); setSaved(false); }}>Remove</Button>}
          <Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
          <Button type="button" onClick={commit}>{edit.index === null ? "Add" : "Done"}</Button>
        </>}>
        {edit && (
          <div className="flex flex-col gap-5">
            <TextField id="cred-title" label="Credential or award" placeholder="e.g. FSSAI hygiene training certificate" value={edit.c.title} maxLength={120} error={edit.error || null} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, title: e.target.value }, error: "" })} />
            <TextField id="cred-issuer" label="Issued by" required={false} placeholder="Organisation" value={edit.c.issuer} maxLength={80} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, issuer: e.target.value } })} />
            <SelectField id="cred-year" label="Year" required={false} placeholder="Select" options={CREDENTIAL_YEARS} value={edit.c.year} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, year: e.target.value } })} />
            <p className="t-caption text-text-secondary">Changes apply when you press Save.</p>
          </div>
        )}
      </Dialog>
    </BizFrame>
  );
}
