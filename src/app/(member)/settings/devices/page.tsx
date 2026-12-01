// T4 › Devices and sessions — revoke one device or sign out everywhere else.
import type { Metadata } from "next";
import { currentSessionId, requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ago } from "@/lib/member-view";
import { Button, Card, Icon, MemberPage, StatusPill } from "@/design/ui";
import { revokeSessions } from "../actions";

export const metadata: Metadata = { title: "Devices and sessions" };
const label = (ua: string) => `${/iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Device"} · ${/Edg\//.test(ua) ? "Edge" : /Chrome|HeadlessChrome/.test(ua) ? "Chrome" : /Firefox/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "Browser"}`;

export default async function Devices() {
  const m = await requireMember();
  const [sessions, current] = await Promise.all([db.session.findMany({ where: { memberId: m.id, revokedAt: null }, orderBy: { lastSeen: "desc" } }), currentSessionId()]);
  return (
    <MemberPage crumb="Settings" back="/settings" title="Devices and sessions" lead="You stay signed in on these devices until you sign them out.">
      <Card as="section" className="px-4 sm:px-5">
        <ul>
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-4 border-b border-border-subtle py-4 last:border-0">
              <Icon name="smartphone" size={20} className="text-text-secondary" />
              <span className="flex min-w-0 flex-1 flex-col"><span className="t-body-m flex items-center gap-2">{label(s.device)}{s.id === current && <StatusPill tone="success">This device</StatusPill>}</span><span className="t-caption text-text-secondary">Signed in {ago(s.createdAt).toLowerCase()} · last active {ago(s.lastSeen).toLowerCase()}</span></span>
              {s.id !== current && <form action={revokeSessions}><input type="hidden" name="id" value={s.id} /><Button variant="secondary" className="min-h-10 px-4">Sign out</Button></form>}
            </li>
          ))}
        </ul>
      </Card>
      {sessions.length > 1 && <form action={revokeSessions} className="mt-4"><input type="hidden" name="id" value="others" /><Button variant="danger" iconLeft="log-out">Sign out everywhere else</Button></form>}
    </MemberPage>
  );
}
