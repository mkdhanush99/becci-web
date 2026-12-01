import { SkeletonList } from "@/design/ui";

export default function MemberLoading() {
  return (
    <main className="flex flex-col gap-6 px-4 pb-10 pt-6 lg:px-12 lg:pt-8">
      <div className="h-8 w-48 animate-pulse rounded bg-bg-muted" />
      <SkeletonList rows={4} />
    </main>
  );
}
