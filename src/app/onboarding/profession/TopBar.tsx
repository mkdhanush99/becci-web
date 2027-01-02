"use client";
import { FlowTopBar } from "@/design/flow";

/** Role picker top bar: "Save and finish later" asks the picker (below) to save the current choice before leaving. */
export function TopBar({ done }: { done?: boolean[]; initial?: string[] }) {
  const finish = () => window.dispatchEvent(new Event("becci:roles-finish-later"));
  return <FlowTopBar phase={4} mobileTitle="Your roles" backHref="/dashboard" progress={30} done={done} onSave={finish} />;
}
