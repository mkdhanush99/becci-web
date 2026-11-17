import Link from "next/link";
import { MEMBER_TYPES } from "@/lib/regform";
export const metadata = { title: "Membership Registration" };

export default function JoinLanding() {
  return (
    <div className="wrap py-12">
      <div className="mx-auto max-w-3xl text-center">
        <h1 className="text-3xl sm:text-4xl">Welcome to BECCI Membership Registration</h1>
        <p className="mt-3 text-lg text-slate">Become a part of the entrepreneurial ecosystem. Connect, learn, grow and create opportunities.</p>
      </div>
      <div className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-3">
        {MEMBER_TYPES.map((t) => (
          <Link key={t.key} href={`/join/start?type=${t.key}`} className="card flex flex-col transition hover:-translate-y-0.5 hover:border-horizon">
            <h2 className="text-xl">{t.title}</h2>
            <p className="mt-2 flex-1 text-sm text-slate">{t.desc}</p>
            <span className="btn mt-5">Start registration</span>
          </Link>
        ))}
      </div>
      <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-slate">Registration has two phases. Phase 1 takes about 5 minutes and gives you a temporary registration ID after mobile verification. You can complete Phase 2 later. Already started? <Link href="/login" className="font-semibold text-bluetext">Log in with your mobile</Link>.</p>
    </div>
  );
}
