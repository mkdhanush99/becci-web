"use server";
// Direct messages — every action re-checks the session and the connection on the server.
import { requireMember } from "@/lib/auth";
import * as dm from "@/lib/dm";

export async function sendMessage(convId: string, text: string) {
  const me = await requireMember();
  return dm.send(me, String(convId), String(text ?? ""));
}

export async function startChat(peerId: string) {
  const me = await requireMember();
  return dm.openWith(me, String(peerId));
}

export async function blockChat(convId: string, block: boolean) {
  const me = await requireMember();
  return dm.setBlocked(me, String(convId), !!block);
}

export async function reportMessage(messageId: number, reason: string) {
  const me = await requireMember();
  return dm.report(me, Number(messageId), String(reason ?? ""));
}

export async function saveChatSettings(presence: boolean, receipts: boolean) {
  const me = await requireMember();
  await dm.saveSettings(me.id, { presence: !!presence, receipts: !!receipts });
  return { ok: true as const };
}
