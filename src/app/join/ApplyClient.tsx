"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Wizard from "@/components/Wizard";
import type { V } from "@/lib/regform";
import { draftFrom, draftText } from "@/lib/draft";
import { submitApplication } from "./actions";

// One continuous membership application. Autosaves on this device until mobile OTP at submission, without private details
// (lib/draft.ts), for 7 days.
const KEY = "becci_application_draft";
const load = (): V => {
  try {
    const v = draftFrom<V>(localStorage.getItem(KEY));
    if (!v) localStorage.removeItem(KEY); // too old, or saved before private details were left out
    return v ?? {};
  } catch { return {}; }
};
const store = (v: V) => { try { localStorage.setItem(KEY, draftText(v)); } catch { /* private mode */ } };

export default function ApplyClient({ prefill }: { prefill?: V }) {
  const router = useRouter();
  const [initial, setInitial] = useState<V | null>(null);
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    const draft = load();
    setResumed(!prefill && Object.keys(draft).length > 2);
    setInitial({ country: "India", ...draft, ...(prefill ?? {}), _step: 0 }); // from the first step: the details that are not kept have to be entered again
  }, [prefill]);
  if (!initial) return <p className="text-center text-slate">Loading…</p>;
  return (
    <>
      {initial.kyc ? <p className="mx-auto mb-4 max-w-5xl rounded-md bg-teal/10 p-3 text-sm text-teal">✓ Details prefilled from DigiLocker Aadhaar. Please check and complete the remaining fields.</p> : null}
      {resumed && <p className="mx-auto mb-4 max-w-5xl rounded-md bg-tint p-3 text-sm">Welcome — we restored your saved application on this device. Date of birth, contacts, address, caste, income and documents are not kept here for your privacy, so please enter those again. <button className="font-semibold text-bluetext underline" onClick={() => { localStorage.removeItem(KEY); location.reload(); }}>Start over</button></p>}
      <Wizard phase="all" initial={initial} canVerify submitLabel="Submit & verify mobile"
        save={async (v) => { store(v); return null; }}
        submit={async (v) => { store(v); return submitApplication(v); }}
        exit={(v) => { store(v); router.push("/join?saved=1"); }} />
    </>
  );
}
