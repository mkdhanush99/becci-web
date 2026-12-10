"use server";
// Official community list import. Master-data edit permission only; audited in the library.
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { importOfficial, type ImportResult } from "@/lib/community-dataset";

export async function importDataset(_: ImportResult | null, fd: FormData): Promise<ImportResult> {
  const a = await requireAdmin("masterdata");
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  // Typed values come back so the form keeps them (React resets a form after its action).
  const values = { title: s("title"), sourceUrl: s("sourceUrl"), publishedOn: s("publishedOn"), version: s("version") };
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { values, error: "Choose the CSV file." };
  if (file.size > 2_000_000) return { values, error: "The file is larger than 2 MB." };
  if (!/\.csv$/i.test(file.name)) return { values, error: "Upload a .csv file (save the official table as CSV first)." };
  const res = await importOfficial(a.id, { ...values, text: await file.text() }, s("mode") !== "import");
  if (!res.error && !res.dryRun) { revalidatePath("/admin/castes"); return res; }
  return { ...res, values };
}
