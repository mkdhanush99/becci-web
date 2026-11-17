import Page from "@/components/Page";
export const metadata = { title: "About Us" };
const AREAS = ["Entrepreneurship Promotion", "MSME & Enterprise Development", "Startup Ecosystem Support", "Government Scheme Facilitation", "Business Networking", "Credit & Financial Inclusion", "Market Access & Business Linkages", "Technology Adoption & Innovation", "Research, Policy Advocacy & Knowledge Support"];
export default function About() {
  return (
    <Page title="About BECCI" intro="Bahujan Entrepreneurs Chamber for Commerce & Industry is a Section 8 non-profit company under the Companies Act 2013. It is non-political.">
      <div className="grid gap-10 md:grid-cols-2">
        <div className="space-y-4 text-slate">
          <h2 className="text-2xl">Mission</h2>
          <p>To build an entrepreneurial ecosystem that gives aspiring and existing entrepreneurs access to knowledge, mentorship, technology, finance, markets, professional networks and institutional support — and to transform inherited skills into modern entrepreneurship.</p>
          <h2 className="pt-4 text-2xl">Why “Bahujan”</h2>
          <p><b>Bahu</b> (many) + <b>Jan</b> (people): the larger sections of society.</p>
          <h2 className="pt-4 text-2xl">From “Backward Classes” to the “Backbone Classes of India’s Economy”</h2>
          <p>BECCI operates within the constitutional OBC/BC framework and serves entrepreneurs, MSMEs, startups, artisans, weavers, traditional occupational communities, students and professionals.</p>
        </div>
        <div>
          <h2 className="text-2xl">Areas of work</h2>
          <ul className="mt-4 grid gap-2">{AREAS.map((a) => <li key={a} className="card py-3 font-semibold text-navy">{a}</li>)}</ul>
        </div>
      </div>
      <p className="mt-12 text-center font-display text-xl font-bold text-navy">From Skill to Enterprise. From Enterprise to Prosperity. From Prosperity to Nation Building.</p>
    </Page>
  );
}
