import { redirect } from "next/navigation";
export default async function Business({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/businesses/${(await params).id}/identity`);
}
