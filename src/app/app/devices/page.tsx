import { currentSessionId, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { revokeSession } from "../actions";

const label = (ua: string) => `${/iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "Device"} · ${/Edg\//.test(ua) ? "Edge" : /Chrome/.test(ua) ? "Chrome" : /Firefox/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "Browser"}`;

export default async function Devices() {
  const m = await requireMember();
  const [sessions, current] = await Promise.all([db.session.findMany({ where: { memberId: m.id, revokedAt: null }, orderBy: { lastSeen: "desc" } }), currentSessionId()]);
  return (
    <div className="card">
      <h1 className="text-2xl">Devices</h1>
      <p className="mt-1 text-sm text-slate">You stay logged in on these devices until you log them out.</p>
      <ul className="mt-4 divide-y divide-mist">
        {sessions.map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-3 py-3">
            <div><p className="font-semibold">{label(s.device)} {s.id === current && <span className="pill ml-1">This device</span>}</p>
              <p className="text-sm text-slate">Last active {s.lastSeen.toLocaleString("en-IN")}</p></div>
            {s.id !== current && <form action={revokeSession}><input type="hidden" name="id" value={s.id} /><button className="btn-ghost text-sm">Log out</button></form>}
          </li>))}
      </ul>
      {sessions.length > 1 && <form action={revokeSession} className="mt-4"><input type="hidden" name="id" value="others" /><button className="btn-ghost">Log out all other devices</button></form>}
    </div>
  );
}
