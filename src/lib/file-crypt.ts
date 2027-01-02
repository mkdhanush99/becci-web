// Uploaded files are stored encrypted (AES-256-GCM, same key as the encrypted database fields).
// Layout: "BECCIF1\0" | iv (12) | tag (16) | ciphertext. Files without the header were stored before this and are still
// read as they are; encryptFolder() converts them.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { chmod, open, readFile, readdir, rename, rm } from "node:fs/promises";
import path from "node:path";
import { dataKey } from "./secrets";

const MAGIC = Buffer.from("BECCIF1\0", "latin1"), HEAD = MAGIC.length + 28;
export const isSealed = (b: Buffer) => b.length >= HEAD && b.subarray(0, MAGIC.length).equals(MAGIC);

export function seal(plain: Buffer): Buffer {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", dataKey(), iv);
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), ct]);
}
/** The original bytes. Throws when the file was changed or the key is not the one it was stored with. */
export function unseal(b: Buffer): Buffer {
  if (!isSealed(b)) return b;
  const d = createDecipheriv("aes-256-gcm", dataKey(), b.subarray(MAGIC.length, MAGIC.length + 12));
  d.setAuthTag(b.subarray(MAGIC.length + 12, HEAD));
  return Buffer.concat([d.update(b.subarray(HEAD)), d.final()]);
}

const UPLOAD_NAME = /^[a-f0-9]{32}\.(pdf|jpg|png)$/;
/** Encrypts the uploads in a folder that are still plain. Each new copy is read back and compared before it takes the
 *  old one's place in a single rename, so an interruption never loses a file. Returns how many were converted. */
export async function encryptFolder(dir: string, deep = false): Promise<number> {
  let n = 0;
  for (const f of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const at = path.join(dir, f.name);
    if (f.isDirectory() && deep) { n += await encryptFolder(at, true); continue; }
    if (!f.isFile() || !UPLOAD_NAME.test(f.name)) continue;
    const plain = await readFile(at).catch(() => null);
    if (!plain || isSealed(plain)) continue;
    const part = `${at}.sealing`;
    try {
      await rm(part, { force: true });
      const h = await open(part, "wx", 0o600);
      try { await h.writeFile(seal(plain)); await h.sync(); } finally { await h.close(); }
      if (!unseal(await readFile(part)).equals(plain)) throw new Error("the encrypted copy does not match");
      await readFile(at); // deleted by its owner meanwhile: do not bring it back
      await rename(part, at);
      await chmod(at, 0o600);
      n++;
    } catch (e) { await rm(part, { force: true }); console.error("upload encryption: one file left as it was:", (e as Error).message); }
  }
  return n;
}
