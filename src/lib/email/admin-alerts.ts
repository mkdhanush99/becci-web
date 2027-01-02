import "server-only";
// Role-appropriate admin alerts. Recipients come from ADMIN_ALERT_EMAILS, e.g.
//   ADMIN_ALERT_EMAILS="membership:officer@becci.in;support:help@becci.in;moderation:mod@becci.in;system:tech@becci.in"
// A group with no addresses falls back to "default:"; with neither, the alert is logged as skipped (in-app console still shows the queue).
import { sendEmail } from "./send";
import { recipientsFor, type AlertGroup } from "./alert-recipients";
export { recipientsFor };

export async function adminAlert(group: AlertGroup, what: string, detail: string, path: string, entity: string) {
  for (const email of recipientsFor(group)) await sendEmail("adminAlert", { email }, { what, detail, path }, { entity: `${group}:${entity}` });
}
