"use client";
import { Button } from "@/design/ui";

export function PrintButton() {
  return (
    <Button type="button" onClick={() => window.print()} className="print:hidden">
      Print / Save PDF
    </Button>
  );
}
