import "server-only";
// Resend SDK client. The API key is read from the server environment only — never bundled for the browser.
import { Resend } from "resend";

let client: Resend | null = null;
export function resend(): Resend | null {
  const key = process.env.RESEND_API_KEY;
  if (!key) return null;
  return (client ??= new Resend(key));
}
/** Sender identities on the verified becci.in domain (override per environment). */
export const SENDERS = {
  default: () => process.env.EMAIL_FROM || "BECCI <notifications@becci.in>",
  security: () => process.env.EMAIL_FROM_SECURITY || process.env.EMAIL_FROM || "BECCI Security <security@becci.in>",
};
export const replyTo = () => process.env.EMAIL_REPLY_TO || undefined;
