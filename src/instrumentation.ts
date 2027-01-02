// Next.js server hooks. onRequestError records unhandled server errors (scrubbed) for Admin › Monitoring.
export async function register() {
  // Settings check, database mode, file access and the message queue. See lib/startup.ts.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") await (await import("./lib/startup")).onStart();
}

export async function onRequestError(err: unknown, request: { path: string; method: string }, context: { routeType: string }) {
  const e = err as Error & { digest?: string };
  // Expected control flow (redirect / notFound) is not an error.
  if (typeof e?.digest === "string" && /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK)/.test(e.digest)) return;
  // The import must sit inside this check so the Edge bundle never includes Node-only code.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { recordError } = await import("./lib/monitoring");
    await recordError({ source: "server", message: `${e?.name || "Error"}: ${e?.message || String(err)}`, route: `${request.method} ${request.path} (${context.routeType})`, stack: e?.stack, digest: e?.digest });
  }
}
