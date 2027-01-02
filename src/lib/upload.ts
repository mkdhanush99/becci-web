import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { seal, unseal } from "./file-crypt";
import { PNG_MAX_SIDE, safePng } from "./image-check";

const OK: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
const MAGIC: Record<string, number[]> = { pdf: [0x25, 0x50, 0x44, 0x46], jpg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47] };
// Outside /public, served only via /api/doc to admins. On the server UPLOAD_DIR points outside the
// website folder so redeploys never delete certificates.
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");

// Returns stored file name, "" if no file, or throws a user-facing message.
export async function saveUpload(f: FormDataEntryValue | null, required = false, maxMb = 5, only?: string[]): Promise<string> {
  if (!(f instanceof File) || f.size === 0) { if (required) throw new Error("Please upload the required document."); return ""; }
  const ext = OK[f.type];
  if (!ext || (only && !only.includes(ext))) throw new Error(only?.length === 1 && only[0] === "pdf" ? "Only PDF files are accepted. Save it as PDF and try again." : "Documents must be PDF, JPG or PNG.");
  if (f.size > maxMb * 1024 * 1024) throw new Error(`Each file must be ${maxMb} MB or smaller.`);
  const buf = Buffer.from(await f.arrayBuffer());
  if (!MAGIC[ext].every((b, i) => buf[i] === b)) throw new Error("The file content does not match its type.");
  if (ext === "png" && !safePng(buf)) throw new Error(`This PNG image is damaged or too large. Use an image up to ${PNG_MAX_SIDE}×${PNG_MAX_SIDE} pixels.`);
  await mkdir(UPLOAD_DIR, { recursive: true, mode: 0o700 });
  const name = `${randomBytes(16).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), seal(buf), { mode: 0o600 });
  return name;
}

/** The original bytes of a stored file. Every route that serves an upload reads it through this. */
export const readUpload = async (file: string) => unseal(await readFile(path.join(UPLOAD_DIR, path.basename(file))));
