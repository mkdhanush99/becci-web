import Phase1Client from "../Phase1Client";
export const metadata = { title: "Phase 1 · Basic registration" };
export default async function Phase1({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type = "INDIVIDUAL" } = await searchParams;
  return <div className="wrap py-10"><h1 className="mb-6 text-center text-2xl">Phase 1 · Basic membership registration</h1>
    <Phase1Client memberType={["INDIVIDUAL", "BUSINESS", "INSTITUTION"].includes(type) ? type : "INDIVIDUAL"} /></div>;
}
