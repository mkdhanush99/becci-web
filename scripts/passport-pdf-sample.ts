// Renders a fictional sample Passport to a PDF (visual check of S6). Usage: npx tsx --conditions react-server scripts/passport-pdf-sample.ts <out.pdf>
import { writeFileSync } from "node:fs";
import { renderPassportPdf } from "../src/lib/pdf/passport-pdf";
import type { PassportView } from "../src/lib/passport-types";

const self = { kind: "self-declared" as const, label: "Self-declared" };
const view: PassportView = {
  status: "live", audience: "public", slug: "lakshmi-murthy-k2x7ab", url: "https://member.becci.in/p/lakshmi-murthy-k2x7ab", passportId: "BDP-TS-2026-000184",
  person: { name: "Lakshmi Murthy", headline: "Owner, Sri Lakshmi Home Foods", place: "Hyderabad, Telangana", avatarUrl: null, roles: ["Business owner", "Self-employed"], registeredSince: "Nov 2026" },
  qrSvg: "", sections: ["about", "enterprise", "catalogue", "hours", "networking", "credentials", "presence"],
  about: { title: "Rooted in family recipes", body: "Started in 2019 from our home kitchen in Madhapur. We make twelve traditional Andhra pickles and podis in small batches using family recipes and cold-pressed oils, and take bulk orders for functions." },
  enterprise: { name: "Sri Lakshmi Home Foods", category: "Food processing › Pickles & condiments", constitution: "Proprietorship", established: "2019", serves: "Telangana", registrations: [{ label: "FSSAI licence", maskedValue: "1362•••••••408", badge: self }] },
  catalogue: { items: [{ name: "Gongura pickle", variant: "250 g / 500 g", price: "₹180 – ₹340", priceNote: null, imageUrl: null, enquireHref: null }, { name: "Avakaya pickle", variant: "Seasonal · 500 g", price: "From ₹320", priceNote: null, imageUrl: null, enquireHref: null }, { name: "Bulk orders for functions", variant: "Per kg", price: null, priceNote: "Price shown to BECCI members", imageUrl: null, enquireHref: null }], totalPublic: 9, viewAllHref: null },
  hours: { lines: ["Mon–Sat · 09:00–19:00", "Sunday · Closed"], serviceArea: "Telangana" },
  networking: { offer: ["Products", "Bulk supply", "Training on home food processing"], seek: ["Distributors in Telangana", "Retail partners", "Mentors"], availability: "accepting bulk orders · appointing distributors" },
  credentials: { items: [{ title: "FSSAI hygiene training certificate", issuer: "FSSAI", year: "2024", badge: self }, { title: "Best stall — Hyderabad Women Entrepreneurs Fair", issuer: null, year: "2025", badge: self }] },
  presence: { links: [{ label: "Website", display: "lakshmiskitchen.example.in", href: "https://lakshmiskitchen.example.in" }, { label: "Instagram", display: "@lakshmis.kitchen.sample", href: "https://instagram.com/x" }] },
  enquiryHref: null,
};
renderPassportPdf(view, { version: 3 }).then((r) => { writeFileSync(process.argv[2] ?? "sample.pdf", r.bytes); console.log("pages", r.pages); });
