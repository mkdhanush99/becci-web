"use client";
import { useRouter } from "next/navigation";
import Wizard from "@/components/Wizard";
import type { V } from "@/lib/regform";
import { saveReg, submitReg } from "./actions";

export default function Phase2Client({ initial }: { initial: V }) {
  const router = useRouter();
  return <Wizard phase="all" initial={initial} canVerify submitLabel="Submit application"
    save={(v) => saveReg(v)} submit={(v) => submitReg(v)} exit={() => router.push("/app")} />;
}
