// Daily events job. No always-on worker: call this from a Hostinger cron job once a day with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/events
// Sends the day-before reminder to members registered for tomorrow's events (once per event and member).
import { runEventJobs } from "@/lib/events";
import { runMeetingReminders } from "@/lib/one-to-one";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("forbidden", { status: 403 });
  return Response.json({ ...(await runEventJobs()), oneToOne: await runMeetingReminders() });
}
