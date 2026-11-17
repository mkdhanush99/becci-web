"use client";
import { useEffect } from "react";
// Phase 1 is now saved on the server; remove the device draft.
export default function ClearDraft() {
  useEffect(() => { try { localStorage.removeItem("becci_application_draft"); } catch { /* ignore */ } }, []);
  return null;
}
