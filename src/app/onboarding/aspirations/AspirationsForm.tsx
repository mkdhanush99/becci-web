"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Button, ButtonLink, TextField } from "@/design/ui";
import { Chip } from "@/design/interactive";
import { FlowActions } from "@/design/flow";

function Submit() {
  const { pending } = useFormStatus();
  return <Button type="submit" icon={pending ? undefined : "arrow-right"} disabled={pending}>{pending ? "Saving…" : "Continue"}</Button>;
}

export default function AspirationsForm({ action, groups, initial, other }: { action: (fd: FormData) => void; groups: { title: string; options: string[] }[]; initial: string[]; other: string }) {
  const [sel, setSel] = useState<string[]>(initial);
  const t = (o: string) => setSel((s) => (s.includes(o) ? s.filter((x) => x !== o) : [...s, o]));
  return (
    <form action={action} className="flex flex-col gap-6">
      {groups.map((g) => (
        <fieldset key={g.title} className="flex flex-col gap-3">
          <legend className="t-body-s mb-3 text-text-secondary">{g.title}</legend>
          <div className="flex flex-wrap gap-2">{g.options.map((o) => <Chip key={o} label={o} selected={sel.includes(o)} onToggle={() => t(o)} name="aspiration" />)}</div>
        </fieldset>
      ))}
      <TextField id="other" label="Something else" required={false} hint="Describe in a few words." defaultValue={other} maxLength={200} />
      <FlowActions back={<ButtonLink href="/onboarding/profession" variant="secondary">Back</ButtonLink>} note={`${sel.length} selected`} primary={<Submit />} />
    </form>
  );
}
