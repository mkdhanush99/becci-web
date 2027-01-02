"use client";
// A submit button that asks first. Place it inside a <form>: the confirm button submits that form with name/value.
// React form actions do not pass the clicked button's name/value, so each button carries a hidden input that is
// switched on only when that button is used (disabled inputs are left out of the form data).
// Native <dialog> gives focus trapping, Escape to cancel and an inert page behind it.
import { useId, useRef, type ReactNode } from "react";
import { Button } from "./ui";
import type { ComponentProps } from "react";

function pick(input: HTMLInputElement | null) {
  input?.form?.querySelectorAll<HTMLInputElement>("input[data-value-input]").forEach((el) => { el.disabled = el !== input; });
}

/** A submit button that sends name=value when clicked (several may share one form). */
export function ValueButton({ name, value, ...p }: ComponentProps<typeof Button> & { name: string; value: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return <><input ref={ref} type="hidden" name={name} value={value} disabled data-value-input /><Button {...p} type="submit" onClick={() => pick(ref.current)} /></>;
}

type V = "primary" | "secondary" | "ghost" | "danger";

export function ConfirmSubmit({ label, title, body, confirmLabel, name, value, variant = "primary", confirmVariant, disabled, className }: {
  label: ReactNode; title: string; body: ReactNode; confirmLabel: string; name?: string; value?: string; variant?: V; confirmVariant?: V; disabled?: boolean; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const val = useRef<HTMLInputElement>(null);
  const id = useId();
  return (
    <>
      {name && <input ref={val} type="hidden" name={name} value={value ?? ""} disabled data-value-input />}
      <Button type="button" variant={variant} disabled={disabled} className={className} onClick={() => ref.current?.showModal()}>{label}</Button>
      <dialog ref={ref} aria-labelledby={`${id}-t`} className="m-auto w-[calc(100%-32px)] max-w-md rounded-ds-lg border border-border-default bg-bg-surface p-0 text-text-primary shadow-xl backdrop:bg-[rgba(8,26,48,0.45)]">
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`${id}-t`} className="t-h4">{title}</h2>
          <div className="t-body-m text-text-secondary">{body}</div>
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => ref.current?.close()}>Cancel</Button>
            <Button type="submit" variant={confirmVariant ?? (variant === "danger" ? "danger" : "primary")} onClick={(e) => { if (val.current) pick(val.current); else e.currentTarget.form?.querySelectorAll<HTMLInputElement>("input[data-value-input]").forEach((el) => { el.disabled = true; }); setTimeout(() => ref.current?.close(), 0); }}>{confirmLabel}</Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
