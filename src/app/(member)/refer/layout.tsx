import { FeatureGate } from "@/design/FeatureGate";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <FeatureGate feature="/refer">{children}</FeatureGate>;
}
