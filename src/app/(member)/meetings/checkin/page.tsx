// QR Attendance Check-in landing page (/meetings/checkin?event=<id>&token=<token>).
import type { Metadata } from "next";
import { Alert, ButtonLink, Card, MemberPage } from "@/design/ui";
import { db } from "@/lib/db";
import { checkInEventQr } from "../actions";

export const metadata: Metadata = { title: "Meeting Check-in" };

export default async function CheckInPage({ searchParams }: { searchParams: Promise<{ event?: string; token?: string }> }) {
  const sp = await searchParams;
  const eventId = Number(sp.event);
  const token = sp.token ?? "";

  if (!Number.isInteger(eventId) || eventId <= 0 || !token) {
    return (
      <MemberPage crumb="Meetings" back="/meetings?tab=calendar" title="Meeting check-in">
        <Alert tone="error" title="Invalid QR link">Ask the meeting organiser for the active check-in QR code.</Alert>
      </MemberPage>
    );
  }

  const [ev, res] = await Promise.all([
    db.event.findUnique({ where: { id: eventId } }),
    checkInEventQr(eventId, token, true),
  ]);

  return (
    <MemberPage crumb="Meetings" back="/meetings?tab=calendar" title={ev?.title ?? "Meeting check-in"}>
      <Card className="flex flex-col gap-4 p-6">
        {"error" in res && res.error ? (
          <Alert tone="error" title="Check-in failed">{res.error}</Alert>
        ) : (
          <Alert tone="success" title="Attendance recorded">
            You are checked in for {ev?.title ?? `Meeting #${eventId}`}.
          </Alert>
        )}
        <ButtonLink href="/meetings?tab=calendar" variant="secondary">Back to Chapter Calendar</ButtonLink>
      </Card>
    </MemberPage>
  );
}
