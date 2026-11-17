import Posts from "@/components/Posts";
export const metadata = { title: "News Desk" };
export const dynamic = "force-dynamic";
export default function News() { return <Posts kind="NEWS" title="News Desk" />; }
