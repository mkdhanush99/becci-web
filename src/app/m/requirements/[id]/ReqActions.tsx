"use client";
// Respond, manage status, report: the website's requirement actions. A reply shows once the server saved it.
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { Flag, Send } from "lucide-react";
import { Sheet } from "@/mobile/Sheet";
import { Toast } from "@/mobile/Toast";
import { Face } from "@/mobile/TopBar";
import { reportRequirement, respondRequirement, updateRequirementStatus } from "@/app/(member)/requirements/actions";
import type { ReqStatus } from "@/lib/exchange";

type Reply = { id: number; mine: boolean; avatar: string | null; name: string; business: string; body: string; at: string };
const STATUSES: [ReqStatus, string][] = [["OPEN", "Open"], ["IN_PROGRESS", "In progress"], ["FULFILLED", "Fulfilled"], ["CLOSED", "Closed"]];

export function ReqActions({ id, mine, open, status, replies, total }: { id: number; mine: boolean; open: boolean; status: string; replies: Reply[]; total: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [body, setBody] = useState("");
  const [why, setWhy] = useState("");
  const [report, setReport] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const clear = useCallback(() => setToast(null), []);
  const act = (fn: () => Promise<{ ok?: true; error?: string }>, ok: string, after?: () => void) => start(async () => {
    setError(null);
    const r = await fn();
    if (r.error) { setError(r.error); return; }
    after?.(); setToast(ok); router.refresh();
  });

  return (
    <>
      {mine && (
        <section className="gutter mt-8" aria-labelledby="st-h">
          <div className="sec-h"><h2 id="st-h">Status</h2></div>
          <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Requirement status">
            {STATUSES.map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={status === k} disabled={pending}
                className={`mx-btn mx-btn-sm press ${status === k ? "mx-btn-primary" : "mx-btn-ghost"}`}
                onClick={() => status !== k && act(() => updateRequirementStatus(id, k), `Marked ${l.toLowerCase()}`)}>{l}</button>
            ))}
          </div>
        </section>
      )}

      <section className="gutter mt-8" aria-labelledby="rp-h" data-replies>
        <div className="sec-h"><h2 id="rp-h">{mine ? `Responses (${total})` : "Your response"}</h2></div>
        {replies.length === 0 ? (
          <p className="mt-2 text-[15px] text-[#4A5568]">{mine ? "No responses yet. Members who supply this can reply here." : open ? "Tell the member what you can supply, your price range and how to reach you." : "This requirement is no longer taking responses."}</p>
        ) : (
          <ul className="group mt-3">
            {replies.map((x) => (
              <li key={x.id} className="flex gap-3 px-4 py-3" data-reply={x.id}>
                <Face name={x.name} src={x.avatar} size={36} />
                <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2"><span className="font-semibold">{x.mine ? "You" : x.name}{!x.mine && x.business ? <span className="font-normal text-[#4A5568]"> · {x.business}</span> : null}</span><span className="shrink-0 text-[13px] text-[#5E6878]">{x.at}</span></p>
                <p className="mt-1 whitespace-pre-line text-[15px] leading-[22px]">{x.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {open && (
          <div className="mt-4 flex flex-col gap-3">
            <label className="mx-field"><span>{mine ? "Add a note" : replies.length ? "Send another message" : "Your message"}</span>
              <textarea className="input" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} data-reply-box /></label>
            {error && !report && <p className="note note-err" role="alert">{error}</p>}
            <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending || !body.trim()} onClick={() => act(() => respondRequirement(id, body), "Response sent", () => setBody(""))} data-send-reply><Send size={20} aria-hidden />{pending ? "Sending…" : "Send"}</button>
          </div>
        )}
      </section>

      {!mine && (
        <div className="gutter mt-6">
          <button type="button" className="inline-flex min-h-11 items-center gap-2 text-[15px] text-[#5E6878]" onClick={() => { setError(null); setReport(true); }}><Flag size={18} aria-hidden />Report this requirement</button>
        </div>
      )}
      <Sheet open={report} onClose={() => setReport(false)} title="Report this requirement">
        <div className="flex flex-col gap-4">
          <p className="text-[15px] text-[#4A5568]">The BECCI team reviews it.</p>
          <label className="mx-field"><span>What is wrong? (optional)</span><textarea className="input" maxLength={250} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
          {error && <p className="note note-err" role="alert">{error}</p>}
          <button type="button" className="mx-btn mx-btn-primary press w-full" disabled={pending} onClick={() => act(() => reportRequirement(id, why), "Reported. Thank you.", () => setReport(false))}>Send report</button>
        </div>
      </Sheet>
      <Toast message={toast} onDone={clear} />
    </>
  );
}
