// Fast2SMS DLT route (https://docs.fast2sms.com). POST /dev/bulkV2 with the API key in the `authorization` header.
// `message` is the Message ID of the approved template as shown in Fast2SMS → DLT Manager (not the 19-digit TRAI
// template id); `variables_values` fills the template's {#var#} slots in order, separated by "|".
// No server-only import, so unit tests can load it. Never log the code, the key or the response body.

export const FAST2SMS_URL = "https://www.fast2sms.com/dev/bulkV2";

export type Fast2SmsConfig = { apiKey: string; senderId: string; messageId: string };
export type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

// Indian mobile, 10 digits, starting 6-9. Accepts +91 / 91 / 0 prefixes and spaces.
export function normaliseIndianMobile(raw: string): string {
  const d = raw.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(d)) throw new Error("Fast2SMS: invalid mobile number");
  return d;
}

// Values must not contain the "|" separator; Fast2SMS variables are capped at 30 characters each.
export const cleanVar = (v: string) => v.replace(/\|/g, " ").trim().slice(0, 30);

export function buildFast2SmsBody(cfg: Fast2SmsConfig, mobile: string, values: string[]) {
  return {
    route: "dlt",
    sender_id: cfg.senderId,
    message: cfg.messageId,
    variables_values: values.join("|"),
    numbers: normaliseIndianMobile(mobile),
    flash: 0,
  };
}

export async function sendFast2Sms(cfg: Fast2SmsConfig, mobile: string, values: string[], fetcher: Fetcher = fetch) {
  if (!cfg.apiKey || !cfg.senderId || !cfg.messageId) throw new Error("Fast2SMS: SMS_API_KEY, SMS_SENDER_ID and the template message id are required");
  const res = await fetcher(FAST2SMS_URL, {
    method: "POST",
    headers: { authorization: cfg.apiKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(buildFast2SmsBody(cfg, mobile, values)),
    signal: AbortSignal.timeout(15_000),
  });
  const j = (await res.json().catch(() => ({}))) as { return?: boolean; status_code?: number };
  if (!res.ok || j.return !== true) {
    // Only the numeric status is reported; the body can echo request content.
    const code = typeof j.status_code === "number" ? ` code ${j.status_code}` : "";
    throw new Error(`Fast2SMS failed: HTTP ${res.status}${code}`);
  }
}
