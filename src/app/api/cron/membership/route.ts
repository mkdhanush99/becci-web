// Daily membership job. No always-on worker: call this from a Hostinger cron job once a day with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/membership
// Marks ended terms EXPIRED, sends the 30- and 7-day renewal reminders (idempotent per term and threshold) and
// today's birthday greetings (once per member per year).
import { runMembershipJobs } from "@/lib/membership";
import { runBirthdayGreetings } from "@/lib/birthday";
import { cronRoute } from "@/lib/monitoring";

export async function GET(req: Request) {
  return cronRoute(req, "membership", async () => ({ ...(await runMembershipJobs()), birthdays: await runBirthdayGreetings() }));
}
