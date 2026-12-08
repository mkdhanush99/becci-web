// Daily events job. No always-on worker: call this from a Hostinger cron job once a day with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/events
// Also deletes scheme engagement events older than the retention period.
// Sends the day-before reminder to members registered for tomorrow's events (once per event and member).
import { runEventJobs } from "@/lib/events";
import { runMeetingReminders } from "@/lib/one-to-one";
import { cronRoute } from "@/lib/monitoring";
import { purgeSchemeEvents } from "@/lib/scheme-tracking";

export async function GET(req: Request) {
  return cronRoute(req, "events", async () => ({ ...(await runEventJobs()), oneToOne: await runMeetingReminders(), schemeEvents: await purgeSchemeEvents() }));
}
