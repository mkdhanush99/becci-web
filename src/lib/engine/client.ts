import "server-only";
// BECCI Engine HTTP client (server only). Public read endpoints need no credentials (Engine handover, section 1).
// Base URL: ENGINE_API_BASE_URL (https only, or http to localhost for tests). Retries 429/5xx with 1s, 2s, 4s backoff.

const DEFAULT_BASE = "https://becci-api.azurewebsites.net";

export function engineBase(): string {
  const raw = (process.env.ENGINE_API_BASE_URL || DEFAULT_BASE).trim().replace(/\/+$/, "");
  try {
    const u = new URL(raw);
    const local = u.hostname === "127.0.0.1" || u.hostname === "localhost";
    if (u.protocol === "https:" || (u.protocol === "http:" && local)) return raw;
  } catch {}
  return DEFAULT_BASE;
}

const timeoutMs = () => Math.min(120_000, Math.max(3_000, Number(process.env.ENGINE_TIMEOUT_MS) || 25_000));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class EngineError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

async function request(path: string, retries = 3): Promise<Response> {
  let last: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetch(`${engineBase()}${path}`, { cache: "no-store", signal: AbortSignal.timeout(timeoutMs()), headers: { accept: "application/json, */*" } });
      if ((r.status === 429 || r.status >= 500) && attempt < retries) { await sleep(1000 * 2 ** attempt); continue; }
      if (!r.ok) throw new EngineError(`Engine ${path.split("?")[0]} answered HTTP ${r.status}`, r.status);
      return r;
    } catch (e) {
      last = e;
      if (e instanceof EngineError) throw e;
      if (attempt < retries) { await sleep(1000 * 2 ** attempt); continue; }
    }
  }
  throw new EngineError(`Engine ${path.split("?")[0]} unreachable: ${last instanceof Error ? last.message : String(last)}`);
}

export async function engineJson<T = unknown>(path: string): Promise<T> {
  return (await request(path)).json() as Promise<T>;
}

/** Binary download (scheme assets). Refuses anything larger than maxBytes. */
export async function engineFile(path: string, maxBytes = 25 * 1024 * 1024): Promise<{ buf: Buffer; mime: string }> {
  const r = await request(path, 2);
  const len = Number(r.headers.get("content-length") || 0);
  if (len > maxBytes) throw new EngineError(`File too large (${len} bytes)`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > maxBytes) throw new EngineError(`File too large (${buf.length} bytes)`);
  return { buf, mime: (r.headers.get("content-type") || "").split(";")[0].trim() };
}

export type Page<T> = { items: T[]; total: number; page: number; limit: number; has_more: boolean };

/** Walks every page of a list endpoint. Throws if any page fails, so callers never treat a partial feed as complete. */
export async function enginePages<T>(path: string, params: Record<string, string> = {}, limit = 100, maxPages = 200): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const qs = new URLSearchParams({ ...params, page: String(page), limit: String(limit) });
    const p = await engineJson<Page<T>>(`${path}?${qs}`);
    if (!Array.isArray(p.items)) throw new EngineError(`Engine ${path} returned no items list`);
    out.push(...p.items);
    if (!p.has_more || p.items.length === 0) return out;
  }
  throw new EngineError(`Engine ${path} has more than ${maxPages} pages`);
}
