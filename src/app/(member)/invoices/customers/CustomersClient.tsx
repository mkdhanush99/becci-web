"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { Button, EmptyState, Icon } from "@/design/ui";
import { Dialog, Toast } from "@/design/interactive";
import { stateName } from "@/lib/gst";
import type { CustomerInput } from "@/lib/invoices";
import { CustomerFields, emptyCustomer } from "../CustomerFields";
import { deleteCustomerAction, saveCustomerAction } from "../actions";

type Row = CustomerInput & { id: string; invoices: number };

export function CustomersClient({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<CustomerInput | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [del, setDel] = useState<Row | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = useMemo(() => rows.filter((r) => !q.trim() || `${r.name} ${r.gstin} ${r.city} ${r.email}`.toLowerCase().includes(q.trim().toLowerCase())), [rows, q]);

  const save = () => start(async () => {
    const r = await saveCustomerAction(edit as unknown as Record<string, unknown>);
    if (!r.ok) { setErrors(r.errors); return; }
    setEdit(null); setErrors({}); setToast("Customer saved"); router.refresh();
  });
  const remove = () => start(async () => {
    await deleteCustomerAction(del!.id);
    setDel(null); setToast("Customer deleted"); router.refresh();
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block sm:w-[320px]">
          <span className="sr-only">Search customers</span>
          <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, GSTIN, city or email" className="t-body-m h-11 w-full rounded-ds-md border border-border-default bg-bg-surface pl-10 pr-3 focus:border-border-focus focus:outline-none" />
        </label>
        <Button type="button" iconLeft="plus" onClick={() => { setEdit(emptyCustomer()); setErrors({}); }}>Add customer</Button>
      </div>
      {list.length ? (
        <ul className="flex flex-col divide-y divide-border-subtle overflow-hidden rounded-ds-lg border border-border-default bg-bg-surface" role="list">
          {list.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3" data-customer={c.name}>
              <div className="min-w-0 flex-1">
                <p className="t-label-m text-text-primary">{c.name}</p>
                <p className="t-caption text-text-secondary">{[c.gstin ? `GSTIN ${c.gstin}` : "Unregistered", [c.city, stateName(c.stateCode)].filter(Boolean).join(", "), c.email].filter(Boolean).join(" · ")}</p>
              </div>
              <span className="t-caption text-text-tertiary">{c.invoices} invoice{c.invoices === 1 ? "" : "s"}</span>
              <div className="flex gap-2">
                <Link href={`/invoices/new?customer=${c.id}`} className="t-label-m rounded-ds-md px-3 py-2 text-text-accent hover:bg-bg-subtle">Invoice</Link>
                <Button type="button" variant="secondary" onClick={() => { setEdit({ id: c.id, name: c.name, gstin: c.gstin, address: c.address, city: c.city, stateCode: c.stateCode, pincode: c.pincode, email: c.email, phone: c.phone }); setErrors({}); }}>Edit</Button>
                <Button type="button" variant="ghost" aria-label={`Delete ${c.name}`} onClick={() => setDel(c)}><Icon name="trash" size={18} /></Button>
              </div>
            </li>
          ))}
        </ul>
      ) : rows.length ? <EmptyState icon="search" title="No customers match">Try another search.</EmptyState>
        : <EmptyState icon="users" title="No customers yet">Customers are saved here when you add them or create an invoice.</EmptyState>}

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Edit customer" : "Add customer"}
        actions={<><Button type="button" variant="secondary" onClick={() => setEdit(null)}>Cancel</Button><Button type="button" disabled={pending} onClick={save}>{pending ? "Saving…" : "Save customer"}</Button></>}>
        {edit && <CustomerFields value={edit} onChange={setEdit} errors={errors} idPrefix="cd" />}
      </Dialog>
      <Dialog open={!!del} tone="destructive" onClose={() => setDel(null)} title={`Delete ${del?.name ?? "customer"}?`}
        actions={<><Button type="button" variant="secondary" onClick={() => setDel(null)}>Keep</Button><Button type="button" variant="danger" disabled={pending} onClick={remove}>Delete customer</Button></>}>
        Issued invoices keep their own copy of these details and are not changed. Drafts for this customer will need a customer chosen again.
      </Dialog>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
