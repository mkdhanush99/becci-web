"use client";
import { useActionState, useState } from "react";
import { Alert, Button, SelectField } from "@/design/ui";
import { UploadTile } from "@/design/interactive";
import { CommunityPicker } from "@/components/CommunityPicker";
import { INDIAN_STATES } from "@/lib/regform";
import { saveCommunity } from "./actions";

export function CommunityForm({ state: initialState, saved, hasCertificate }: { state: string; saved: { id: string; name: string; other: string }; hasCertificate: boolean }) {
  const [err, act, pending] = useActionState(saveCommunity, null);
  const [state, setState] = useState(initialState);
  const [pick, setPick] = useState(saved);
  const [doc, setDoc] = useState("");
  const done = !!saved.id && hasCertificate;

  return (
    <form action={act} className="flex flex-col gap-4" data-community-form>
      {err && <Alert tone="error" title="Check this">{err}</Alert>}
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
      <Button type="submit" variant="secondary" disabled={pending} className="self-start">{pending ? "Saving…" : done ? "Update" : "Save"}</Button>
    </form>
  );
}
