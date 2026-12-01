// What we record about a message — never OTPs, tokens, bodies or full document links.
import { createHash } from "node:crypto";
export const maskAddress = (e: string) => { const [u, d] = (e || "").split("@"); return d ? `${u.slice(0, 1)}•••••@${d}` : ""; };
export const shortHash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 24);
export const validEmail = (e: string) => /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[a-z]{2,}$/i.test(e || "");
