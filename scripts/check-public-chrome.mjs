// Fails when a member-portal route folder is missing from PublicChrome's list (the public header/footer would show inside the portal).
import { readdirSync, readFileSync, statSync } from "node:fs";
const src = readFileSync("src/components/PublicChrome.tsx", "utf8");
const list = new Set((src.match(/\^\\\/\(([^)]+)\)/)?.[1] ?? "").split("|"));
const dir = "src/app/(member)";
const missing = readdirSync(dir).filter((d) => statSync(`${dir}/${d}`).isDirectory() && !list.has(d));
if (missing.length) { console.error("PublicChrome is missing member routes:", missing.join(", ")); process.exit(1); }
console.log(`PublicChrome covers all ${list.size} portal prefixes`);
