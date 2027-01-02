import Link from "next/link";
import { FileText, Fingerprint, ShieldCheck } from "lucide-react";
import { startAadhaar } from "./actions";
import Symbol3D from "@/components/Symbol3D";
export const metadata = { title: "Membership Registration" };

export default async function JoinStart({ searchParams }: { searchParams: Promise<{ err?: string; saved?: string }> }) {
  const { err, saved } = await searchParams;
  return (
    <div className="bg-canvas">
      <div className="wrap max-w-5xl space-y-6 py-8 sm:py-12">
        <section className="relative overflow-hidden rounded-2xl bg-deep p-6 text-white shadow-pop sm:p-10">
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-10 size-96 rounded-full bg-horizon/25 blur-3xl" />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-lift"><ShieldCheck size={14} aria-hidden />Membership registration • TG &amp; AP</span>
              <h1 className="mt-3 text-3xl text-white sm:text-4xl">Welcome to BECCI Membership Registration</h1>
              <p className="mt-2 text-lg text-tint">Building Businesses • Building Bharat</p>
              <p className="mt-4 font-quote text-lg italic text-white">“Bahujana Hitāya, Bahujana Sukhāya”</p>
              <p className="mt-1 text-sm text-tint">Become a part of the entrepreneurial ecosystem. Connect, learn, grow and create opportunities.</p>
            </div>
            <Symbol3D dark className="h-36 w-full max-w-64 shrink-0 rounded-xl bg-white/5 md:w-64" />
          </div>
        </section>

        {saved && <p className="rounded-lg bg-teal/10 p-3 text-center text-sm text-teal">Your application is saved on this device for 7 days, without private details such as date of birth, contacts, address and documents. Choose “Fill the form manually” to continue.</p>}
        {err === "aadhaar" && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Aadhaar verification is unavailable right now. Please fill the form manually.</p>}
        {err === "consent" && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Please tick the consent box to use Aadhaar verification.</p>}

        <section className="card shadow-pop sm:p-8">
          <h2 className="text-xl">Verification pathway</h2>
          <p className="mt-1 text-sm text-slate">How would you like to complete your registration?</p>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <Link href="/join/form" className="group flex flex-col rounded-xl border border-line bg-[#F1F3FF] p-5 transition-colors hover:border-navy">
              <span className="flex items-center gap-3"><span aria-hidden className="size-4 rounded-full border-2 border-stone group-hover:border-navy" /><span className="font-display text-base font-bold text-ink">Fill the form manually</span><span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate">Standard</span></span>
              <p className="mt-2 flex-1 pl-7 text-sm text-slate">Enter your details yourself. Your progress saves automatically on this device.</p>
              <span className="btn mt-5"><FileText size={18} aria-hidden />Start application</span>
            </Link>
            <form action={startAadhaar} className="flex flex-col rounded-xl border-2 border-navy/20 bg-[#F1F3FF] p-5">
              <span className="flex flex-wrap items-center gap-3"><span aria-hidden className="flex size-4 items-center justify-center rounded-full border-2 border-navy"><span className="size-2 rounded-full bg-navy" /></span><span className="font-display text-base font-bold text-ink">Verify with Aadhaar (DigiLocker)</span><span className="rounded bg-teal px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Instant pre-fill</span></span>
              <p className="mt-2 pl-7 text-sm text-slate">Optional. We prefill your name, date of birth, gender and address from DigiLocker. You can edit them.</p>
              <p className="mt-2 flex items-center gap-1.5 pl-7 text-xs font-semibold text-teal"><ShieldCheck size={14} aria-hidden />You sign in on DigiLocker — BECCI never sees your Aadhaar OTP and does not store your Aadhaar number.</p>
              <label className="mt-3 flex items-start gap-2 pl-7 text-sm"><input type="checkbox" name="consent" className="mt-1 size-4 accent-navy" />I consent to Aadhaar-based verification through DigiLocker for my BECCI registration.</label>
              <button className="btn-teal mt-4"><Fingerprint size={18} aria-hidden />Verify with DigiLocker</button>
            </form>
          </div>
        </section>
        <p className="text-center text-sm text-slate">Already applied? <Link href="/login" className="font-semibold text-bluetext">Log in with your mobile</Link> to track or update your application.</p>
      </div>
    </div>
  );
}
