import Link from "next/link";
import Page from "@/components/Page";
export const metadata = { title: "Membership" };
const STEPS = ["Submit your application", "Verify your mobile with OTP — you become a Temporary Member", "Our team verifies your community certificate", "Approval, then membership formalities", "Active Member"];
export default function Membership() {
  return (
    <Page title="Membership / Join Us" intro="Open to Individuals and Businesses from eligible OBC/BC communities.">
      <div className="grid gap-10 md:grid-cols-2">
        <div>
          <h2 className="text-2xl">Eligibility</h2>
          <p className="mt-3 text-slate">Your caste/community must be recognised in <b>either</b> the Government of India’s Central OBC list for your state <b>or</b> your state’s official BC/OBC list. Being on both is not required. Applications are open for <b>Telangana</b> and <b>Andhra Pradesh</b>.</p>
          <p className="mt-3 text-slate">Central OBC and State BC/OBC are separate classifications. Membership eligibility and government scheme eligibility are checked separately.</p>
          <a className="mt-3 inline-block text-sm font-semibold text-bluetext underline" href="https://www.ncbc.nic.in/" target="_blank" rel="noreferrer">View the NCBC Central OBC lists</a>
        </div>
        <div>
          <h2 className="text-2xl">How it works</h2>
          <ol className="mt-4 space-y-3">{STEPS.map((s, i) => <li key={s} className="card flex gap-3 py-3"><span className="font-display font-extrabold text-teal">{i + 1}</span>{s}</li>)}</ol>
          <p className="mt-3 text-sm text-slate">OTP verification alone does not grant membership. Categories and fees will be announced by the organisation.</p>
          <Link href="/join" className="btn mt-6">Start your application</Link>
        </div>
      </div>
    </Page>
  );
}
