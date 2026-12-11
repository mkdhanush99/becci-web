// Daily growth-features job (no always-on worker): marks Opportunity Exchange items past their closing date as expired.
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/growth
import { expireOpportunities } from "@/lib/exchange-server";
import { cronRoute } from "@/lib/monitoring";

export async function GET(req: Request) {
  return cronRoute(req, "growth", () => expireOpportunities());
}
