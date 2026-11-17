"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Wizard from "@/components/Wizard";
import type { V } from "@/lib/regform";
import { submitPhase1 } from "./actions";

const KEY = "becci_phase1_draft";
const load = (): V => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const store = (v: V) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } };

export default function Phase1Client({ memberType, prefill }: { memberType: string; prefill?: V }) {
  const router = useRouter();
  const [initial, setInitial] = useState<V | null>(null);
  useEffect(() => {
    const draft = load();
    // A fresh Aadhaar prefill overrides the draft's personal/address fields (still editable).
    const merged: V = { country: "India", ...draft, ...(prefill ?? {}), memberType };
    if (prefill) merged._step = 0;
    setInitial(merged);
  }, [memberType, prefill]);
  if (!initial) return <p className="text-center text-slate">Loading…</p>;
  return (
    <>
      {initial.kyc ? <p className="mx-auto mb-4 max-w-3xl rounded-md bg-teal/10 p-3 text-sm text-teal">✓ Details prefilled from DigiLocker Aadhaar. Please check and complete the remaining fields.</p> : null}
      <Wizard phase={1} initial={initial} submitLabel="Submit & verify mobile"
        save={async (v) => { store(v); return null; }}
        submit={async (v) => { store(v); const err = await submitPhase1(v); return err; }}
        exit={(v) => { store(v); router.push("/join?saved=1"); }} />
    </>
  );
}
