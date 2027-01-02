import { PrismaClient } from "@prisma/client";

// Member.state / Member.district mirror data.reg.state / data.reg.district so admin jurisdiction can be filtered in
// the database. Every create / update / upsert that writes `data` refreshes them; nothing else needs to remember.
function location(data: unknown): { state: string; district: string } | null {
  if (typeof data !== "string") return null;
  try {
    const reg = (JSON.parse(data || "{}").reg ?? {}) as Record<string, unknown>;
    const s = typeof reg.state === "string" ? reg.state : typeof reg.addrState === "string" ? reg.addrState : "";
    return { state: s.trim(), district: typeof reg.district === "string" ? reg.district.trim() : "" };
  } catch { return null; }
}
export const withLocation = <T extends Record<string, unknown> | undefined>(d: T): T => {
  const l = d ? location(d.data) : null;
  return (l ? { ...d, ...l } : d) as T;
};

function make() {
  return new PrismaClient().$extends({
    query: {
      member: {
        create: ({ args, query }) => query({ ...args, data: withLocation(args.data as Record<string, unknown>) as typeof args.data }),
        update: ({ args, query }) => query({ ...args, data: withLocation(args.data as Record<string, unknown>) as typeof args.data }),
        upsert: ({ args, query }) => query({ ...args, create: withLocation(args.create as Record<string, unknown>) as typeof args.create, update: withLocation(args.update as Record<string, unknown>) as typeof args.update }),
      },
      // Each new in-app notification is also sent as a web push (src/lib/push-notify.ts). Never blocks or fails the write.
      notification: {
        create: async ({ args, query }) => {
          const r = await query(args);
          const n = r as unknown as { id?: number | string; memberId?: string; title?: string; link?: string };
          if (n?.memberId && n.title && typeof window === "undefined" && process.env.NEXT_RUNTIME !== "edge") {
            void import("./push-notify").then(({ pushNotification }) => pushNotification({ id: n.id ?? "", memberId: n.memberId!, title: n.title!, link: n.link ?? "" })).catch(() => {});
          }
          return r;
        },
      },
    },
  });
}
type Db = ReturnType<typeof make>;
const g = globalThis as unknown as { db?: Db };
export const db: Db = g.db ?? make();
if (process.env.NODE_ENV !== "production") g.db = db;
