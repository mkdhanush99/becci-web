// Switched off in System configuration → this section is closed.
import { FeatureGate } from "@/design/FeatureGate";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <FeatureGate feature="/innovation-hub">{children}</FeatureGate>;
}
