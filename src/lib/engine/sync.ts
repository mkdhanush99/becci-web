import "server-only";
// BECCI Engine → portal sync. Idempotent: records are upserted by Engine id and a new version is stored only when the
// content checksum changes. A record absent from a complete feed gets missingSince (never deleted); a failed or partial
// fetch marks nothing missing. Scheme assets (logos, banners, guideline PDFs) are copied to UPLOAD_DIR/engine.
import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { db } from "../db";
import { UPLOAD_DIR } from "../upload";
import { EngineError, engineFile, engineJson, enginePages } from "./client";
import { checksum, mapOpportunity, mapScheme, schemeAssets, val, type Json, type Mapped } from "./map";

export type Feed = "tenders" | "opportunities" | "schemes";
export const FEEDS: Feed[] = ["tenders", "opportunities", "schemes"];
export const ASSET_DIR = path.join(UPLOAD_DIR, "engine");

type Result = { feed: Feed; status: string; fetched: number; created: number; updated: number; unchanged: number; missing: number; failed: number; assets: number; error: string };

async function upsert(id: string, m: Mapped, raw: Json, now: Date): Promise<"created" | "updated" | "unchanged"> {
  const sum = checksum(raw), data = JSON.stringify(raw);
  const cur = await db.engineRecord.findUnique({ where: { id }, select: { checksum: true, version: true } });
  if (!cur) {
    await db.engineRecord.create({ data: { id, ...m, data, checksum: sum, version: 1, firstSeenAt: now, lastSyncedAt: now } });
    await db.engineRecordVersion.create({ data: { recordId: id, version: 1, checksum: sum, data } });
    return "created";
  }
  if (cur.checksum === sum) {
    await db.engineRecord.update({ where: { id }, data: { lastSyncedAt: now, missingSince: null, engineVerifiedAt: m.engineVerifiedAt, engineUpdatedAt: m.engineUpdatedAt, status: m.status } });
    return "unchanged";
  }
  const version = cur.version + 1;
  await db.engineRecord.update({ where: { id }, data: { ...m, data, checksum: sum, version, lastSyncedAt: now, missingSince: null } });
  await db.engineRecordVersion.create({ data: { recordId: id, version, checksum: sum, data } });
  return "updated";
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "image/gif": "gif", "application/pdf": "pdf" };

/** Copies a scheme's assets when new or changed (by checksum). Returns how many files were written. */
async function syncAssets(recordId: string, raw: Json): Promise<number> {
  let n = 0;
  for (const a of schemeAssets(raw)) {
    const cur = await db.engineAsset.findUnique({ where: { id: a.id } });
    const meta = { recordId, assetType: a.assetType, title: a.title, originalUrl: a.originalUrl, attribution: a.attribution, placeholder: a.placeholder };
    if (cur && cur.file && cur.sha256 === a.sha256 && (await stat(path.join(ASSET_DIR, cur.file)).then(() => true, () => false))) {
      await db.engineAsset.update({ where: { id: a.id }, data: meta });
      continue;
    }
    try {
      const { buf, mime } = await engineFile(a.url);
      const type = EXT[a.mime] ? a.mime : EXT[mime] ? mime : "";
      if (!type) throw new EngineError(`Unsupported file type ${a.mime || mime}`);
      const sha = createHash("sha256").update(buf).digest("hex");
      if (a.sha256 && sha !== a.sha256) throw new EngineError("Checksum does not match the Engine record");
      const file = `${sha}.${EXT[type]}`;
      await mkdir(ASSET_DIR, { recursive: true });
      await writeFile(path.join(ASSET_DIR, file), buf);
      const data = { ...meta, mime: type, size: buf.length, sha256: sha, file, downloadedAt: new Date(), error: "" };
      await db.engineAsset.upsert({ where: { id: a.id }, update: data, create: { id: a.id, ...data } });
      n++;
    } catch (e) {
      const error = e instanceof Error ? e.message.slice(0, 300) : "download failed";
      await db.engineAsset.upsert({ where: { id: a.id }, update: { ...meta, error }, create: { id: a.id, ...meta, mime: a.mime, size: a.size, sha256: a.sha256, error } });
    }
  }
  return n;
}

export async function syncFeed(feed: Feed, trigger: string): Promise<Result> {
  const run = await db.engineSyncRun.create({ data: { feed, trigger } });
  const r: Result = { feed, status: "ok", fetched: 0, created: 0, updated: 0, unchanged: 0, missing: 0, failed: 0, assets: 0, error: "" };
  const failures: { id: string; error: string }[] = [];
  const now = new Date();
  const kinds = feed === "tenders" ? ["tender"] : feed === "opportunities" ? ["opportunity"] : ["scheme"];
  const seen = new Set<string>();
  let complete = false;
  try {
    let items: Json[];
    if (feed === "tenders") items = await enginePages<Json>("/api/v1/tenders");
    else if (feed === "opportunities") items = (await enginePages<Json>("/api/v1/opportunities")).filter((o) => val(o.category) !== "tender");
    else items = await enginePages<Json>("/api/v1/schemes-directory/schemes", { include_expired: "true" }, 50); // this endpoint allows at most 60 per page
    r.fetched = items.length;
    // An empty feed while the portal holds records is treated as an Engine fault, never as "everything was withdrawn".
    complete = items.length > 0 || (await db.engineRecord.count({ where: { kind: { in: kinds } } })) === 0;
    if (!complete) r.error = "The Engine returned an empty list; existing records were kept as they are.";
    for (const it of items) {
      const id = val(it.id);
      if (!id) { r.failed++; failures.push({ id: "(no id)", error: "record without id" }); continue; }
      seen.add(id);
      try {
        let raw = it;
        if (feed === "schemes") {
          // The list item is a summary; the detail holds eligibility, documents and assets. Fetched only when changed.
          const cur = await db.engineRecord.findUnique({ where: { id }, select: { engineUpdatedAt: true } });
          if (!cur || cur.engineUpdatedAt !== val(it.updated_at)) raw = await engineJson<Json>(`/api/v1/schemes-directory/schemes/${encodeURIComponent(val(it.slug))}`);
          else { await db.engineRecord.update({ where: { id }, data: { lastSyncedAt: now, missingSince: null } }); r.unchanged++; continue; }
        }
        const m = feed === "schemes" ? mapScheme(raw) : mapOpportunity(raw);
        if (!m.title) throw new Error("record without title");
        r[await upsert(id, m, raw, now)]++;
        if (feed === "schemes") r.assets += await syncAssets(id, raw);
      } catch (e) {
        r.failed++; failures.push({ id, error: e instanceof Error ? e.message.slice(0, 300) : "failed" });
      }
    }
    if (complete) {
      const gone = await db.engineRecord.updateMany({ where: { kind: { in: kinds }, id: { notIn: [...seen] }, missingSince: null }, data: { missingSince: now } });
      r.missing = await db.engineRecord.count({ where: { kind: { in: kinds }, missingSince: { not: null } } });
      void gone;
    }
    if (r.failed || !complete) r.status = "partial";
  } catch (e) {
    r.status = "failed";
    r.error = e instanceof Error ? e.message.slice(0, 500) : "sync failed";
  }
  await db.engineSyncRun.update({ where: { id: run.id }, data: { status: r.status, finishedAt: new Date(), fetched: r.fetched, created: r.created, updated: r.updated, unchanged: r.unchanged, missing: r.missing, failed: r.failed, assets: r.assets, error: r.error, log: JSON.stringify(failures.slice(0, 200)) } });
  if (r.status !== "ok") console.error(`[engine] ${feed} sync ${r.status}: ${r.error || `${r.failed} record(s) failed`}`);
  return r;
}

/** All feeds, tenders first. One feed failing does not stop the others. */
export async function syncAll(trigger: string) {
  const out: Result[] = [];
  for (const f of FEEDS) out.push(await syncFeed(f, trigger));
  return out;
}

/** A run is considered stuck after 30 minutes; prevents overlapping syncs. */
export async function syncRunning(): Promise<boolean> {
  return !!(await db.engineSyncRun.findFirst({ where: { status: "running", startedAt: { gt: new Date(Date.now() - 30 * 60_000) } } }));
}
