import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { addContent, deleteContent } from "../actions";

export default async function Content() {
  await requireAdmin("operations", "see");
  const [events, posts] = await Promise.all([db.event.findMany({ orderBy: { date: "desc" } }), db.post.findMany({ orderBy: { createdAt: "desc" } })]);
  const items = [...events.map((e) => ({ kind: "EVENT", id: e.id, title: e.title, when: e.date })), ...posts.map((p) => ({ kind: p.kind, id: p.id, title: p.title, when: p.createdAt }))];
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={addContent} className="card space-y-3">
        <h1 className="text-2xl">Publish</h1>
        <select name="kind" className="field"><option value="NEWS">News</option><option value="KNOWLEDGE">Knowledge article / download</option><option value="EVENT">Event</option></select>
        <input name="title" required placeholder="Title" className="field" />
        <textarea name="body" required rows={5} placeholder="Body / description" className="field" />
        <input name="link" placeholder="Link (registration, PDF, source)" className="field" />
        <p className="text-sm text-slate">For events:</p>
        <input name="date" type="datetime-local" className="field" />
        <input name="location" placeholder="Location" className="field" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="membersOnly" />Members-only details</label>
        <button className="btn">Publish</button>
      </form>
      <div className="card">
        <h2 className="text-lg">Published</h2>
        <ul className="mt-3 divide-y divide-mist">{items.map((i) => (
          <li key={`${i.kind}${i.id}`} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span><span className="pill mr-2">{i.kind}</span>{i.title}</span>
            <form action={deleteContent}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="kind" value={i.kind} /><button className="text-red-800">Delete</button></form>
          </li>))}</ul>
      </div>
    </div>
  );
}
