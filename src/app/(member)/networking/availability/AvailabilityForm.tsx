"use client";
import { useState, useTransition } from "react";
import { Chip } from "@/design/interactive";
import { AVAILABILITY } from "@/lib/presence";
import { BizFrame, panel } from "../../businesses/BizFrame";
import { saveAvailability } from "../actions";

export function AvailabilityForm({ initial }: { initial: string[] }) {
  const [sel, setSel] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <BizFrame crumb="Networking" title="What are you open to right now?" lead="Shown as a short line on your Passport, e.g. “Accepting bulk orders”." mobileTitle="Networking"
      formId="availability-form" pending={pending} cancelHref="/networking">
      <form id="availability-form" onSubmit={(e) => { e.preventDefault(); start(() => saveAvailability({ availability: sel })); }} className={panel}>
        <fieldset className="flex flex-col gap-3">
          <legend className="t-body-m-strong mb-3 text-text-primary">Currently</legend>
          <div className="flex flex-wrap gap-2">{AVAILABILITY.map((x) => <Chip key={x} label={x} selected={sel.includes(x)} onToggle={() => setSel(sel.includes(x) ? sel.filter((y) => y !== x) : [...sel, x])} />)}</div>
        </fieldset>
      </form>
    </BizFrame>
  );
}
