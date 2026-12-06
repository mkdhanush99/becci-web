"use client";
import { useEffect, useState } from "react";
import CorbelDashboard, { type CorbelPalette } from "@/components/ui/corbel-sales-dashboard";

const settings = {
  storeName: "Corbel Supply Co.",
  ownerName: "Mara Reyes",
  palette: "becci",
};

/** Opens light, then follows the page's `dark` class only when it changes. */
function usePageDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    let last = html.classList.contains("dark");
    const mo = new MutationObserver(() => {
      const now = html.classList.contains("dark");
      if (now !== last) { last = now; setDark(now); }
    });
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

const PALETTES: CorbelPalette[] = ["becci", "mono", "pastel", "ocean", "sage"];

export default function Demo(props: Partial<typeof settings> = {}) {
  const s = { ...settings, ...props };
  const dark = usePageDark();
  const palette = PALETTES.find((p) => p === s.palette) ?? "becci";
  return (
    <div className="min-h-screen w-full">
      <CorbelDashboard storeName={s.storeName} ownerName={s.ownerName} palette={palette} theme={dark ? "dark" : "light"} />
    </div>
  );
}
