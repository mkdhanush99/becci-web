// Direct messages (/messages). ?c=<chat id> opens a chat; ?to=<member id> starts one with a connection.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { inbox, openWith } from "@/lib/dm";
import { peersFor } from "@/lib/one-to-one";
import { pushPublicKey, pushReady } from "@/lib/push";
import { MessagesClient } from "./MessagesClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ c?: string; to?: string }> }) {
  const me = await requireMember();
  const sp = await searchParams;
  let startError: string | null = null;
  if (sp.to) {
    const r = await openWith(me, String(sp.to));
    if ("id" in r) redirect(`/messages?c=${r.id}`);
    startError = r.error;
  }
  const [chats, peers] = await Promise.all([inbox(me.id), peersFor(me.id)]);
  return (
    <MessagesClient
      meName={me.name}
      initialChats={chats}
      initialOpen={typeof sp.c === "string" ? sp.c : null}
      peers={peers}
      settings={{ presence: me.dmShowPresence, receipts: me.dmReceipts }}
      push={{ ready: pushReady(), key: pushPublicKey() }}
      startError={startError}
    />
  );
}
