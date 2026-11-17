import "server-only";
import { db } from "./db";

// id → directory-safe public info (never community/certificate).
export async function people(ids: string[]) {
  const rows = await db.member.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true, memberNo: true, data: true } });
  return Object.fromEntries(rows.map((r) => [r.id, { name: r.name, memberNo: r.memberNo, business: (JSON.parse(r.data).enterpriseName as string) || "" }]));
}

export async function notify(memberId: string, title: string, body = "", link = "") {
  await db.notification.create({ data: { memberId, title, body, link } });
}
