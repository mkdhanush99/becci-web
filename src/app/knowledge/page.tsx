import Posts from "@/components/Posts";
export const metadata = { title: "Knowledge Centre" };
export const dynamic = "force-dynamic";
export default function Knowledge() { return <Posts kind="KNOWLEDGE" title="Knowledge Centre" />; }
