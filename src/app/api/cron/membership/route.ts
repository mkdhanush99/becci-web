// Daily membership job. No always-on worker: call this from a Hostinger cron job once a day with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/membership
// Marks ended terms EXPIRED and sends the 30- and 7-day renewal reminders (idempotent per term and threshold).
import { runMembershipJobs } from "@/lib/membership";
import { cronRoute } from "@/lib/monitoring";

export async function GET(req: Request) {
  return cronRoute(req, "membership", () => runMembershipJobs());
}
