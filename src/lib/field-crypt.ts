import "server-only";
// Encryption of single database fields.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { dataKey } from "./secrets";

/** AES-256-GCM. Output: base64(iv | tag | ciphertext). */
export function encryptField(plain: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", dataKey(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
export function decryptField(blob: string) {
  const b = Buffer.from(blob, "base64"), d = createDecipheriv("aes-256-gcm", dataKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}
