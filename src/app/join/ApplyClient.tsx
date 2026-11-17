"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Wizard from "@/components/Wizard";
import type { V } from "@/lib/regform";
import { submitApplication } from "./actions";

// One continuous membership application. Autosaves on this device until mobile OTP at submission.
const KEY = "becci_application_draft";
const load = (): V => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const store = (v: V) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } };

export default function ApplyClient({ prefill }: { prefill?: V }) {
  const router = useRouter();
  const [initial, setInitial] = useState<V | null>(null);
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    const draft = load();
    setResumed(!prefill && Object.keys(draft).length > 2);
    setInitial({ country: "India", ...draft, ...(prefill ?? {}), ...(prefill ? { _step: 0 } : {}) });
  }, [prefill]);
  if (!initial) return <p className="text-center text-slate">Loading…</p>;
  return (
    <>
      {initial.kyc ? <p className="mx-auto mb-4 max-w-5xl rounded-md bg-teal/10 p-3 text-sm text-teal">✓ Details prefilled from DigiLocker Aadhaar. Please check and complete the remaining fields.</p> : null}
      {resumed && <p className="mx-auto mb-4 max-w-5xl rounded-md bg-tint p-3 text-sm">Welcome back — we restored your saved application on this device. <button className="font-semibold text-bluetext underline" onClick={() => { localStorage.removeItem(KEY); location.reload(); }}>Start over</button></p>}
      <Wizard phase="all" initial={initial} canVerify submitLabel="Submit & verify mobile"
        save={async (v) => { store(v); return null; }}
        submit={async (v) => { store(v); return submitApplication(v); }}
        exit={(v) => { store(v); router.push("/join?saved=1"); }} />
    </>
  );
}
