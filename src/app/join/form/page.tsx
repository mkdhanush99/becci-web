import ApplyClient from "../ApplyClient";
export const metadata = { title: "Membership application" };
export default function Apply() {
  return (
    <div className="bg-canvas">
      <div className="wrap max-w-5xl py-8 sm:py-10">
        <p className="kicker">BECCI membership registry • TG &amp; AP</p>
        <h1 className="mt-1 text-2xl sm:text-3xl">BECCI Unified Membership Application</h1>
        <p className="mb-6 mt-1 text-sm text-slate">One application for individuals and businesses — personal, community, profession and enterprise details.</p>
        <ApplyClient />
      </div>
    </div>
  );
}
