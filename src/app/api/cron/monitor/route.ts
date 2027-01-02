// Monitoring pass. No always-on worker: call this from a Hostinger cron job every 10 minutes with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/monitor
// Checks database, disk, errors, email delivery and scheduled jobs; opens/resolves incidents and emails the system admins.
// Also finishes membership payments that Cashfree took but the site could not complete (membership-pay.ts).
import { reconcileOrders } from "@/lib/membership-pay";
import { cronRoute, runMonitor } from "@/lib/monitoring";

export async function GET(req: Request) {
  return cronRoute(req, "monitor", async () => ({ ...(await runMonitor()), payments: await reconcileOrders() }));
}
