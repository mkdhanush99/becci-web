import { people } from "@/lib/people";

export default async function TicketThread({ messages }: { messages: { id: number; authorId: string; staff: boolean; body: string; createdAt: Date }[] }) {
  const who = await people(messages.map((x) => x.authorId));
  return (
    <ul className="space-y-3">
      {messages.map((x) => (
        <li key={x.id} className={`rounded-xl p-4 ${x.staff ? "bg-tint" : "border border-mist bg-white"}`}>
          <p className="text-xs text-slate"><b>{x.staff ? "BECCI Support" : who[x.authorId]?.name}</b> · {x.createdAt.toLocaleString("en-IN")}</p>
          <p className="mt-1 whitespace-pre-line">{x.body}</p>
        </li>))}
    </ul>
  );
}
