"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, SelectField, StatusPill, TrustNote } from "@/design/ui";
import { Dialog, Radio, Toast, Toggle } from "@/design/interactive";
import { savePassportConfig, setPassportAudience, setPassportStatus } from "@/lib/passport-actions";
import type { PassportConfig } from "@/lib/passport-types";
import { roleTitle } from "@/lib/bdp";

export function PrivacyClient({
  slug, initialStatus, initialAudience, initialConfig, roles,
}: {
  slug: string; initialStatus: "live" | "hidden"; initialAudience: "public" | "members";
  initialConfig: PassportConfig; roles: string[];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<"live" | "hidden">(initialStatus);
  const [audience, setAudience] = useState<"public" | "members">(initialAudience);
  const [cfg, setCfg] = useState<PassportConfig>(initialConfig);
  const [confirmHide, setConfirmHide] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const toggleStatus = (next: "live" | "hidden") => start(async () => {
    await setPassportStatus(next);
    setStatus(next);
    setConfirmHide(false);
    setToast(next === "hidden" ? "Passport hidden from visitors" : "Passport is now live");
    router.refresh();
  });

  const changeAudience = (next: "public" | "members") => start(async () => {
    await setPassportAudience(next);
    setAudience(next);
    setToast(next === "members" ? "Restricted to signed-in BECCI members" : "Open to anyone with your link");
    router.refresh();
  });

  const saveSections = (nextCfg: PassportConfig) => start(async () => {
    setCfg(nextCfg);
    await savePassportConfig(nextCfg);
    setToast("Privacy preferences saved");
    router.refresh();
  });

  return (
    <div className="flex flex-col gap-6">
      <TrustNote>
        Aadhaar documents, community certificates, date of birth, parent&apos;s name, residential street/PIN, salary and PAN are never shown on your Passport or vCard.
      </TrustNote>

      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="t-h3 text-text-primary">Passport visibility</h2>
            <p className="t-body-s text-text-secondary">Link: <span className="font-mono text-text-primary">/p/{slug}</span></p>
          </div>
          <StatusPill tone={status === "live" ? "success" : "neutral"}>{status === "live" ? "Live" : "Hidden"}</StatusPill>
        </div>
        <div className="flex flex-wrap gap-3">
          {status === "live" ? (
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setConfirmHide(true)}>Hide my Passport</Button>
          ) : (
            <Button type="button" disabled={pending} onClick={() => toggleStatus("live")}>Make Passport live</Button>
          )}
          {status === "live" && (
            <a href={`/api/passport/${slug}/vcard`} download className="t-label-m inline-flex min-h-12 items-center rounded-ds-md border border-border-strong bg-bg-surface px-5 py-3 text-text-primary hover:bg-bg-muted">
              Download vCard (.vcf)
            </a>
          )}
        </div>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="t-h3 text-text-primary">Who can open your link</h2>
        <Radio name="audience" value="public" label="Anyone with the link or QR code"
          sub="Visitors, buyers and partners can view public sections."
          checked={audience === "public"} onChange={() => changeAudience("public")} />
        <Radio name="audience" value="members" label="Signed-in BECCI members only"
          sub="Public visitors see a members-only gate."
          checked={audience === "members"} onChange={() => changeAudience("members")} />
      </Card>

      <Card className="flex flex-col gap-4 p-5">
        <div>
          <h2 className="t-h3 text-text-primary">Sections shown on Passport</h2>
          <p className="t-body-s text-text-secondary">Empty sections are hidden automatically.</p>
        </div>

        {roles.length > 1 && (
          <SelectField id="lead-role" label="Lead with role"
            options={roles.map((r) => ({ value: r, label: roleTitle(r) }))}
            value={cfg.leadWith}
            onChange={(e) => saveSections({ ...cfg, leadWith: e.target.value })} />
        )}

        <div className="flex flex-col divide-y divide-border-subtle">
          {cfg.sections.map((s) => (
            <div key={s.key} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Toggle label={s.label} checked={s.on}
                  onChange={(on) => saveSections({ ...cfg, sections: cfg.sections.map((x) => (x.key === s.key ? { ...x, on } : x)) })} />
                {s.note && <p className="t-caption pl-[52px] text-text-tertiary">{s.note}</p>}
              </div>
              {s.count !== null && <span className="t-caption text-text-secondary">{s.count}</span>}
            </div>
          ))}
        </div>
      </Card>

      <Alert tone="info" title="Field-level visibility">
        Individual business contact and registration visibility can also be edited inside My businesses.
      </Alert>

      <Dialog open={confirmHide} onClose={() => setConfirmHide(false)} title="Hide your Digital Passport?" tone="destructive"
        actions={<>
          <Button type="button" variant="secondary" onClick={() => setConfirmHide(false)}>Cancel</Button>
          <Button type="button" variant="danger" disabled={pending} onClick={() => toggleStatus("hidden")}>Hide Passport</Button>
        </>}>
        Anyone opening your link or scanning your QR code will see that your Passport is not available. You can turn it back on anytime.
      </Dialog>

      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
