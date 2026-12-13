"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, ButtonLink } from "@/design/ui";
import { Dialog, RoleCard, SelectionGroup } from "@/design/interactive";
import { FlowActions, FlowTopBar } from "@/design/flow";
import { ROLES, exclusiveToggle, roleTitle, type RoleKey } from "@/lib/bdp";
import { saveRoles } from "../../register/actions";

export default function RolePicker({ initial, initialPrimary }: { initial: string[]; initialPrimary: string }) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>(initial);
  const [primary, setPrimary] = useState(initialPrimary || initial[0] || "");
  const [confirm, setConfirm] = useState<RoleKey | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  const remove = (k: string) => {
    const next = sel.filter((x) => x !== k);
    setSel(next);
    if (primary === k) setPrimary(next[0] ?? "");
  };
  const toggle = (k: RoleKey) => {
    if (!sel.includes(k)) { const next = exclusiveToggle(sel, k); setSel(next); if (!primary || !next.includes(primary)) setPrimary(k); return; }
    if (initial.includes(k)) setConfirm(k); else remove(k); // saved role → confirm (data kept)
  };
  const submit = () => start(async () => { setErr(""); const r = await saveRoles(sel, primary); if (r?.error) setErr(r.error); });
  // Finish later saves the roles chosen so far (if any) before leaving, so nothing is lost.
  const finishLater = () => start(async () => { if (!sel.length) { router.push("/dashboard"); return; } const r = await saveRoles(sel, primary, true); if (r?.error) setErr(r.error); });
  const finishRef = useRef(finishLater);
  useEffect(() => { finishRef.current = finishLater; });
  useEffect(() => {
    const on = () => finishRef.current();
    window.addEventListener("becci:roles-finish-later", on);
    return () => window.removeEventListener("becci:roles-finish-later", on);
  }, []);

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      {err && <Alert tone="error" title="Choose a role">{err}</Alert>}
      <SelectionGroup label="Your roles" className="grid gap-3 sm:grid-cols-2 md:gap-4">
        {ROLES.map((r) => (
          <RoleCard key={r.key} icon={r.icon} title={r.title} description={r.description}
            state={!sel.includes(r.key) ? "off" : primary === r.key ? "primary" : "on"}
            onToggle={() => toggle(r.key)} onMakePrimary={() => setPrimary(r.key)} />
        ))}
      </SelectionGroup>
      <div className="sel-reveal" data-open={sel.length > 0} aria-live="polite">
        <div>
          {sel.length > 0 && <p className="t-body-s flex items-start gap-2 rounded-[14px] border border-border-default bg-bg-surface px-4 py-3 text-text-secondary" data-next-questions>
            <span className="mt-1 size-1.5 shrink-0 rounded-full bg-signature-gold" aria-hidden />
            <span>Next, a few short questions for {roleTitle(primary) || "your primary role"}.{sel.length > 1 ? " Your other roles can be added later from My profile." : ""}</span>
          </p>}
        </div>
      </div>
      <Alert tone="info" title="Changing roles never deletes what you entered" className="md:max-w-[480px]">If you remove a role, its details are kept aside. We ask before anything is deleted.</Alert>
      {!sel.length && <p className="t-body-s text-text-secondary md:hidden" data-continue-hint>Choose at least one role to continue.</p>}
      <FlowActions
        back={<ButtonLink href="/dashboard" variant="secondary">Back</ButtonLink>}
        note={sel.length ? `${sel.length} ${sel.length === 1 ? "role" : "roles"} · Primary: ${roleTitle(primary).toLowerCase().replace(/^./, (c) => c.toUpperCase())}` : <span data-continue-hint>Choose at least one role to continue</span>}
        primary={<Button icon="arrow-right" onClick={submit} loading={pending} disabled={!sel.length}>{pending ? "Saving…" : "Continue"}</Button>}
      />
      <Dialog open={!!confirm} onClose={() => setConfirm(null)} title={`Remove ${confirm ? roleTitle(confirm) : ""}?`}
        actions={<>
          <Button variant="secondary" onClick={() => setConfirm(null)}>Keep role</Button>
          <Button onClick={() => { if (confirm) remove(confirm); setConfirm(null); }}>Remove role</Button>
        </>}>
        The role disappears from your profile and Passport. What you entered is kept aside, so you can add the role back later without starting again.
      </Dialog>
    </div>
  );
}
