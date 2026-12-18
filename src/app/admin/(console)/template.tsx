// Remounts on every console navigation: the new page rises 6px over 200ms (CSS only, off under reduced motion). The shell stays still.
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return <div className="ds-page">{children}</div>;
}
