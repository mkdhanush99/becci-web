import Page from "@/components/Page";
import JoinForm from "./JoinForm";
export const metadata = { title: "Membership Application" };
export default async function Join({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref = "" } = await searchParams;
  return <Page title="Membership Application" intro="For OBC/BC communities of Telangana and Andhra Pradesh. Fields marked * are required."><div className="mx-auto max-w-3xl"><JoinForm refToken={/^[A-Za-z0-9_-]{8,40}$/.test(ref) ? ref : ""} /></div></Page>;
}
