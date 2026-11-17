import Page from "@/components/Page";
export const metadata = { title: "Leadership & Governance" };
const GROUPS = ["Board of Directors", "Office Bearers & Incharges", "State, District & City Incharges", "Secretariat & Administrative Departments", "Advisory Board", "Former Leadership"];
export default function Leadership() {
  // ponytail: leader profiles await names/photos/consent from the client; add a Leader model when they arrive.
  return (
    <Page title="Leadership & Governance" intro="BECCI’s organisational structure. Profiles will be published with each leader’s consent.">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {GROUPS.map((g) => <div key={g} className="card"><h2 className="text-lg">{g}</h2><p className="mt-2 text-sm text-slate">Profiles coming soon.</p></div>)}
      </div>
      <p className="mt-8 text-sm text-slate">To reach a leader, please use the <a href="/contact" className="font-semibold text-bluetext underline">official contact form</a>.</p>
    </Page>
  );
}
