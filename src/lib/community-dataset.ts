import "server-only";
// Import of an official community list (e.g. the NCBC Central List of OBCs, state-wise) from a file an officer
// downloaded from the government website. Nothing is fetched or guessed here: every row comes from the uploaded file,
// and the source URL, publication date, version and sha256 checksum are stored with it as a CommunityDataset.
// Rows already in the master list that are missing from the official file are reported, never deleted.
import { createHash } from "node:crypto";
import { db } from "./db";
import { audit } from "./auth";
import { STATES } from "./org";

export const OFFICIAL_HOST = /(^|\.)(gov\.in|nic\.in)$/i;
export const CSV_HEADER = ["state", "entry_no", "name", "aliases"] as const;

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let f = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ",") { row.push(f); f = ""; } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(f); f = ""; if (row.some((x) => x.trim())) rows.push(row); row = [];
    } else f += c;
  }
  row.push(f); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export type ImportInput = { title: string; sourceUrl: string; publishedOn: string; version: string; text: string };
export type ImportResult = { values?: Record<string, string>; error?: string; rows?: number; created?: number; updated?: number; skipped?: { line: number; why: string }[]; missing?: number; datasetId?: number; dryRun?: boolean };

export function checkSource(i: Omit<ImportInput, "text">): string | null {
  if (!i.title.trim()) return "Enter the list title as printed on the source.";
  let u: URL; try { u = new URL(i.sourceUrl); } catch { return "Enter the full https address of the official page or file."; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "Enter the full https address of the official page or file.";
  if (!OFFICIAL_HOST.test(u.hostname)) return "The source must be an official government website (.gov.in or .nic.in).";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.publishedOn)) return "Enter the publication or notification date.";
  if (!i.version.trim()) return "Enter the notification number or version shown on the source.";
  return null;
}

export async function importOfficial(adminId: string, i: ImportInput, dryRun: boolean): Promise<ImportResult> {
  const bad = checkSource(i); if (bad) return { error: bad };
  const table = parseCsv(i.text.replace(/^﻿/, ""));
  const head = (table.shift() ?? []).map((h) => h.trim().toLowerCase());
  if (CSV_HEADER.slice(0, 3).some((h, k) => head[k] !== h)) return { error: `The first line must be the header: ${CSV_HEADER.join(",")}` };
  const skipped: { line: number; why: string }[] = []; const ok: { state: string; entryNo: string; name: string; aliases: string }[] = []; const seen = new Set<string>();
  table.forEach((r, k) => {
    const line = k + 2; const state = (r[0] ?? "").trim().toUpperCase(); const entryNo = (r[1] ?? "").trim(); const name = (r[2] ?? "").replace(/\s+/g, " ").trim(); const aliases = (r[3] ?? "").trim();
    if (!(state in STATES)) return void skipped.push({ line, why: `state “${state}” is not one BECCI serves (${Object.keys(STATES).join(", ")})` });
    if (!name) return void skipped.push({ line, why: "name is empty" });
    if (name.length > 200) return void skipped.push({ line, why: "name is longer than 200 characters" });
    const key = `${state}|${name.toLowerCase()}`; if (seen.has(key)) return void skipped.push({ line, why: "duplicate of an earlier line" });
    seen.add(key); ok.push({ state, entryNo, name, aliases });
  });
  if (!ok.length) return { error: "No usable rows in the file.", skipped };
  const existing = await db.community.findMany({ where: { state: { in: [...new Set(ok.map((r) => r.state))] } } });
  const byKey = new Map(existing.map((c) => [`${c.state}|${c.name.toLowerCase()}`, c]));
  const created = ok.filter((r) => !byKey.has(`${r.state}|${r.name.toLowerCase()}`)).length;
  const missing = existing.filter((c) => c.centralObc && c.active && !seen.has(`${c.state}|${c.name.toLowerCase()}`)).length;
  if (dryRun) return { dryRun: true, rows: ok.length, created, updated: ok.length - created, skipped, missing };

  const checksum = createHash("sha256").update(i.text).digest("hex");
  const reference = `${i.title.trim()} · ${i.version.trim()} · ${i.publishedOn}`;
  const ds = await db.communityDataset.create({ data: { title: i.title.trim(), sourceKind: "official", sourceUrl: i.sourceUrl.trim(), publishedOn: i.publishedOn, version: i.version.trim(), checksum, rows: ok.length, importedBy: adminId, notes: `${skipped.length} line(s) skipped; ${missing} existing Central OBC row(s) not in this file were left unchanged for review.` } });
  await db.$transaction(ok.map((r) => {
    const c = byKey.get(`${r.state}|${r.name.toLowerCase()}`);
    const data = { centralObc: true, entryNo: r.entryNo, datasetId: ds.id, reference, verifiedAt: new Date(), active: true, ...(r.aliases ? { aliases: r.aliases } : {}) };
    return c ? db.community.update({ where: { id: c.id }, data }) : db.community.create({ data: { name: r.name, state: r.state, ...data } });
  }));
  await audit(adminId, "community:import_official", `dataset ${ds.id} ${i.sourceUrl} v${i.version} sha256:${checksum.slice(0, 16)} rows:${ok.length}`);
  return { rows: ok.length, created, updated: ok.length - created, skipped, missing, datasetId: ds.id };
}
