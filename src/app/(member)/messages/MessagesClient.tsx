"use client";
// Direct messages: chat list + open chat (two panes from 1024px, one at a time on phones).
// Live by polling (no always-running worker): the open chat every 2s while in front, the list every 6s.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Avatar, Button, Icon } from "@/design/ui";
import { Dialog, Toast, Toggle } from "@/design/interactive";
import type { ChatState, ConvView, MsgView, Tick } from "@/lib/dm";
import { blockChat, reportMessage, saveChatSettings, sendMessage, startChat } from "./actions";

type Peer = { id: string; name: string; business: string };
type Local = MsgView & { pending?: boolean; failed?: string; key: string };
type Props = {
  meName: string; initialChats: ConvView[]; initialOpen: string | null; peers: Peer[];
  settings: { presence: boolean; receipts: boolean }; push: { ready: boolean; key: string }; startError: string | null;
};

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const TZ = "Asia/Kolkata";
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s?(am|pm)$/i, (m) => ` ${m.trim().toLowerCase()}`);
function dayLabel(key: string) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
  const yest = new Date(Date.now() - 864e5).toLocaleDateString("en-CA", { timeZone: TZ });
  if (key === today) return "Today";
  if (key === yest) return "Yesterday";
  const d = new Date(`${key}T12:00:00+05:30`);
  return d.toLocaleDateString("en-IN", { timeZone: TZ, day: "numeric", month: "short", ...(key.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) });
}
function listTime(iso: string) {
  const k = dayKey(iso), l = dayLabel(k);
  return l === "Today" ? clock(iso) : l;
}

/** Sent ✓ · Delivered ✓✓ · Seen ✓✓ (gold). */
export function Ticks({ status, pending, className }: { status: Tick | null; pending?: boolean; className?: string }) {
  if (pending) return <span className={cx("inline-flex", className)} aria-label="Sending"><Icon name="clock" size={14} /></span>;
  if (!status) return null;
  const label = status === "seen" ? "Seen" : status === "delivered" ? "Delivered" : "Sent";
  return (
    <svg viewBox="0 0 20 12" width="18" height="12" role="img" aria-label={label} className={cx("shrink-0", status === "seen" ? "text-[#C6A15B]" : "opacity-70", className)} data-tick={status}>
      <path d="M1 6.5 4.5 10 11 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {status !== "sent" && <path d="M7.5 9.2 8.3 10 14.8 2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function Presence({ s, className }: { s: Pick<ChatState, "typing" | "presence" | "online">; className?: string }) {
  if (s.typing) return <span className={cx("t-caption font-medium text-text-gold", className)} data-typing="1">typing…</span>;
  if (s.presence) return <span className={cx("t-caption", s.online ? "text-status-success" : "text-text-secondary", className)}>{s.presence}</span>;
  return null;
}

function PersonBadge({ name, online, size = "s" }: { name: string; online: boolean; size?: "s" | "m" }) {
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar name={name} size={size} />
      {online && <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-bg-surface bg-[#2E9D63]" aria-label="Online" />}
    </span>
  );
}

export function MessagesClient({ meName, initialChats, initialOpen, peers, settings, push, startError }: Props) {
  const [chats, setChats] = useState(initialChats);
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [toast, setToast] = useState<string | null>(startError);
  const [newOpen, setNewOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [prefs, setPrefs] = useState(settings);
  const [q, setQ] = useState("");

  // Keep the URL in step so Back on phones returns to the list and links can open a chat.
  const select = useCallback((id: string | null) => {
    setOpen(id);
    const url = id ? `/messages?c=${id}` : "/messages";
    if (id && !new URLSearchParams(location.search).get("c")) history.pushState(null, "", url);
    else history.replaceState(null, "", url);
  }, []);
  useEffect(() => {
    const pop = () => setOpen(new URLSearchParams(location.search).get("c"));
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  // Chat list refresh.
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await fetch("/api/dm/inbox", { cache: "no-store" });
        if (r.ok && !stop) setChats((await r.json()).chats);
      } catch { /* offline: try again next round */ }
      if (!stop) t = setTimeout(tick, document.visibilityState === "visible" ? 6000 : 20000);
    };
    t = setTimeout(tick, 6000);
    return () => { stop = true; clearTimeout(t); };
  }, []);

  const active = chats.find((c) => c.id === open) ?? null;
  const peerIdsWithChat = new Set(chats.map((c) => c.peer.id));
  const filtered = chats.filter((c) => !q.trim() || `${c.peer.name} ${c.peer.business}`.toLowerCase().includes(q.trim().toLowerCase()));
  const totalUnread = chats.reduce((n, c) => n + c.unread, 0);

  const onThreadUpdate = useCallback((id: string, patch: Partial<ConvView>) => setChats((cs) => {
    const i = cs.findIndex((c) => c.id === id);
    if (i < 0) return cs;
    const next = { ...cs[i], ...patch };
    const rest = cs.filter((_, j) => j !== i);
    return patch.lastAt && patch.lastAt !== cs[i].lastAt ? [next, ...rest] : cs.map((c, j) => (j === i ? next : c));
  }), []);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col px-0 lg:px-8 lg:py-6">
      <div className={cx("flex flex-wrap items-end justify-between gap-3 px-4 pb-4 pt-5 lg:px-0 lg:pt-0", open && "hidden lg:flex")}>
        <div className="min-w-0">
          <p className="t-overline text-text-accent">Biz Connect</p>
          <h1 className="t-h1 font-serif4 text-text-primary">Messages</h1>
          <p className="t-body-s text-text-secondary">{totalUnread ? `${totalUnread} unread` : "Chat one-to-one with your connections."}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setSettingsOpen(true)} aria-label="Chat settings" className="flex size-11 items-center justify-center rounded-ds-md border border-border-default bg-bg-surface text-text-primary hover:bg-bg-subtle"><Icon name="sliders" size={20} /></button>
          <Button type="button" iconLeft="plus" onClick={() => setNewOpen(true)}>New message</Button>
        </div>
      </div>

      <div className={cx("grid min-h-0 grid-rows-[minmax(0,1fr)] overflow-hidden border-border-default bg-bg-surface lg:h-[calc(100dvh-200px)] lg:min-h-[560px] lg:grid-cols-[340px_1fr] lg:rounded-ds-lg lg:border", open && "h-[calc(100dvh-120px)]")}>
        {/* Chat list */}
        <aside className={cx("flex min-h-0 flex-col border-border-default lg:border-r", open && "hidden lg:flex")} aria-label="Chats">
          <PushBanner push={push} />
          <div className="border-b border-border-subtle p-3">
            <label className="flex h-10 items-center gap-2 rounded-ds-md bg-bg-subtle px-3 text-text-secondary">
              <Icon name="search" size={18} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" aria-label="Search chats" className="t-body-s h-full min-w-0 flex-1 bg-transparent text-text-primary outline-none placeholder:text-text-tertiary" />
            </label>
          </div>
          {chats.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-[#10365C] text-[#C6A15B]"><Icon name="message" size={26} /></span>
              <p className="t-h4 text-text-primary">No chats yet</p>
              <p className="t-body-s max-w-[260px] text-text-secondary">{peers.length ? "Start a conversation with one of your connections." : "Connect with members first. You can message anyone you're connected with."}</p>
              {peers.length > 0 && <Button type="button" variant="secondary" onClick={() => setNewOpen(true)}>Start a chat</Button>}
            </div>
          ) : (
            <ul className="min-h-0 flex-1 overflow-y-auto" role="list">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => select(c.id)} aria-current={open === c.id ? "true" : undefined} data-chat={c.peer.name}
                    className={cx("ds-motion flex w-full items-center gap-3 border-b border-border-subtle px-4 py-3 text-left hover:bg-bg-subtle", open === c.id && "bg-bg-accent-soft")}>
                    <PersonBadge name={c.peer.name} online={c.online} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className={cx("t-label-m truncate text-text-primary", c.unread > 0 && "font-semibold")}>{c.peer.name}</span>
                        <span className={cx("t-caption shrink-0", c.unread ? "font-semibold text-text-gold" : "text-text-tertiary")}>{c.last ? listTime(c.last.at) : ""}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {c.typing ? <Presence s={c} /> : (
                          <>
                            {c.last?.mine && <Ticks status={c.last.status} className="text-text-secondary" />}
                            <span className={cx("t-body-s truncate", c.unread ? "text-text-primary" : "text-text-secondary")}>{c.last ? c.last.body : c.peer.business || "Say hello"}</span>
                          </>
                        )}
                        {c.unread > 0 && <span className="t-caption ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C6A15B] px-1.5 font-semibold text-[#081A30]" aria-label={`${c.unread} unread`}>{c.unread}</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="t-body-s p-6 text-center text-text-secondary">No chats match “{q}”.</li>}
            </ul>
          )}
        </aside>

        {/* Open chat */}
        <section className={cx("min-h-0 flex-col", open ? "flex" : "hidden lg:flex")} aria-label="Chat">
          {open ? (
            <Thread key={open} id={open} summary={active} meName={meName} receipts={prefs.receipts} onBack={() => select(null)} onUpdate={onThreadUpdate} toast={setToast} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-[#F7F5EF] p-8 text-center">
              <span className="flex size-16 items-center justify-center rounded-full bg-[#10365C] text-[#C6A15B]"><Icon name="message" size={28} /></span>
              <p className="t-h3 font-serif4 text-text-primary">Your conversations</p>
              <p className="t-body-s max-w-[320px] text-text-secondary">Pick a chat on the left. Messages stay between you and the member you write to.</p>
            </div>
          )}
        </section>
      </div>

      <NewChatDialog open={newOpen} onClose={() => setNewOpen(false)} peers={peers} withChat={peerIdsWithChat}
        onStarted={async (id) => {
          setNewOpen(false);
          const r = await fetch("/api/dm/inbox", { cache: "no-store" }).catch(() => null);
          if (r?.ok) setChats((await r.json()).chats);
          select(id);
        }} onError={setToast} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} prefs={prefs} push={push}
        onSaved={(p) => { setPrefs(p); setToast("Chat settings saved"); }} />
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Thread({ id, summary, meName, receipts, onBack, onUpdate, toast }: {
  id: string; summary: ConvView | null; meName: string; receipts: boolean; onBack: () => void;
  onUpdate: (id: string, patch: Partial<ConvView>) => void; toast: (m: string) => void;
}) {
  const [msgs, setMsgs] = useState<Local[]>([]);
  const [st, setSt] = useState<ChatState & { peer: { id: string; name: string } } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [more, setMore] = useState(false);
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [reporting, setReporting] = useState<Local | null>(null);
  const [pending, start] = useTransition();
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const lastId = useRef(0);
  const stick = useRef(true);
  const lastTyping = useRef(0);
  const updateRef = useRef(onUpdate);
  useEffect(() => { updateRef.current = onUpdate; });

  const merge = useCallback((incoming: MsgView[], ticks: { id: number; status: Tick }[] = []) => {
    setMsgs((cur) => {
      const byId = new Map(cur.filter((m) => m.id > 0).map((m) => [m.id, m]));
      for (const m of incoming) byId.set(m.id, { ...m, key: String(m.id) });
      for (const t of ticks) { const m = byId.get(t.id); if (m) byId.set(t.id, { ...m, status: t.status }); }
      const pend = cur.filter((m) => m.id <= 0);
      return [...[...byId.values()].sort((a, b) => a.id - b.id), ...pend];
    });
    const max = incoming.reduce((n, m) => Math.max(n, m.id), 0);
    if (max > lastId.current) lastId.current = max;
  }, []);

  // Initial load + polling.
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const visible = document.visibilityState === "visible";
      try {
        const r = await fetch(`/api/dm/sync?c=${encodeURIComponent(id)}&after=${lastId.current}&v=${visible ? 1 : 0}`, { cache: "no-store" });
        if (r.status === 404) { if (!stop) { toast("Chat not found."); onBack(); } return; }
        if (r.ok && !stop) {
          const d = await r.json();
          const first = lastId.current === 0;
          merge(d.messages, d.ticks);
          if (first) setMore(!!d.more);
          setSt({ typing: d.typing, online: d.online, presence: d.presence, canSend: d.canSend, blocked: d.blocked, reason: d.reason, peer: d.peer });
          setLoaded(true);
          if (visible && d.messages.some((m: MsgView) => !m.mine)) window.dispatchEvent(new Event("becci:presence"));
          const last = d.messages[d.messages.length - 1] as MsgView | undefined;
          updateRef.current(id, { typing: d.typing, online: d.online, presence: d.presence, canSend: d.canSend, blocked: d.blocked, reason: d.reason, ...(visible ? { unread: 0 } : {}), ...(last ? { last, lastAt: last.at } : {}) });
        }
      } catch { /* offline: keep what we have */ }
      if (!stop) t = setTimeout(poll, document.visibilityState === "visible" ? 2000 : 8000);
    };
    poll();
    const wake = () => { clearTimeout(t); if (!stop) poll(); };
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => { stop = true; clearTimeout(t); window.removeEventListener("focus", wake); document.removeEventListener("visibilitychange", wake); };
  }, [id, merge, onBack, toast]);

  // Stay pinned to the newest message unless the member scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs, st?.typing]);
  const onScroll = () => {
    const el = scroller.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  async function loadOlder() {
    const first = msgs.find((m) => m.id > 0);
    if (!first) return;
    const el = scroller.current, h = el?.scrollHeight ?? 0;
    const r = await fetch(`/api/dm/sync?c=${encodeURIComponent(id)}&before=${first.id}&v=0`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    const d = await r.json();
    stick.current = false;
    merge(d.messages);
    setMore(!!d.more);
    requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - h; });
  }

  function onType(v: string) {
    setText(v);
    setErr(null);
    const now = Date.now();
    if (v.trim() && now - lastTyping.current > 3000) {
      lastTyping.current = now;
      fetch("/api/dm/typing", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ c: id }) }).catch(() => {});
    }
  }

  function send(body = text, retryKey?: string) {
    const clean = body.trim();
    if (!clean) return;
    const key = retryKey ?? `tmp-${Date.now()}-${Math.random()}`;
    const temp: Local = { id: -Date.now(), key, mine: true, body: clean, at: new Date().toISOString(), status: null, pending: true };
    setMsgs((cur) => [...cur.filter((m) => m.key !== key), temp]);
    if (!retryKey) setText("");
    stick.current = true;
    lastTyping.current = 0;
    input.current?.focus();
    start(async () => {
      const r = await sendMessage(id, clean);
      if ("error" in r) {
        setMsgs((cur) => cur.map((m) => (m.key === key ? { ...m, pending: false, failed: r.error } : m)));
        setErr(r.error);
        return;
      }
      setMsgs((cur) => [...cur.filter((m) => m.key !== key && m.id !== r.message.id), { ...r.message, key: String(r.message.id) }].sort((a, b) => (a.id <= 0 ? 1 : b.id <= 0 ? -1 : a.id - b.id)));
      if (r.message.id > lastId.current) lastId.current = r.message.id;
      onUpdate(id, { last: r.message, lastAt: r.message.at });
    });
  }

  const name = st?.peer.name ?? summary?.peer.name ?? "Chat";
  const s = st ?? summary;
  const groups = useMemo(() => {
    const out: { day: string; items: Local[] }[] = [];
    for (const m of msgs) {
      const k = dayKey(m.at);
      if (!out.length || out[out.length - 1].day !== k) out.push({ day: k, items: [] });
      out[out.length - 1].items.push(m);
    }
    return out;
  }, [msgs]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-border-default bg-bg-surface px-3 py-2.5 lg:px-5">
        <button type="button" onClick={onBack} aria-label="Back to chats" className="flex size-10 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle lg:hidden"><Icon name="arrow-left" size={22} /></button>
        <PersonBadge name={name} online={!!s?.online} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="t-h4 truncate text-text-primary">{name}</h2>
          <div className="min-h-[18px] truncate" aria-live="polite">{s ? (s.typing || s.presence ? <Presence s={s} /> : <span className="t-caption text-text-secondary">{summary?.peer.business || "BECCI member"}</span>) : null}</div>
        </div>
        <div className="relative">
          <button type="button" onClick={() => setMenu((v) => !v)} aria-label="Chat options" aria-expanded={menu} className="flex size-10 items-center justify-center rounded-ds-md text-text-primary hover:bg-bg-subtle"><Icon name="more" size={22} /></button>
          {menu && (
            <div role="menu" className="elev-overlay absolute right-0 z-30 mt-1 w-56 rounded-ds-md border border-border-default bg-bg-surface p-1" onMouseLeave={() => setMenu(false)}>
              {s?.blocked === "me"
                ? <button role="menuitem" type="button" className="t-body-s flex w-full items-center gap-2 rounded-ds-sm px-3 py-2.5 text-left hover:bg-bg-subtle" onClick={() => { setMenu(false); start(async () => { const r = await blockChat(id, false); if ("error" in r) toast(r.error); else { toast(`${name} unblocked`); setSt((x) => (x ? { ...x, blocked: null } : x)); lastId.current = Math.max(0, lastId.current); } }); }}><Icon name="check-circle" size={18} />Unblock {name}</button>
                : <button role="menuitem" type="button" className="t-body-s flex w-full items-center gap-2 rounded-ds-sm px-3 py-2.5 text-left text-status-error hover:bg-bg-subtle" onClick={() => { setMenu(false); setConfirmBlock(true); }}><Icon name="lock" size={18} />Block {name}</button>}
            </div>
          )}
        </div>
      </header>

      {/* Messages */}
      <div ref={scroller} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto bg-[#F7F5EF] px-3 py-4 lg:px-8" data-testid="thread">
        {more && <div className="mb-3 flex justify-center"><button type="button" onClick={loadOlder} className="t-caption rounded-full border border-border-default bg-bg-surface px-3 py-1.5 text-text-secondary hover:bg-bg-subtle">Load earlier messages</button></div>}
        {loaded && msgs.length === 0 && (
          <div className="mx-auto mt-10 flex max-w-[300px] flex-col items-center gap-2 text-center">
            <PersonBadge name={name} online={!!s?.online} />
            <p className="t-h4 text-text-primary">Say hello to {name.split(" ")[0]}</p>
            <p className="t-body-s text-text-secondary">Only the two of you can read this chat.</p>
          </div>
        )}
        {!loaded && <div className="flex flex-col gap-3" aria-busy="true">{[60, 40, 70].map((w, i) => <div key={i} className={cx("h-10 animate-pulse rounded-2xl bg-bg-muted", i % 2 ? "self-end" : "self-start")} style={{ width: `${w}%` }} />)}</div>}
        {groups.map((g) => (
          <div key={g.day} className="flex flex-col gap-1.5">
            <div className="sticky top-0 z-10 my-2 flex justify-center"><span className="t-caption rounded-full bg-bg-surface/95 px-3 py-1 text-text-secondary shadow-sm">{dayLabel(g.day)}</span></div>
            {g.items.map((m, i) => {
              const prev = g.items[i - 1];
              const joined = prev && prev.mine === m.mine;
              return (
                <div key={m.key} className={cx("group flex max-w-full", m.mine ? "justify-end" : "justify-start", !joined && "mt-1.5")} data-msg={m.mine ? "mine" : "theirs"}>
                  {!m.mine && (
                    <button type="button" onClick={() => setReporting(m)} aria-label="Report message" className="order-last ml-1 self-center rounded-full p-1.5 text-text-tertiary opacity-0 hover:bg-bg-subtle focus:opacity-100 group-hover:opacity-100"><Icon name="flag" size={14} /></button>
                  )}
                  <div className={cx("max-w-[82%] rounded-2xl px-3.5 py-2 shadow-[0_1px_1px_rgba(8,26,48,0.06)] lg:max-w-[68%]",
                    m.mine ? "bg-[#10365C] text-white" : "border border-border-subtle bg-bg-surface text-text-primary",
                    m.mine ? (joined ? "rounded-tr-md" : "rounded-tr-sm") : (joined ? "rounded-tl-md" : "rounded-tl-sm"),
                    m.failed && "ring-2 ring-status-error")}>
                    <p className="t-body-m whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{m.body}</p>
                    <span className={cx("mt-0.5 flex items-center justify-end gap-1 text-[11px] leading-4", m.mine ? "text-white/70" : "text-text-tertiary")}>
                      {clock(m.at)}
                      {m.mine && <Ticks status={m.status} pending={m.pending} />}
                    </span>
                  </div>
                  {m.failed && (
                    <button type="button" onClick={() => send(m.body, m.key)} className="t-caption order-first mr-2 self-center font-medium text-status-error underline">Retry</button>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        {s?.typing && (
          <div className="mt-2 flex justify-start" aria-label={`${name} is typing`}>
            <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border border-border-subtle bg-bg-surface px-4 py-3">
              {[0, 1, 2].map((i) => <span key={i} className="dm-dot size-1.5 rounded-full bg-[#C6A15B]" style={{ animationDelay: `${i * 150}ms` }} />)}
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-border-default bg-bg-surface px-3 py-2.5 lg:px-5">
        {s && !s.canSend ? (
          <p className="t-body-s py-2 text-center text-text-secondary">{s.reason}</p>
        ) : (
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label htmlFor="dm-input" className="sr-only">Message {name}</label>
            <textarea id="dm-input" ref={input} rows={1} value={text} maxLength={2000} placeholder="Type a message"
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }}
              className="t-body-m field-sizing-content max-h-36 min-h-11 flex-1 resize-none rounded-[22px] border border-border-default bg-bg-subtle px-4 py-2.5 text-text-primary outline-none placeholder:text-text-tertiary focus:border-[#10365C] focus:bg-bg-surface" />
            <button type="submit" disabled={!text.trim()} aria-label="Send"
              className="ds-motion flex size-11 shrink-0 items-center justify-center rounded-full bg-[#10365C] text-white enabled:hover:bg-[#081A30] enabled:active:scale-95 disabled:opacity-40">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h13M12 5l7 7-7 7" /></svg>
            </button>
          </form>
        )}
        {err && <p className="t-caption mt-1 text-status-error" role="alert">{err}</p>}
        {text.length > 1800 && <p className="t-caption mt-1 text-right text-text-tertiary">{2000 - text.length} characters left</p>}
      </div>

      <Dialog open={confirmBlock} onClose={() => setConfirmBlock(false)} tone="destructive" title={`Block ${name}?`}
        actions={<><Button type="button" variant="secondary" onClick={() => setConfirmBlock(false)}>Go back</Button><Button type="button" variant="danger" disabled={pending} onClick={() => start(async () => {
          const r = await blockChat(id, true);
          setConfirmBlock(false);
          if ("error" in r) toast(r.error); else { toast(`${name} blocked`); setSt((x) => (x ? { ...x, blocked: "me", canSend: false, reason: "You blocked this member. Unblock to send messages.", typing: false, presence: null, online: false } : x)); }
        })}>Block</Button></>}>
        Neither of you will be able to send messages in this chat, and you won&apos;t see each other&apos;s online status. You can unblock anytime from the chat menu.
      </Dialog>
      <ReportDialog m={reporting} onClose={() => setReporting(null)} onDone={() => { setReporting(null); toast("Reported. Our team will review it."); }} />
      <span className="sr-only">Signed in as {meName}. {receipts ? "" : "Read receipts are off."}</span>
    </div>
  );
}

function ReportDialog({ m, onClose, onDone }: { m: Local | null; onClose: () => void; onDone: () => void }) {
  const [why, setWhy] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog open={!!m} onClose={() => { onClose(); setErr(null); }} tone="destructive" title="Report this message?"
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" variant="danger" disabled={pending} onClick={() => start(async () => {
        if (!m) return;
        const r = await reportMessage(m.id, why);
        if ("error" in r) setErr(r.error); else { setWhy(""); setErr(null); onDone(); }
      })}>Report</Button></>}>
      <div className="flex flex-col gap-2">
        <p>A copy of this message goes to the BECCI moderation team. The sender isn&apos;t told who reported it.</p>
        {m && <blockquote className="t-body-s rounded-ds-md border-l-4 border-[#C6A15B] bg-bg-subtle p-3 text-text-primary">{m.body.slice(0, 300)}</blockquote>}
        <label htmlFor="dm-report" className="t-label-m text-text-primary">What&apos;s wrong?</label>
        <textarea id="dm-report" value={why} onChange={(e) => setWhy(e.target.value)} rows={3} maxLength={500} className="t-body-m rounded-ds-md border border-border-default bg-bg-surface p-3 text-text-primary outline-none focus:border-[#10365C]" />
        {err && <p className="t-caption text-status-error" role="alert">{err}</p>}
      </div>
    </Dialog>
  );
}

function NewChatDialog({ open, onClose, peers, withChat, onStarted, onError }: { open: boolean; onClose: () => void; peers: Peer[]; withChat: Set<string>; onStarted: (id: string) => void; onError: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const list = peers.filter((p) => !q.trim() || `${p.name} ${p.business}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Dialog open={open} onClose={onClose} title="New message">
      {peers.length === 0 ? (
        <p>You can message members you&apos;re connected with. Send a connection request from a member&apos;s Passport first.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <label className="flex h-11 items-center gap-2 rounded-ds-md border border-border-default px-3">
            <Icon name="search" size={18} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search connections" aria-label="Search connections" className="t-body-m min-w-0 flex-1 bg-transparent text-text-primary outline-none" />
          </label>
          <ul className="-mx-2 max-h-[50vh] overflow-y-auto" role="list">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" disabled={pending} onClick={() => start(async () => { const r = await startChat(p.id); if ("error" in r) onError(r.error); else onStarted(r.id); })}
                  className="flex w-full items-center gap-3 rounded-ds-md px-2 py-2.5 text-left hover:bg-bg-subtle">
                  <Avatar name={p.name} size="s" />
                  <span className="flex min-w-0 flex-1 flex-col"><span className="t-label-m truncate text-text-primary">{p.name}</span>{p.business && <span className="t-caption truncate text-text-secondary">{p.business}</span>}</span>
                  {withChat.has(p.id) && <span className="t-caption text-text-tertiary">Open chat</span>}
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="t-body-s p-4 text-center">No connections match.</li>}
          </ul>
        </div>
      )}
    </Dialog>
  );
}

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
type PushState = "unsupported" | "off-site" | "denied" | "off" | "on" | "busy";

function usePush(push: { ready: boolean; key: string }) {
  const [state, setState] = useState<PushState>("busy");
  useEffect(() => {
    if (!push.ready || !push.key) { setState("off-site"); return; }
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) { setState("unsupported"); return; }
    if (Notification.permission === "denied") { setState("denied"); return; }
    navigator.serviceWorker.getRegistration().then((reg) => reg?.pushManager.getSubscription()).then((s) => setState(s ? "on" : "off")).catch(() => setState("off"));
  }, [push.ready, push.key]);
  const enable = async () => {
    setState("busy");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return false; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(push.key) }));
      const r = await fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      setState(r.ok ? "on" : "off");
      return r.ok;
    } catch { setState("off"); return false; }
  };
  const disable = async () => {
    setState("busy");
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
    } catch { /* ignore */ }
    setState("off");
  };
  return { state, enable, disable };
}

function PushBanner({ push }: { push: { ready: boolean; key: string } }) {
  const { state, enable } = usePush(push);
  const [hidden, setHidden] = useState(false);
  useEffect(() => { try { setHidden(localStorage.getItem("becci_push_banner") === "hidden"); } catch { /* storage blocked */ } }, []);
  if (hidden || state !== "off") return null;
  return (
    <div className="flex items-start gap-3 border-b border-border-subtle bg-[#10365C] px-4 py-3 text-white">
      <Icon name="bell" size={20} className="mt-0.5 text-[#C6A15B]" />
      <div className="min-w-0 flex-1">
        <p className="t-label-m">Get notified of new messages</p>
        <p className="t-caption text-white/75">On this device, even when BECCI isn&apos;t open. No message text is shown.</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={enable} className="t-label-s rounded-ds-sm bg-[#C6A15B] px-3 py-1.5 font-semibold text-[#081A30]">Turn on</button>
          <button type="button" onClick={() => { setHidden(true); try { localStorage.setItem("becci_push_banner", "hidden"); } catch { /* ignore */ } }} className="t-label-s rounded-ds-sm px-3 py-1.5 text-white/80 hover:bg-white/10">Not now</button>
        </div>
      </div>
    </div>
  );
}

function SettingsDialog({ open, onClose, prefs, push, onSaved }: { open: boolean; onClose: () => void; prefs: { presence: boolean; receipts: boolean }; push: { ready: boolean; key: string }; onSaved: (p: { presence: boolean; receipts: boolean }) => void }) {
  const [p, setP] = useState(prefs);
  const [pending, start] = useTransition();
  const { state, enable, disable } = usePush(push);
  useEffect(() => { if (open) setP(prefs); }, [open, prefs]);
  const pushNote: Record<PushState, string> = {
    "off-site": "Push notifications aren't switched on for BECCI yet. You'll still see new messages here and in Notifications.",
    unsupported: "This browser doesn't support push notifications. On iPhone, add BECCI to your Home Screen first.",
    denied: "Notifications are blocked for BECCI in your browser settings. Allow them there, then come back.",
    off: "Off on this device.", on: "On for this device.", busy: "Checking…",
  };
  return (
    <Dialog open={open} onClose={onClose} title="Chat settings"
      actions={<><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="button" disabled={pending} onClick={() => start(async () => { await saveChatSettings(p.presence, p.receipts); onSaved(p); onClose(); })}>Save</Button></>}>
      <div className="flex flex-col gap-4">
        <div>
          <Toggle label="Show when I'm online and last seen" checked={p.presence} onChange={(v) => setP({ ...p, presence: v })} />
          <p className="t-caption pl-[52px] text-text-tertiary">If you turn this off, you won&apos;t see other members&apos; online status or last seen either.</p>
        </div>
        <div>
          <Toggle label="Read receipts" checked={p.receipts} onChange={(v) => setP({ ...p, receipts: v })} />
          <p className="t-caption pl-[52px] text-text-tertiary">Gold ticks show a message was seen. If you turn this off, you won&apos;t see them on your messages either.</p>
        </div>
        <div className="rounded-ds-md border border-border-default p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><p className="t-label-m text-text-primary">Push notifications</p><p className="t-caption text-text-secondary" data-push-state={state}>{pushNote[state]}</p></div>
            {state === "off" && <Button type="button" variant="secondary" onClick={enable}>Turn on</Button>}
            {state === "on" && <Button type="button" variant="ghost" onClick={disable}>Turn off</Button>}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
