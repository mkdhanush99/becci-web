// Remounts on every member navigation: the new page settles in with one short rise (CSS only, off under reduced motion).
export default function MemberTemplate({ children }: { children: React.ReactNode }) {
  return <div className="ds-page">{children}</div>;
}
