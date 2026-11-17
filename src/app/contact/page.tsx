import Page from "@/components/Page";
import { db } from "@/lib/db";
import { ORG } from "@/lib/org";
export const metadata = { title: "Contact Us" };

async function send(fd: FormData) {
  "use server";
  const s = (k: string, n: number) => String(fd.get(k) || "").trim().slice(0, n);
  const [name, email, message] = [s("name", 100), s("email", 200), s("message", 3000)];
  if (name && email.includes("@") && message) await db.enquiry.create({ data: { name, email, message } });
  const { redirect } = await import("next/navigation");
  redirect("/contact?sent=1");
}

export default async function Contact({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const { sent } = await searchParams;
  return (
    <Page title="Contact Us">
      <div className="grid gap-10 md:grid-cols-2">
        <div className="space-y-3 text-slate">
          <h2 className="text-xl">Registered office</h2>
          <p>{ORG.address}</p>
          <p>Phone: <a href={`tel:${ORG.phone}`} className="text-bluetext">{ORG.phone}</a></p>
          <p>Email: <a href={`mailto:${ORG.email}`} className="text-bluetext">{ORG.email}</a></p>
          <iframe title="Map" className="mt-4 h-64 w-full rounded-xl border border-mist" loading="lazy" src="https://www.google.com/maps?q=AltF+Green+Tower+Begumpet+Hyderabad&output=embed" />
        </div>
        <form action={send} className="card space-y-4">
          {sent && <p className="rounded-md bg-teal/10 p-3 text-sm text-teal">Thank you. We will get back to you.</p>}
          <div><label className="lbl" htmlFor="name">Name</label><input id="name" name="name" required className="field" /></div>
          <div><label className="lbl" htmlFor="email">Email</label><input id="email" name="email" type="email" required className="field" /></div>
          <div><label className="lbl" htmlFor="message">Message</label><textarea id="message" name="message" required rows={5} className="field" /></div>
          <button className="btn">Send</button>
        </form>
      </div>
    </Page>
  );
}
