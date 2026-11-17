import { db } from "@/lib/db";
export default async function Audit() {
  const logs = await db.auditLog.findMany({ orderBy: { at: "desc" }, take: 300 });
  return (
    <div>
      <h1 className="text-2xl">Audit log</h1>
      <div className="mt-4 overflow-x-auto rounded-xl border border-mist bg-white">
        <table className="w-full min-w-[36rem] text-sm"><thead className="bg-tint text-left text-slate"><tr><th className="p-3">When</th><th className="p-3">Actor</th><th className="p-3">Action</th><th className="p-3">Target</th></tr></thead>
          <tbody>{logs.map((l) => <tr key={l.id} className="border-t border-mist"><td className="p-3 whitespace-nowrap">{l.at.toLocaleString("en-IN")}</td><td className="p-3">{l.actorId.slice(-6)}</td><td className="p-3">{l.action}</td><td className="p-3">{l.target}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
