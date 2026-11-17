import Page from "@/components/Page";
import { db } from "@/lib/db";
export default async function Posts({ kind, title }: { kind: "NEWS" | "KNOWLEDGE"; title: string }) {
  const posts = await db.post.findMany({ where: { kind }, orderBy: { createdAt: "desc" } });
  return (
    <Page title={title}>
      {!posts.length && <p className="text-slate">Nothing published yet.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {posts.map((p) => (
          <article key={p.id} className="card">
            <p className="text-xs text-stone">{p.createdAt.toLocaleDateString("en-IN", { dateStyle: "medium" })}</p>
            <h2 className="mt-1 text-lg">{p.title}</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-slate">{p.body}</p>
            {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-semibold text-bluetext underline">Read / download ↗</a>}
          </article>
        ))}
      </div>
    </Page>
  );
}
