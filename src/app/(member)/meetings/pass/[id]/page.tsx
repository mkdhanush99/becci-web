// Personal entry pass for a chapter event. Shown only to the registered member; the QR holds a signed
// check-in reference (event, member reference, signature), no name, phone or other personal details.
import type { Metadata } from "next";
import QRCode from "qrcode";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { istWhen, loadState, passCode, passUrl, phase, regNo } from "@/lib/events";
import { when } from "@/lib/format";
import { Alert, ButtonLink, Card, MemberPage, StatusPill } from "@/design/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entry pass" };

export default async function PassPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireMember();
  const id = Number((await params).id);
  const ev = Number.isInteger(id) && id > 0 ? await db.event.findUnique({ where: { id } }) : null;
  const back = "/meetings?tab=calendar";
  if (!ev) return <MemberPage crumb="Meetings" back={back} title="Entry pass"><Alert tone="error" title="Event not found">It may have been removed. Check the chapter calendar.</Alert></MemberPage>;
  const { state } = await loadState(id);
  const ph = phase(ev);
  const going = state.rsvps[me.id] === "GOING";
  const attended = state.attendance[me.id];

  let body;
  if (ph === "cancelled") body = <Alert tone="error" title="This event was cancelled">{ev.cancelReason || "The Secretariat cancelled this event."} Your pass no longer works.</Alert>;
  else if (!going) body = <Alert tone="info" title="You are not registered">Register for this event in the chapter calendar to get your entry pass.</Alert>;
  else {
    const code = passCode(id, me.id);
    const svg = await QRCode.toString(passUrl(code), { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0B1F33", light: "#FFFFFF" } });
    body = (
      <div className="flex flex-col items-center gap-5 text-center">
        {attended ? <StatusPill tone="success">Checked in · {when(new Date(attended.at))}</StatusPill> : ph === "ended" ? <StatusPill tone="neutral">Event ended</StatusPill> : <StatusPill tone="info">Show this at the registration desk</StatusPill>}
        <div className="w-full max-w-[280px] rounded-ds-lg border border-border-default bg-white p-3 [&_svg]:h-auto [&_svg]:w-full" role="img" aria-label={`Entry pass QR code, reference ${regNo(id, me.id)}`} dangerouslySetInnerHTML={{ __html: svg }} />
        <div>
          <p className="t-h3 text-text-primary">{me.name}</p>
          <p className="t-body-m font-mono tabular-nums text-text-secondary">{regNo(id, me.id)}</p>
        </div>
        <p className="t-caption max-w-[360px] text-text-secondary">The code holds only a check-in reference. It works for this event only and stops working if you cancel your registration.</p>
      </div>
    );
  }

  return (
    <MemberPage crumb="Meetings" back={back} title="Entry pass" lead={`${ev.title} · ${istWhen(ev.date)} · ${ev.location}`}>
      <Card className="flex flex-col gap-4 p-6">{body}</Card>
      <ButtonLink href={back} variant="secondary" className="mt-4 w-fit">Back to chapter calendar</ButtonLink>
    </MemberPage>
  );
}
