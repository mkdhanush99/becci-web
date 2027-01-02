import "server-only";
import { eligibleSources } from "@/lib/impact-server";

/** Linkable transactions for the form (no member ids are sent to the browser). */
export const formSources = async (memberId: string) => (await eligibleSources(memberId)).map(({ kind, ref, label }) => ({ kind, ref, label }));
