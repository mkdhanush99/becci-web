// BECCI Engine sync (docs/BECCI_ENGINE_INTEGRATION.md). Call from a Hostinger cron job every 6 hours:
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/engine
// Imports tenders, other opportunities and schemes into the portal database, then sends due deadline reminders and saved-search alerts.
import { cronRoute } from "@/lib/monitoring";
import { syncAll, syncRunning } from "@/lib/engine/sync";
import { notifySavedSearches, sendDueReminders } from "@/lib/engine/discover";

export const maxDuration = 600;

export async function GET(req: Request) {
  return cronRoute(req, "engine", async () => {
    const runs = (await syncRunning()) ? [] : await syncAll("cron");
    return { runs, reminders: await sendDueReminders(), savedSearchAlerts: runs.length ? await notifySavedSearches() : 0 };
  });
}
