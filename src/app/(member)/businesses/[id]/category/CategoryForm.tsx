"use client";
import { useMemo, useState, useTransition } from "react";
import { Alert, Button, FieldShell, Icon, cx, inputClass } from "@/design/ui";
import { Chip } from "@/design/interactive";
import { MAX_CATEGORIES, TAXONOMY, categoryItem } from "@/lib/business";
import { BizFrame, panel } from "../../BizFrame";
import { saveCategories, suggestCategory } from "../../actions";

const ALL = TAXONOMY.flatMap((g) => g.items.map((i) => ({ id: `${g.group} › ${i}`, group: g.group, item: i })));

export function CategoryForm({ id, setup, crumb, initial, suggested }: { id: string; setup: boolean; crumb: string; initial: string[]; suggested: string }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>(initial);
  const [group, setGroup] = useState<string | null>(null);
  const [limit, setLimit] = useState(false);
  const [suggest, setSuggest] = useState<{ open: boolean; text: string; msg: string }>({ open: false, text: suggested, msg: suggested ? "Suggestion sent to BECCI for review." : "" });
  const [pending, start] = useTransition();
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s) return ALL.filter((c) => c.item.toLowerCase().includes(s) || c.group.toLowerCase().includes(s)).slice(0, 8);
    return group ? ALL.filter((c) => c.group === group) : [];
  }, [q, group]);
  const toggle = (c: string) => {
    if (sel.includes(c)) { setSel(sel.filter((x) => x !== c)); setLimit(false); return; }
    if (sel.length >= MAX_CATEGORIES) { setLimit(true); return; }
    setSel([...sel, c]);
  };
  const submit = (ev: React.FormEvent) => { ev.preventDefault(); start(() => saveCategories(id, setup, sel)); };
  return (
    <BizFrame crumb={crumb} title="Business category" lead="Choose up to 3. Search or browse." mobileTitle="Category" formId="biz-category" pending={pending} setup={setup} sections={{ id, current: "category" }}>
      <form id="biz-category" onSubmit={submit} className={panel}>
        <FieldShell id="cat-q" label="Search categories" required={false}>
          <div className={cx(inputClass(false), "flex items-center gap-2 focus-within:border-2 focus-within:border-border-focus focus-within:px-[15px]")}>
            <Icon name="search" size={20} className="text-text-tertiary" />
            <input id="cat-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. pickles, tailoring, accounting" autoComplete="off"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-tertiary" />
          </div>
        </FieldShell>
        {!q.trim() && (
          <div className="flex flex-col gap-2">
            <p className="t-label-m text-text-primary">Or browse</p>
            <div className="flex flex-wrap gap-2">{TAXONOMY.map((g) => <Chip key={g.group} label={g.group} selected={group === g.group} onToggle={() => setGroup(group === g.group ? null : g.group)} />)}</div>
          </div>
        )}
        {(q.trim() || group) && (
          results.length ? (
            <ul aria-label="Matching categories" className="flex flex-col overflow-hidden rounded-ds-md border border-border-default">
              {results.map((c) => {
                const on = sel.includes(c.id);
                return (
                  <li key={c.id}>
                    <button type="button" aria-pressed={on} onClick={() => toggle(c.id)} className="ds-motion flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-bg-subtle">
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5"><span className="t-caption text-text-secondary">{c.group} ›</span><span className="t-body-m text-text-primary">{c.item}</span></span>
                      {on && <Icon name="check" size={20} className="text-text-accent" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="t-body-s text-text-secondary">No category matches “{q}”. Try another word, or suggest one below.</p>
        )}
        {limit && <Alert tone="warning" title="Up to 3 categories">Remove one to choose another.</Alert>}
        <div className="flex flex-col gap-3">
          <p className="t-label-m text-text-primary">Selected</p>
          {sel.length ? <div className="flex flex-wrap gap-2">{sel.map((c) => <Chip key={c} label={categoryItem(c)} selected onToggle={() => toggle(c)} />)}</div>
            : <p className="t-body-s text-text-secondary">Nothing selected yet.</p>}
        </div>
        {!suggest.open ? (
          <div className="flex flex-col gap-1">
            <button type="button" onClick={() => setSuggest({ ...suggest, open: true })} className="t-label-m self-start text-left text-text-accent hover:underline">Can’t find it? Suggest a category — BECCI reviews suggestions.</button>
            {suggest.msg && <p className="t-caption text-status-success">{suggest.msg}</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <FieldShell id="suggest" label="Suggest a category" required={false} className="flex-1" hint={suggest.msg || undefined}>
              <input id="suggest" value={suggest.text} maxLength={80} onChange={(e) => setSuggest({ ...suggest, text: e.target.value })} className={inputClass(false)} />
            </FieldShell>
            <Button type="button" variant="secondary" disabled={pending} className={suggest.msg ? "sm:mb-7" : ""}
              onClick={() => start(async () => { const r = await suggestCategory(id, suggest.text); setSuggest({ open: !!r.error, text: suggest.text, msg: r.error ?? "Suggestion sent to BECCI for review." }); })}>Send</Button>
          </div>
        )}
      </form>
    </BizFrame>
  );
}
