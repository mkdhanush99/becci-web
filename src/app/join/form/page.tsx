import ApplyClient from "../ApplyClient";
export const metadata = { title: "Membership application" };
export default function Apply() {
  return <div className="wrap py-10"><h1 className="mb-6 text-center text-2xl">BECCI membership application</h1><ApplyClient /></div>;
}
