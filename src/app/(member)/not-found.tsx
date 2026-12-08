// Member-area 404: stays inside the portal shell with a clear way back.
import { ButtonLink, EmptyState } from "@/design/ui";

export default function MemberNotFound() {
  return (
    <main className="flex w-full flex-1 items-center justify-center px-4 py-16">
      <EmptyState icon="search" title="This page isn’t available" action={<ButtonLink href="/dashboard">Go to dashboard</ButtonLink>}>
        It may have been moved, archived or removed, or the link may be incomplete.
      </EmptyState>
    </main>
  );
}
