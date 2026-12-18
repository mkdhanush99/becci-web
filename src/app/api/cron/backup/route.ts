// Daily database backup with restore test. No always-on worker: call this from a Hostinger cron job once a day with
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://member.becci.in/api/cron/backup
// Writes a dated copy next to the database (or BACKUP_DIR), checks it opens and matches, keeps the newest 14.
import { cronRoute } from "@/lib/monitoring";
import { runBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return cronRoute(req, "backup", () => runBackup());
}
