// The list lives in its own route group so this skeleton never wraps /exchange/[id]
// (a loading boundary above a detail page would stream it and turn its 404 into a 200).
import { PageSkeleton } from "@/design/register";
export default function Loading() { return <PageSkeleton variant="list" />; }
