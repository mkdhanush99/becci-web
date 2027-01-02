// One cron job for everything. Call every 10 minutes with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/all
// Runs monitoring each time, then any other job that is due (see JOBS in lib/monitoring.ts). The separate
// /api/cron/* addresses still work.
import { cronAuthorised, dueJobs, JOBS } from "@/lib/monitoring";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAuthorised(req)) return new Response("forbidden", { status: 403 });
  const due = await dueJobs();
  const ran: Record<string, number> = {};
  for (const key of due) {
    const route = await import(`../${key}/route`) as { GET: (r: Request) => Promise<Response> };
    ran[key] = (await route.GET(req)).status; // each route records its own run and errors
  }
  const failed = Object.values(ran).some((s) => s >= 400);
  return Response.json({ ran, skipped: JOBS.map((j) => j.key).filter((k) => !due.includes(k)) }, { status: failed ? 500 : 200 });
}
