import "server-only";
// OTP SMS through a DLT-registered gateway. Pick with SMS_PROVIDER = msg91 | fast2sms.
// Never log the code or the provider response body (it can echo the message).

type Send = (mobile: string, code: string) => Promise<void>;
const env = (k: string) => {
  const v = process.env[k];
  if (!v) throw new Error(`${k} is not set`);
  return v;
};

const msg91: Send = async (mobile, code) => {
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey: env("SMS_API_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ template_id: env("SMS_DLT_TEMPLATE_ID_OTP"), short_url: "0", recipients: [{ mobiles: `91${mobile}`, [process.env.SMS_OTP_VAR || "otp"]: code }] }),
  });
  if (!res.ok) throw new Error(`MSG91 failed: HTTP ${res.status}`);
};

const fast2sms: Send = async (mobile, code) => {
  const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: { authorization: env("SMS_API_KEY"), "content-type": "application/json" },
    body: JSON.stringify({ route: "dlt", sender_id: env("SMS_SENDER_ID"), message: env("SMS_DLT_TEMPLATE_ID_OTP"), variables_values: code, numbers: mobile, flash: 0 }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.return === false) throw new Error(`Fast2SMS failed: HTTP ${res.status}`);
};

const PROVIDERS: Record<string, Send> = { msg91, fast2sms };

export async function sendOtpSms(mobile: string, code: string) {
  const p = PROVIDERS[process.env.SMS_PROVIDER || ""];
  if (p) return p(mobile, code);
  // No provider: dev prints to the server terminal; production refuses rather than silently dropping the OTP.
  if (process.env.NODE_ENV === "production") throw new Error("SMS_PROVIDER not configured");
  console.log(`\n[DEV SMS → ${mobile}] ${code} is your BECCI verification code. Valid for 5 minutes.\n`);
}
