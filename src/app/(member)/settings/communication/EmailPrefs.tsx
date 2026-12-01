"use client";
import { useActionState } from "react";
import { Alert, Button, Card, Icon } from "@/design/ui";
import { Toggle } from "@/design/interactive";
import { saveEmailPrefs } from "../actions";

type Cat = { key: string; label: string; help: string; mandatory?: boolean; on: boolean; locked?: string };
export function EmailPrefs({ cats, quietHours }: { cats: Cat[]; quietHours: boolean }) {
  const [st, act, pending] = useActionState(saveEmailPrefs, null);
  return (
    <Card className="mt-6 flex flex-col gap-4 p-6">
      <div><h2 className="t-h3 text-text-primary">Email notifications</h2><p className="t-body-s mt-1 text-text-secondary">Choose which updates also reach your inbox. Everything still appears in Notifications.</p></div>
      <form action={act} className="flex flex-col gap-1">
        {cats.map((c) => c.mandatory ? (
          <div key={c.key} className="flex min-h-12 items-center justify-between gap-4 border-b border-border-subtle py-2">
            <div><p className="t-body-m text-text-primary">{c.label}</p><p className="t-caption text-text-secondary">{c.help}</p></div>
            <span className="t-caption flex items-center gap-1 text-text-secondary"><Icon name="lock" size={14} />Always on</span>
          </div>
        ) : (
          <div key={c.key} className="flex min-h-12 items-center justify-between gap-4 border-b border-border-subtle py-2">
            <div><p className="t-body-m text-text-primary">{c.label}</p><p className="t-caption text-text-secondary">{c.locked ?? c.help}</p></div>
            <Toggle name={`c_${c.key}`} label={<span className="sr-only">{c.label}</span>} defaultChecked={c.on} />
          </div>
        ))}
        <div className="flex min-h-12 items-center justify-between gap-4 py-2">
          <div><p className="t-body-m text-text-primary">Quiet hours (9 pm – 8 am)</p><p className="t-caption text-text-secondary">Hold optional emails overnight; they appear in Notifications and your weekly digest instead.</p></div>
          <Toggle name="quietHours" label={<span className="sr-only">Quiet hours</span>} defaultChecked={quietHours} />
        </div>
        {st?.ok && <Alert tone="success" title="Email preferences saved" className="mt-2" />}
        <div className="pt-3"><Button disabled={pending}>Save email preferences</Button></div>
      </form>
    </Card>
  );
}
