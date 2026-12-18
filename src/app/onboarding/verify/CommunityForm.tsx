"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, SelectField, VisibilityPill } from "@/design/ui";
import { Dialog, UploadTile } from "@/design/interactive";
import { CommunityPicker } from "@/components/CommunityPicker";
import { INDIAN_STATES } from "@/lib/regform";
import { saveCommunity } from "./actions";

export function CommunityForm({ state: initialState, saved, hasCertificate }: { state: string; saved: { id: string; name: string; other: string }; hasCertificate: boolean }) {
  const [err, act, pending] = useActionState(saveCommunity, null);
  const [state, setState] = useState(initialState);
  const [pick, setPick] = useState(saved);
  const [doc, setDoc] = useState("");
  const done = !!saved.id && hasCertificate;
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  // A chosen community or an uploaded certificate is not saved until Save; leaving the page never drops it silently.
  const dirty = !pending && (!!doc || pick.id !== saved.id || (pick.id === "other" && pick.other !== saved.other));
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return;
    const before = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank") return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname === location.pathname) return;
      e.preventDefault(); e.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", before); document.removeEventListener("click", click, true); };
  }, [dirty]);

  return (
    <form ref={formRef} action={act} className="flex flex-col gap-4" data-community-form>
      {err && <Alert tone="error" title="Check this">{err}</Alert>}
      <div className="flex flex-col gap-2 rounded-ds-md bg-bg-subtle p-3" data-community-privacy>
        <VisibilityPill mode="never" chevron={false} className="w-fit" />
        <p className="t-body-s text-text-secondary">Only BECCI officers reviewing your membership see your community and certificate. They are never shown on your Passport, in search or to other members.</p>
      </div>
      {done && <p className="t-body-s text-text-secondary">{saved.id === "other" ? saved.other : saved.name} · certificate uploaded. Declared, never shown on your Passport.</p>}
      <SelectField id="state" name="state" label="State" placeholder="Select state" options={INDIAN_STATES} value={state} onChange={(e) => { setState(e.target.value); setPick({ id: "", name: "", other: "" }); }} />
      <input type="hidden" name="communityId" value={pick.id} />
      <input type="hidden" name="communityName" value={pick.name} />
      <input type="hidden" name="communityOther" value={pick.other} />
      <input type="hidden" name="communityDoc" value={doc} />
      <CommunityPicker state={state} value={pick} onChange={setPick} />
      <div className="flex flex-col gap-2">
        <span className="t-label-m text-text-primary">Community certificate {hasCertificate && <span className="t-caption text-status-success">· uploaded</span>}</span>
        <UploadTile label={doc ? "Uploaded — tap to replace" : hasCertificate ? "Replace certificate" : "Upload certificate"} purpose="community_certificate" name="communityDocFile" onUploaded={setDoc} />
      </div>
      <Button type="submit" variant={done ? "secondary" : "primary"} disabled={pending} className="self-start">{pending ? "Saving…" : done ? "Update" : "Save community"}</Button>
      <Dialog open={!!leaveTo} onClose={() => setLeaveTo(null)} title="Save your community first?"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => { const to = leaveTo!; setLeaveTo(null); setPick(saved); setDoc(""); router.push(to); }}>Leave without saving</Button>
          <Button type="button" onClick={() => { setLeaveTo(null); formRef.current?.requestSubmit(); }}>Save community</Button>
        </>}>
        <p className="t-body-m text-text-secondary">You chose a community{doc ? " and uploaded a certificate" : ""} but have not saved yet. Save now, or leave and do it later.</p>
      </Dialog>
    </form>
  );
}
